import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  getAuthenticatedChatUser,
  requireConversationMember,
  getActiveMemberUserIds,
  emitChatEventToMembers,
} from "@/lib/chat/server";

// POST /api/chat/messages/bulk-delete - Multi-select Delete for me or Unsend for everyone (with partial failure reporting)
export async function POST(req: NextRequest) {
  const me = await getAuthenticatedChatUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const messageIds: string[] = Array.isArray(body?.messageIds)
      ? Array.from(new Set(body.messageIds.map((m: unknown) => String(m).trim()).filter(Boolean)))
      : [];
    const mode = body?.mode === "everyone" ? "everyone" : "me";

    if (messageIds.length === 0) {
      return NextResponse.json({ error: "Select at least one message" }, { status: 400 });
    }

    const messages = await prisma.chatMessage.findMany({
      where: { id: { in: messageIds } },
    });

    const succeeded: string[] = [];
    const failed: Array<{ id: string; reason: string }> = [];
    const unsentByConv = new Map<string, string[]>();

    for (const msg of messages) {
      const myMember = await requireConversationMember(msg.conversationId, me.id);
      if (!myMember) {
        failed.push({ id: msg.id, reason: "Not a member of this conversation" });
        continue;
      }

      if (mode === "everyone") {
        if (msg.senderId !== me.id) {
          failed.push({ id: msg.id, reason: "Only the author can unsend for everyone" });
          continue;
        }
        const now = new Date();
        await prisma.chatMessage.update({
          where: { id: msg.id },
          data: {
            unsentAt: now,
            unsentById: me.id,
            ciphertext: "",
            iv: "",
            articleId: null,
            isPinned: false,
            pinnedAt: null,
          },
        });
        await prisma.chatMessageReaction.deleteMany({ where: { messageId: msg.id } });
        await prisma.chatMedia.deleteMany({ where: { messageId: msg.id } });
        const list = unsentByConv.get(msg.conversationId) || [];
        list.push(msg.id);
        unsentByConv.set(msg.conversationId, list);
        succeeded.push(msg.id);
      } else {
        await prisma.chatMessageDeletion.upsert({
          where: { messageId_userId: { messageId: msg.id, userId: me.id } },
          create: { messageId: msg.id, userId: me.id },
          update: { deletedAt: new Date() },
        });
        succeeded.push(msg.id);
      }
    }

    for (const [convId, ids] of unsentByConv.entries()) {
      const memberIds = await getActiveMemberUserIds(convId);
      for (const messageId of ids) {
        await emitChatEventToMembers(memberIds, {
          type: "CHAT_MESSAGE_UNSENT",
          conversationId: convId,
          senderId: me.id,
          data: { messageId, unsentAt: new Date().toISOString() },
        });
      }
    }

    return NextResponse.json({ succeeded, failed, mode });
  } catch (err) {
    console.error("[POST /api/chat/messages/bulk-delete]", err);
    return NextResponse.json({ error: "Bulk delete failed" }, { status: 500 });
  }
}
