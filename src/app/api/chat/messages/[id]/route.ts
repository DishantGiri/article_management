import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  getAuthenticatedChatUser,
  requireConversationMember,
  getActiveMemberUserIds,
  emitChatEventToMembers,
} from "@/lib/chat/server";

// PATCH /api/chat/messages/[id] - Edit own encrypted message, pin/unpin, or toggle reaction
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const me = await getAuthenticatedChatUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const messageId = id?.trim();
  if (!messageId) return NextResponse.json({ error: "Invalid ID" }, { status: 400 });

  const msg = await prisma.chatMessage.findUnique({ where: { id: messageId } });
  if (!msg) return NextResponse.json({ error: "Message not found" }, { status: 404 });

  const myMember = await requireConversationMember(msg.conversationId, me.id);
  if (!myMember) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  try {
    const body = await req.json();
    const action = String(body?.action || "").toUpperCase();
    const memberIds = await getActiveMemberUserIds(msg.conversationId);

    if (action === "EDIT") {
      if (msg.senderId !== me.id) {
        return NextResponse.json({ error: "Only the author can edit this message" }, { status: 403 });
      }
      if (msg.unsentAt) {
        return NextResponse.json({ error: "Cannot edit an unsent message" }, { status: 400 });
      }
      const ciphertext = String(body?.ciphertext || "").trim();
      const iv = String(body?.iv || "").trim();
      if (!ciphertext || !iv) {
        return NextResponse.json({ error: "ciphertext and iv are required" }, { status: 400 });
      }
      const updated = await prisma.chatMessage.update({
        where: { id: msg.id },
        data: { ciphertext, iv, editedAt: new Date() },
      });
      await emitChatEventToMembers(memberIds, {
        type: "CHAT_MESSAGE_UPDATED",
        conversationId: msg.conversationId,
        senderId: me.id,
        data: {
          messageId: updated.id,
          ciphertext: updated.ciphertext,
          iv: updated.iv,
          editedAt: updated.editedAt?.toISOString(),
        },
      });
      return NextResponse.json({ message: updated });
    }

    if (action === "PIN") {
      const nextPinned = body?.isPinned !== undefined ? Boolean(body.isPinned) : !msg.isPinned;
      const updated = await prisma.chatMessage.update({
        where: { id: msg.id },
        data: {
          isPinned: nextPinned,
          pinnedAt: nextPinned ? new Date() : null,
          pinnedById: nextPinned ? me.id : null,
        },
      });
      await emitChatEventToMembers(memberIds, {
        type: "CHAT_MESSAGE_UPDATED",
        conversationId: msg.conversationId,
        senderId: me.id,
        data: {
          messageId: updated.id,
          isPinned: updated.isPinned,
          pinnedAt: updated.pinnedAt?.toISOString() || null,
        },
      });
      return NextResponse.json({ message: updated });
    }

    if (action === "REACT") {
      const emoji = String(body?.emoji || "").trim().slice(0, 16);
      if (!emoji) return NextResponse.json({ error: "emoji is required" }, { status: 400 });

      const existing = await prisma.chatMessageReaction.findUnique({
        where: {
          messageId_userId_emoji: {
            messageId: msg.id,
            userId: me.id,
            emoji,
          },
        },
      });

      if (existing) {
        await prisma.chatMessageReaction.delete({ where: { id: existing.id } });
      } else {
        await prisma.chatMessageReaction.create({
          data: { messageId: msg.id, userId: me.id, emoji },
        });
      }

      const reactions = await prisma.chatMessageReaction.findMany({
        where: { messageId: msg.id },
        select: { id: true, messageId: true, userId: true, emoji: true },
      });

      await emitChatEventToMembers(memberIds, {
        type: "CHAT_REACTION_UPDATED",
        conversationId: msg.conversationId,
        senderId: me.id,
        data: { messageId: msg.id, reactions },
      });

      return NextResponse.json({ reactions });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err) {
    console.error("[PATCH /api/chat/messages/[id]]", err);
    return NextResponse.json({ error: "Failed to update message" }, { status: 500 });
  }
}

// DELETE /api/chat/messages/[id]?mode=me|everyone
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const me = await getAuthenticatedChatUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const messageId = id?.trim();
  if (!messageId) return NextResponse.json({ error: "Invalid ID" }, { status: 400 });

  const mode = (new URL(req.url).searchParams.get("mode") || "me").toLowerCase();

  const msg = await prisma.chatMessage.findUnique({ where: { id: messageId } });
  if (!msg) return NextResponse.json({ error: "Message not found" }, { status: 404 });

  const myMember = await requireConversationMember(msg.conversationId, me.id);
  if (!myMember) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  if (mode === "everyone") {
    if (msg.senderId !== me.id) {
      return NextResponse.json(
        { error: "Only the message author can unsend for everyone" },
        { status: 403 }
      );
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

    const memberIds = await getActiveMemberUserIds(msg.conversationId);
    await emitChatEventToMembers(memberIds, {
      type: "CHAT_MESSAGE_UNSENT",
      conversationId: msg.conversationId,
      senderId: me.id,
      data: { messageId: msg.id, unsentAt: now.toISOString() },
    });

    return NextResponse.json({ success: true, mode: "everyone" });
  }

  // Delete for me (across all my devices)
  await prisma.chatMessageDeletion.upsert({
    where: {
      messageId_userId: { messageId: msg.id, userId: me.id },
    },
    create: { messageId: msg.id, userId: me.id },
    update: { deletedAt: new Date() },
  });

  return NextResponse.json({ success: true, mode: "me" });
}
