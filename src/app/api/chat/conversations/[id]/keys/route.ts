import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  getAuthenticatedChatUser,
  requireConversationMember,
  getActiveMemberUserIds,
  emitChatEventToMembers,
} from "@/lib/chat/server";

// GET /api/chat/conversations/[id]/keys - List active devices of conversation members for E2EE key wrapping
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const me = await getAuthenticatedChatUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const conversationId = id?.trim();
  if (!conversationId) return NextResponse.json({ error: "Invalid ID" }, { status: 400 });

  const myMember = await requireConversationMember(conversationId, me.id);
  if (!myMember) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const deviceId = (new URL(req.url).searchParams.get("deviceId") || "").trim();

  const memberIds = await getActiveMemberUserIds(conversationId);
  const [devices, latestKey, myEnvelopes, existingKeyPairs] = await Promise.all([
    prisma.chatDevice.findMany({
      where: {
        userId: { in: memberIds },
        revokedAt: null,
      },
      select: {
        id: true,
        userId: true,
        publicKeyJwk: true,
        verified: true,
      },
    }),
    prisma.chatConversationKey.findFirst({
      where: { conversationId },
      orderBy: { keyVersion: "desc" },
      select: { keyVersion: true },
    }),
    deviceId
      ? prisma.chatConversationKey.findMany({
          where: {
            conversationId,
            deviceId,
            userId: me.id,
          },
          orderBy: { keyVersion: "desc" },
          select: {
            keyVersion: true,
            wrappedKey: true,
            wrapIv: true,
            senderPubJwk: true,
          },
        })
      : Promise.resolve([]),
    prisma.chatConversationKey.findMany({
      where: { conversationId },
      select: {
        deviceId: true,
        keyVersion: true,
      },
    }),
  ]);

  return NextResponse.json({
    devices,
    latestKeyVersion: latestKey?.keyVersion || 0,
    myEnvelopes,
    existingKeyPairs,
  });
}

// POST /api/chat/conversations/[id]/keys - Store wrapped AES-GCM room keys for active participant devices
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const me = await getAuthenticatedChatUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const conversationId = id?.trim();
  if (!conversationId) return NextResponse.json({ error: "Invalid ID" }, { status: 400 });

  const myMember = await requireConversationMember(conversationId, me.id);
  if (!myMember) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  try {
    const body = await req.json();
    const keyEnvelopes: Array<{
      deviceId: string;
      userId: string;
      keyVersion: number;
      wrappedKey: string;
      wrapIv: string;
      senderPubJwk: string;
    }> = Array.isArray(body?.keyEnvelopes) ? body.keyEnvelopes : [];

    const memberIds = await getActiveMemberUserIds(conversationId);
    const allowedUserSet = new Set(memberIds);

    for (const env of keyEnvelopes) {
      if (!allowedUserSet.has(String(env.userId))) continue;
      if (!env.deviceId || !env.wrappedKey || !env.wrapIv || !env.senderPubJwk) continue;

      const keyVersion = Math.max(1, Number(env.keyVersion) || 1);
      // NEVER overwrite an existing wrapped key for (conversationId, deviceId, keyVersion)!
      // Key envelopes must be immutable once written so race conditions can never break history decryption.
      await prisma.chatConversationKey.upsert({
        where: {
          conversationId_deviceId_keyVersion: {
            conversationId,
            deviceId: String(env.deviceId),
            keyVersion,
          },
        },
        create: {
          conversationId,
          deviceId: String(env.deviceId),
          userId: String(env.userId),
          keyVersion,
          wrappedKey: String(env.wrappedKey),
          wrapIv: String(env.wrapIv),
          senderPubJwk: String(env.senderPubJwk),
        },
        update: {},
      });
    }

    await emitChatEventToMembers(memberIds, {
      type: "CHAT_CONVERSATION_UPDATED",
      conversationId,
      senderId: me.id,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[POST /api/chat/conversations/[id]/keys]", err);
    return NextResponse.json({ error: "Failed to store wrapped keys" }, { status: 500 });
  }
}
