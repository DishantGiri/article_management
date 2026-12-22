import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  getAuthenticatedChatUser,
  requireConversationMember,
  getActiveMemberUserIds,
  emitChatEventToMembers,
} from "@/lib/chat/server";

// POST /api/chat/conversations/[id]/receipts - Mark messages Delivered or Seen for the current user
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
    const messageIds: string[] = Array.isArray(body?.messageIds)
      ? body.messageIds.map((m: unknown) => String(m).trim()).filter(Boolean)
      : [];
    const kind = body?.kind === "SEEN" ? "SEEN" : "DELIVERED";

    if (messageIds.length === 0) {
      return NextResponse.json({ ok: true, updated: 0 });
    }

    const validMessages = await prisma.chatMessage.findMany({
      where: {
        id: { in: messageIds },
        conversationId,
        senderId: { not: me.id },
      },
      select: { id: true, createdAt: true },
      orderBy: { createdAt: "desc" },
    });

    const now = new Date();
    for (const msg of validMessages) {
      await prisma.chatMessageReceipt.upsert({
        where: {
          messageId_userId: {
            messageId: msg.id,
            userId: me.id,
          },
        },
        create: {
          messageId: msg.id,
          userId: me.id,
          deliveredAt: now,
          ...(kind === "SEEN" ? { seenAt: now } : {}),
        },
        update: {
          deliveredAt: now,
          ...(kind === "SEEN" ? { seenAt: now } : {}),
        },
      });
    }

    if (kind === "SEEN" && validMessages[0]) {
      await prisma.chatMember.update({
        where: { id: myMember.id },
        data: {
          lastReadMessageId: validMessages[0].id,
          lastReadAt:
            !myMember.lastReadAt || validMessages[0].createdAt > myMember.lastReadAt
              ? validMessages[0].createdAt
              : myMember.lastReadAt,
        },
      });
    }

    const memberIds = await getActiveMemberUserIds(conversationId);
    await emitChatEventToMembers(memberIds, {
      type: "CHAT_RECEIPT_UPDATED",
      conversationId,
      senderId: me.id,
      data: {
        userId: me.id,
        kind,
        messageIds: validMessages.map((m) => m.id),
        at: now.toISOString(),
      },
    });

    return NextResponse.json({ ok: true, updated: validMessages.length });
  } catch (err) {
    console.error("[POST /api/chat/conversations/[id]/receipts]", err);
    return NextResponse.json({ error: "Failed to record receipt" }, { status: 500 });
  }
}
