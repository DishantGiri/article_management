import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedChatUser, requireConversationMember } from "@/lib/chat/server";
import { CHAT_APPEARANCE_DEFAULTS, cleanChatAppearance, type ChatAppearanceConfig } from "@/lib/chat/theme";
import { sendRealtimeNotification } from "@/lib/notifier";

const DEFAULT_SCOPE_KEY = "DEFAULT";
const GLOBAL_MOTION_SCOPE_KEY = "GLOBAL_MOTION";
const FLOATING_PREFS_SCOPE_KEY = "FLOATING_PREFS";
const CONV_PREFIX = "CONV:";

const DEFAULT_FLOATING_PREFS = {
  enabled: true,
  chatHeadsEnabled: true,
  soundsEnabled: true,
  previewsEnabled: false,
  incomingAnimations: true,
  edgeSnapping: true,
  autoMinimizeInactive: false,
  doNotDisturb: false,
  bubbleSize: "md" as "sm" | "md" | "lg",
  positionPreset: "bottom-right" as "bottom-right" | "bottom-left" | "custom",
};

function sanitizeFloatingPrefs(input: unknown) {
  const src = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const size: "sm" | "md" | "lg" = src.bubbleSize === "sm" || src.bubbleSize === "lg" ? src.bubbleSize : "md";
  const preset: "bottom-right" | "bottom-left" | "custom" =
    src.positionPreset === "bottom-left" || src.positionPreset === "custom"
      ? src.positionPreset
      : "bottom-right";
  return {
    enabled: typeof src.enabled === "boolean" ? src.enabled : DEFAULT_FLOATING_PREFS.enabled,
    chatHeadsEnabled:
      typeof src.chatHeadsEnabled === "boolean" ? src.chatHeadsEnabled : DEFAULT_FLOATING_PREFS.chatHeadsEnabled,
    soundsEnabled: typeof src.soundsEnabled === "boolean" ? src.soundsEnabled : DEFAULT_FLOATING_PREFS.soundsEnabled,
    previewsEnabled:
      typeof src.previewsEnabled === "boolean" ? src.previewsEnabled : DEFAULT_FLOATING_PREFS.previewsEnabled,
    incomingAnimations:
      typeof src.incomingAnimations === "boolean"
        ? src.incomingAnimations
        : DEFAULT_FLOATING_PREFS.incomingAnimations,
    edgeSnapping: typeof src.edgeSnapping === "boolean" ? src.edgeSnapping : DEFAULT_FLOATING_PREFS.edgeSnapping,
    autoMinimizeInactive:
      typeof src.autoMinimizeInactive === "boolean"
        ? src.autoMinimizeInactive
        : DEFAULT_FLOATING_PREFS.autoMinimizeInactive,
    doNotDisturb: typeof src.doNotDisturb === "boolean" ? src.doNotDisturb : DEFAULT_FLOATING_PREFS.doNotDisturb,
    bubbleSize: size,
    positionPreset: preset,
  };
}

function parseConfigJson(raw: string): ChatAppearanceConfig {
  try {
    return cleanChatAppearance(JSON.parse(raw));
  } catch {
    return { ...CHAT_APPEARANCE_DEFAULTS };
  }
}

