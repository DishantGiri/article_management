import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedChatUser } from "@/lib/chat/server";

// GET /api/chat/devices - List current user's registered devices
export async function GET() {
  const me = await getAuthenticatedChatUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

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

  return NextResponse.json({ devices });
}

// POST /api/chat/devices - Register or refresh a browser device's ECDH P-256 public key
export async function POST(req: NextRequest) {
  const me = await getAuthenticatedChatUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const deviceId = body?.deviceId ? String(body.deviceId).trim() : "";
    const deviceLabel = String(body?.deviceLabel || "Web Browser").slice(0, 100);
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

    const created = await prisma.chatDevice.create({
      data: {
        userId: me.id,
        deviceLabel,
        publicKeyJwk,
        verified: false,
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
      const updated = await prisma.chatDevice.update({
        where: { id: deviceId },
        data: { revokedAt: new Date(), verified: false },
      });
      return NextResponse.json({ device: updated });
    }

    if (action === "VERIFY") {
      const updated = await prisma.chatDevice.update({
        where: { id: deviceId },
        data: { verified: true, lastActiveAt: new Date() },
      });
      return NextResponse.json({ device: updated });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (err) {
    console.error("[PATCH /api/chat/devices]", err);
    return NextResponse.json({ error: "Failed to update device" }, { status: 500 });
  }
}
