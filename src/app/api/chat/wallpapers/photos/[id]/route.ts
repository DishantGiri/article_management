import { NextRequest, NextResponse } from "next/server";
import { readFile, unlink } from "fs/promises";
import path from "path";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedChatUser } from "@/lib/chat/server";
import { cleanChatAppearance } from "@/lib/chat/theme";
import { sendRealtimeNotification } from "@/lib/notifier";

const WALLPAPER_DIR = path.join(process.cwd(), "data", "chat-wallpapers");

/**
 * GET /api/chat/wallpapers/photos/[id]?thumb=1
 * Strictly owner-only private streaming of uploaded chat wallpaper images.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const me = await getAuthenticatedChatUser();
  if (!me) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const photoId = id?.trim();
  if (!photoId) {
    return NextResponse.json({ error: "Invalid photo ID" }, { status: 400 });
  }

  const record = await prisma.chatWallpaperPhoto.findUnique({ where: { id: photoId } });
  if (!record) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // Strictly block access from any other user or workspace
  if (record.userId !== me.id || record.workspace !== me.workspace) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const wantsThumb = req.nextUrl.searchParams.get("thumb") === "1";
  const key = wantsThumb && record.thumbStorageKey ? record.thumbStorageKey : record.storageKey;
  const safeName = path.basename(key);
  const fullPath = path.join(WALLPAPER_DIR, safeName);

  try {
    const bytes = await readFile(fullPath);
    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": record.mimeType,
        "Cache-Control": "private, max-age=86400",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "Image file unavailable" }, { status: 404 });
  }
}

/**
 * DELETE /api/chat/wallpapers/photos/[id]
 * Removes an owner's private photo, gracefully resetting any of that user's
 * preferences referencing it back to "Plain", and deletes disk files.
 */
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const me = await getAuthenticatedChatUser();
  if (!me) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const photoId = id?.trim();
  if (!photoId) {
    return NextResponse.json({ error: "Invalid photo ID" }, { status: 400 });
  }

  const record = await prisma.chatWallpaperPhoto.findUnique({ where: { id: photoId } });
  if (!record) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  if (record.userId !== me.id || record.workspace !== me.workspace) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    // Reset any of this user's saved preferences that reference this photoId
    const prefs = await prisma.chatAppearancePreference.findMany({
      where: { userId: me.id, workspace: me.workspace },
    });

    const resetScopes: Array<{ scopeKey: string; config: ReturnType<typeof cleanChatAppearance>; version: number }> = [];

    for (const p of prefs) {
      if (p.scopeKey === "GLOBAL_MOTION") continue;
      try {
        const parsed = JSON.parse(p.configJson);
        if (parsed?.photoId === photoId) {
          const updatedConfig = cleanChatAppearance({
            ...parsed,
            wall: parsed.wall === "photo" ? "Plain" : parsed.wall,
            photoId: null,
          });
          const updated = await prisma.chatAppearancePreference.update({
            where: { id: p.id },
            data: {
              configJson: JSON.stringify(updatedConfig),
              version: { increment: 1 },
            },
            select: { scopeKey: true, version: true },
          });
          resetScopes.push({
            scopeKey: updated.scopeKey,
            config: updatedConfig,
            version: updated.version,
          });
        }
      } catch {
        // Ignore malformed legacy entry
      }
    }

    await prisma.chatWallpaperPhoto.delete({ where: { id: photoId } });

    await unlink(path.join(WALLPAPER_DIR, path.basename(record.storageKey))).catch(() => {});
    if (record.thumbStorageKey) {
      await unlink(path.join(WALLPAPER_DIR, path.basename(record.thumbStorageKey))).catch(() => {});
    }

    for (const rs of resetScopes) {
      await sendRealtimeNotification(me.id, {
        id: `chat-appearance-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        type: "CHAT_APPEARANCE_UPDATED",
        senderId: me.id,
        message: "",
        createdAt: new Date(),
        silent: true,
        data: rs,
      });
    }

    return NextResponse.json({
      ok: true,
      id: photoId,
      resetScopes: resetScopes.map((r) => r.scopeKey),
    });
  } catch (error) {
    console.error("[DELETE /api/chat/wallpapers/photos/[id]]", error);
    return NextResponse.json({ error: "Failed to remove background photo" }, { status: 500 });
  }
}
