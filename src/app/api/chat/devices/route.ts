import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedChatUser } from "@/lib/chat/server";
import { sendRealtimeNotification } from "@/lib/notifier";

function parseDeviceMeta(label: string, ua: string) {
  const src = `${label} ${ua}`;
  let browser = "Browser";
  if (/Edg\//i.test(ua)) browser = "Edge";
  else if (/Brave/i.test(src)) browser = "Brave";
  else if (/SamsungBrowser/i.test(ua)) browser = "Samsung Internet";
  else if (/OPR|Opera/i.test(ua)) browser = "Opera";
  else if (/Firefox/i.test(ua)) browser = "Firefox";
  else if (/Chrome/i.test(ua) && !/Chromium/i.test(ua)) browser = "Chrome";
  else if (/Safari/i.test(ua)) browser = "Safari";

  let os = "Device";
  if (/Android/i.test(ua)) os = "Android";
  else if (/iPhone/i.test(ua)) os = "iPhone (iOS)";
  else if (/iPad/i.test(ua)) os = "iPad (iPadOS)";
  else if (/Windows/i.test(ua)) os = "Windows";
  else if (/Mac OS X|Macintosh/i.test(ua)) os = "macOS";
  else if (/Linux/i.test(ua)) os = "Linux";

  return { browser, os };
}

function buildFriendlyLabel(rawLabel: string, ua: string) {
  const trimmed = rawLabel.trim();
  const { browser, os } = parseDeviceMeta(trimmed, ua);
  if (trimmed && trimmed !== "Web Browser" && trimmed.length <= 100) return trimmed;
  return `${browser} on ${os}`.slice(0, 100);
}

// GET /api/chat/devices - List current user's registered devices with parsed browser/OS metadata
export async function GET(req: NextRequest) {
  const me = await getAuthenticatedChatUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const ua = req.headers.get("user-agent") || "";
  const devices = await prisma.chatDevice.findMany({
    where: { userId: me.id },
    orderBy: [{ revokedAt: "asc" }, { lastActiveAt: "desc" }],
    select: {
      id: true,
      userId: true,
      deviceLabel: true,
      publicKeyJwk: true,
      verified: true,
      revokedAt: true,
      lastActiveAt: true,
      createdAt: true,
    },
  });

  const enriched = devices.map((d) => {
    const labelParts = (d.deviceLabel || "").split(" on ");
    const browser = labelParts.length === 2 ? labelParts[0] : parseDeviceMeta(d.deviceLabel, ua).browser;
    const os = labelParts.length === 2 ? labelParts[1] : parseDeviceMeta(d.deviceLabel, ua).os;
    return {
      ...d,
      browser,
      os,
    };
  });

  return NextResponse.json({ devices: enriched });
}

// POST /api/chat/devices - Register or refresh a browser device's ECDH P-256 public key
export async function POST(req: NextRequest) {
  const me = await getAuthenticatedChatUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const ua = req.headers.get("user-agent") || "";
    const body = await req.json();
    const deviceId = body?.deviceId ? String(body.deviceId).trim() : "";
    const deviceLabel = buildFriendlyLabel(String(body?.deviceLabel || ""), ua);
    const publicKeyJwk = typeof body?.publicKeyJwk === "string"
      ? body.publicKeyJwk
      : JSON.stringify(body?.publicKeyJwk || {});

    // Validate JWK shape strictly (must be public EC P-256 key, never private `d` field)
    const parsed = JSON.parse(publicKeyJwk) as Record<string, unknown>;
    if (parsed.kty !== "EC" || parsed.crv !== "P-256" || !parsed.x || !parsed.y || "d" in parsed) {
      return NextResponse.json({ error: "Invalid public key JWK" }, { status: 400 });
    }

    if (deviceId) {
      const existing = await prisma.chatDevice.findUnique({ where: { id: deviceId } });
      if (existing && existing.userId === me.id && !existing.revokedAt) {
        const updated = await prisma.chatDevice.update({
          where: { id: existing.id },
          data: {
            lastActiveAt: new Date(),
            publicKeyJwk,
            deviceLabel,
          },
          select: {
            id: true,
            deviceLabel: true,
            publicKeyJwk: true,
            verified: true,
            revokedAt: true,
            lastActiveAt: true,
          },
        });
        return NextResponse.json({ device: updated });
      }
    }

    // Reuse an existing active device row if the exact same public key JWK is already registered
    const byKey = await prisma.chatDevice.findFirst({
      where: {
        userId: me.id,
        publicKeyJwk,
        revokedAt: null,
      },
      select: {
        id: true,
        deviceLabel: true,
        publicKeyJwk: true,
        verified: true,
        revokedAt: true,
        lastActiveAt: true,
      },
    });
    if (byKey) {
      const refreshed = await prisma.chatDevice.update({
        where: { id: byKey.id },
        data: { lastActiveAt: new Date(), deviceLabel },
        select: {
          id: true,
          deviceLabel: true,
          publicKeyJwk: true,
          verified: true,
          revokedAt: true,
          lastActiveAt: true,
        },
      });
      return NextResponse.json({ device: refreshed });
    }

    // Auto-verify only the user's very first device
    const activeCount = await prisma.chatDevice.count({
      where: { userId: me.id, revokedAt: null },
    });

    const created = await prisma.chatDevice.create({
      data: {
        userId: me.id,
        deviceLabel,
        publicKeyJwk,
        verified: activeCount === 0,
        lastActiveAt: new Date(),
      },
      select: {
        id: true,
        deviceLabel: true,
        publicKeyJwk: true,
        verified: true,
        revokedAt: true,
        lastActiveAt: true,
      },
    });

    // Notify the user's other active sessions so trusted devices can approve & sync room keys live
    await sendRealtimeNotification(me.id, {
      id: `chat-device-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      type: "CHAT_DEVICE_LINKED",
      senderId: me.id,
      message: `New device signed in: ${deviceLabel}`,
      createdAt: new Date(),
      silent: false,
      data: {
        deviceId: created.id,
        deviceLabel: created.deviceLabel,
        verified: created.verified,
      },
    });

    return NextResponse.json({ device: created }, { status: 201 });
  } catch (err) {
    console.error("[POST /api/chat/devices]", err);
    return NextResponse.json({ error: "Failed to register device" }, { status: 500 });
  }
}

// PATCH /api/chat/devices - Verify or revoke a device owned by the current user
export async function PATCH(req: NextRequest) {
  const me = await getAuthenticatedChatUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const deviceId = String(body?.deviceId || "").trim();
    const action = String(body?.action || "").toUpperCase();
    if (!deviceId) {
      return NextResponse.json({ error: "deviceId is required" }, { status: 400 });
    }

    const device = await prisma.chatDevice.findUnique({ where: { id: deviceId } });
    if (!device || device.userId !== me.id) {
      return NextResponse.json({ error: "Device not found" }, { status: 404 });
    }

    if (action === "REVOKE") {
      const [updated] = await prisma.$transaction([
        prisma.chatDevice.update({
          where: { id: deviceId },
          data: { revokedAt: new Date(), verified: false },
        }),
        // Ensure revoked devices cannot read future key envelopes
        prisma.chatConversationKey.deleteMany({
          where: { deviceId, userId: me.id },
        }),
      ]);
      await sendRealtimeNotification(me.id, {
        id: `chat-device-revoked-${Date.now()}`,
        type: "CHAT_DEVICE_UPDATED",
        senderId: me.id,
        message: "",
        createdAt: new Date(),
        silent: true,
        data: { deviceId, action: "REVOKE" },
      });
      return NextResponse.json({ device: updated });
    }

    if (action === "VERIFY") {
      const updated = await prisma.chatDevice.update({
        where: { id: deviceId },
        data: { verified: true, lastActiveAt: new Date() },
      });
      await sendRealtimeNotification(me.id, {
        id: `chat-device-verified-${Date.now()}`,
        type: "CHAT_DEVICE_UPDATED",
        senderId: me.id,
        message: "",
        createdAt: new Date(),
        silent: true,
        data: { deviceId, action: "VERIFY" },
      });
      return NextResponse.json({ device: updated });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (err) {
    console.error("[PATCH /api/chat/devices]", err);
    return NextResponse.json({ error: "Failed to update device" }, { status: 500 });
  }
}