async function emitAppearanceUpdated(
  userId: string,
  scopeKey: string,
  version: number,
  config: ChatAppearanceConfig | null,
  animateWallpapers?: boolean
) {
  await sendRealtimeNotification(userId, {
    id: `chat-appearance-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    type: "CHAT_APPEARANCE_UPDATED",
    senderId: userId,
    message: "",
    createdAt: new Date(),
    silent: true,
    data: {
      scopeKey,
      version,
      config,
      ...(animateWallpapers !== undefined ? { animateWallpapers } : {}),
    },
  });
}

/**
 * GET /api/chat/appearance
 * Returns the authenticated user's saved default chat appearance, per-conversation overrides,
 * and separate master `animateWallpapers` switch (`boolean | null` when unset).
 */
export async function GET() {
  const me = await getAuthenticatedChatUser();
  if (!me) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const rows = await prisma.chatAppearancePreference.findMany({
      where: {
        userId: me.id,
        workspace: me.workspace,
      },
      select: {
        scopeKey: true,
        configJson: true,
        version: true,
        updatedAt: true,
      },
    });

    let defaultConfig: ChatAppearanceConfig = { ...CHAT_APPEARANCE_DEFAULTS };
    let defaultVersion = 0;
    let animateWallpapers: boolean | null = null;
    let floatingPrefs = { ...DEFAULT_FLOATING_PREFS };
    const overrides: Record<string, { config: ChatAppearanceConfig; version: number }> = {};

    for (const row of rows) {
      if (row.scopeKey === FLOATING_PREFS_SCOPE_KEY) {
        try {
          floatingPrefs = sanitizeFloatingPrefs(JSON.parse(row.configJson));
        } catch {
          floatingPrefs = { ...DEFAULT_FLOATING_PREFS };
        }
        continue;
      }
      if (row.scopeKey === GLOBAL_MOTION_SCOPE_KEY) {
        try {
          const parsed = JSON.parse(row.configJson);
          if (typeof parsed?.animateWallpapers === "boolean") {
            animateWallpapers = parsed.animateWallpapers;
          }
        } catch {
          animateWallpapers = null;
        }
        continue;
      }

      const parsed = parseConfigJson(row.configJson);
      if (row.scopeKey === DEFAULT_SCOPE_KEY) {
        defaultConfig = parsed;
        defaultVersion = row.version;
      } else if (row.scopeKey.startsWith(CONV_PREFIX)) {
        const convId = row.scopeKey.slice(CONV_PREFIX.length);
        if (convId) {
          overrides[convId] = { config: parsed, version: row.version };
        }
      }
    }

    return NextResponse.json({
      defaultConfig,
      defaultVersion,
      overrides,
      animateWallpapers,
      floatingPrefs,
    });
  } catch (error) {
    console.error("[GET /api/chat/appearance]", error);
    return NextResponse.json({ error: "Failed to load chat appearance" }, { status: 500 });
  }
}

/**
 * PUT /api/chat/appearance
 * Body:
 *   - { scope: "motion", animateWallpapers: boolean }
 *   - { scope: "default" | "conversation", conversationId?: string, config: Partial<ChatAppearanceConfig> }
 * Master motion preference is stored separately so per-chat overrides cannot bypass it.
 * Verifies ownership of any referenced private photoId.
 */
export async function PUT(req: NextRequest) {
  const me = await getAuthenticatedChatUser();
  if (!me) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = body && typeof body === "object" ? (body as Record<string, unknown>) : {};

  // Separate floating chat preferences (personal per user, synced across own tabs)
  if (parsed.scope === "floating") {
    const cleanPrefs = sanitizeFloatingPrefs(parsed.floatingPrefs);
    try {
      const saved = await prisma.chatAppearancePreference.upsert({
        where: {
          userId_workspace_scopeKey: {
            userId: me.id,
            workspace: me.workspace,
            scopeKey: FLOATING_PREFS_SCOPE_KEY,
          },
        },
        create: {
          userId: me.id,
          workspace: me.workspace,
          scopeKey: FLOATING_PREFS_SCOPE_KEY,
          configJson: JSON.stringify(cleanPrefs),
          version: 1,
        },
        update: {
          configJson: JSON.stringify(cleanPrefs),
          version: { increment: 1 },
        },
        select: { scopeKey: true, version: true },
      });

      await sendRealtimeNotification(me.id, {
        id: `chat-floating-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        type: "CHAT_APPEARANCE_UPDATED",
        senderId: me.id,
        message: "",
        createdAt: new Date(),
        silent: true,
        data: { scopeKey: saved.scopeKey, version: saved.version, floatingPrefs: cleanPrefs },
      });

      return NextResponse.json({ ok: true, scope: "floating", floatingPrefs: cleanPrefs });
    } catch (error) {
      console.error("[PUT /api/chat/appearance floating]", error);
      return NextResponse.json({ error: "Failed to save floating chat settings" }, { status: 500 });
    }
  }

  // Separate master motion preference endpoint
  if (parsed.scope === "motion") {
    const enabled = Boolean(parsed.animateWallpapers);
    try {
      const saved = await prisma.chatAppearancePreference.upsert({
        where: {
          userId_workspace_scopeKey: {
            userId: me.id,
            workspace: me.workspace,
            scopeKey: GLOBAL_MOTION_SCOPE_KEY,
          },
        },
        create: {
          userId: me.id,
          workspace: me.workspace,
          scopeKey: GLOBAL_MOTION_SCOPE_KEY,
          configJson: JSON.stringify({ animateWallpapers: enabled }),
          version: 1,
        },
        update: {
          configJson: JSON.stringify({ animateWallpapers: enabled }),
          version: { increment: 1 },
        },
        select: { scopeKey: true, version: true },
      });

      await emitAppearanceUpdated(me.id, saved.scopeKey, saved.version, null, enabled);

      return NextResponse.json({
        ok: true,
        scope: "motion",
        animateWallpapers: enabled,
        version: saved.version,
      });
    } catch (error) {
      console.error("[PUT /api/chat/appearance motion]", error);
      return NextResponse.json({ error: "Failed to save animation setting" }, { status: 500 });
    }
  }

  const scope = parsed.scope === "conversation" ? "conversation" : "default";
  const conversationId = typeof parsed.conversationId === "string" ? parsed.conversationId.trim() : "";

  if (scope === "conversation") {
    if (!conversationId) {
      return NextResponse.json({ error: "conversationId is required for conversation scope" }, { status: 400 });
    }
    const member = await requireConversationMember(conversationId, me.id);
    if (!member) {
      return NextResponse.json({ error: "Forbidden: not a member of this conversation" }, { status: 403 });
    }
  }

  const cleanConfig = cleanChatAppearance(parsed.config);

  // Enforce strict owner verification when selecting a private photo wallpaper
  if (cleanConfig.wall === "photo" && cleanConfig.photoId) {
    const owned = await prisma.chatWallpaperPhoto.findFirst({
      where: {
        id: cleanConfig.photoId,
        userId: me.id,
        workspace: me.workspace,
      },
      select: { id: true },
    });
    if (!owned) {
      return NextResponse.json({ error: "Selected photo not found or not owned by you" }, { status: 403 });
    }
  }

  const scopeKey = scope === "conversation" ? `${CONV_PREFIX}${conversationId}` : DEFAULT_SCOPE_KEY;
  const configJson = JSON.stringify(cleanConfig);

  try {
    const saved = await prisma.chatAppearancePreference.upsert({
      where: {
        userId_workspace_scopeKey: {
          userId: me.id,
          workspace: me.workspace,
          scopeKey,
        },
      },
      create: {
        userId: me.id,
        workspace: me.workspace,
        scopeKey,
        configJson,
        version: 1,
      },
      update: {
        configJson,
        version: { increment: 1 },
      },
      select: {
        scopeKey: true,
        version: true,
      },
    });

    await emitAppearanceUpdated(me.id, saved.scopeKey, saved.version, cleanConfig);

    return NextResponse.json({
      ok: true,
      scope,
      conversationId: scope === "conversation" ? conversationId : null,
      config: cleanConfig,
      version: saved.version,
    });
  } catch (error) {
    console.error("[PUT /api/chat/appearance]", error);
    return NextResponse.json({ error: "Failed to save chat appearance" }, { status: 500 });
  }
}

/**
 * DELETE /api/chat/appearance?conversationId=<id>
 * Removes only the authenticated user's override for the specified conversation.
 */
export async function DELETE(req: NextRequest) {
  const me = await getAuthenticatedChatUser();
  if (!me) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const conversationId = req.nextUrl.searchParams.get("conversationId")?.trim() || "";
  if (!conversationId) {
    return NextResponse.json({ error: "conversationId query parameter is required" }, { status: 400 });
  }

  const member = await requireConversationMember(conversationId, me.id);
  if (!member) {
    return NextResponse.json({ error: "Forbidden: not a member of this conversation" }, { status: 403 });
  }

  const scopeKey = `${CONV_PREFIX}${conversationId}`;

  try {
    await prisma.chatAppearancePreference.deleteMany({
      where: {
        userId: me.id,
        workspace: me.workspace,
        scopeKey,
      },
    });

    await emitAppearanceUpdated(me.id, scopeKey, 0, null);

    return NextResponse.json({
      ok: true,
      conversationId,
    });
  } catch (error) {
    console.error("[DELETE /api/chat/appearance]", error);
    return NextResponse.json({ error: "Failed to reset conversation appearance" }, { status: 500 });
  }
}
