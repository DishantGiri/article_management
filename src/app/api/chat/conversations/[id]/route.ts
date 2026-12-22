import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  getAuthenticatedChatUser,
  requireConversationMember,
  getActiveMemberUserIds,
  emitChatEventToMembers,
} from "@/lib/chat/server";

// PATCH /api/chat/conversations/[id] - Update preferences, clear/delete chat, manage group & membership
export async function PATCH(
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

  const conv = await prisma.chatConversation.findUnique({ where: { id: conversationId } });
  if (!conv) return NextResponse.json({ error: "Conversation not found" }, { status: 404 });

  try {
    const body = await req.json();
    const action = body?.action ? String(body.action).toUpperCase() : "";

    // Per-user preferences
    if (action === "PREFS" || body.isPinned !== undefined || body.isArchived !== undefined || body.isMuted !== undefined || body.mentionsOnly !== undefined) {
      const data: Record<string, unknown> = {};
      if (body.isPinned !== undefined) data.isPinned = Boolean(body.isPinned);
      if (body.isArchived !== undefined) data.isArchived = Boolean(body.isArchived);
      if (body.isMuted !== undefined) {
        data.isMuted = Boolean(body.isMuted);
        if (!body.isMuted) data.mutedUntil = null;
      }
      if (body.mutedUntil !== undefined) {
        data.mutedUntil = body.mutedUntil ? new Date(body.mutedUntil) : null;
        if (data.mutedUntil) data.isMuted = true;
      }
      if (body.mentionsOnly !== undefined) data.mentionsOnly = Boolean(body.mentionsOnly);

      const updated = await prisma.chatMember.update({
        where: { id: myMember.id },
        data,
      });
      return NextResponse.json({ member: updated });
    }

    // Clear chat for me (keeps conversation and future messages)
    if (action === "CLEAR_CHAT") {
      const now = new Date();
      await prisma.chatMember.update({
        where: { id: myMember.id },
        data: { clearedBeforeAt: now, lastReadAt: now },
      });
      return NextResponse.json({ success: true, clearedBeforeAt: now.toISOString() });
    }

    // Delete chat for me (clears history + removes inbox entry; incoming message reopens without restoring old history)
    if (action === "DELETE_CHAT") {
      const now = new Date();
      await prisma.chatMember.update({
        where: { id: myMember.id },
        data: { clearedBeforeAt: now, deletedChatAt: now, lastReadAt: now },
      });
      return NextResponse.json({ success: true });
    }

    // Group-only management actions
    if (conv.type !== "GROUP") {
      return NextResponse.json({ error: "Action only available for group chats" }, { status: 400 });
    }

    const isOwner = myMember.role === "OWNER";
    const isAdminOrOwner = myMember.role === "OWNER" || myMember.role === "ADMIN";

    if (action === "UPDATE_GROUP") {
      if (!isAdminOrOwner) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      const updated = await prisma.chatConversation.update({
        where: { id: conversationId },
        data: {
          ...(body.title !== undefined ? { title: String(body.title).trim().slice(0, 120) || conv.title } : {}),
          ...(body.description !== undefined ? { description: String(body.description).trim().slice(0, 500) || null } : {}),
          ...(body.avatarMediaId !== undefined ? { avatarMediaId: body.avatarMediaId ? String(body.avatarMediaId) : null } : {}),
        },
      });
      const memberIds = await getActiveMemberUserIds(conversationId);
      await emitChatEventToMembers(memberIds, {
        type: "CHAT_CONVERSATION_UPDATED",
        conversationId,
        senderId: me.id,
      });
      return NextResponse.json({ conversation: updated });
    }

    if (action === "INVITE") {
      if (!isAdminOrOwner) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      const userIds: string[] = Array.isArray(body.userIds)
        ? body.userIds.map((u: unknown) => String(u).trim()).filter(Boolean)
        : [];
      const validUsers = await prisma.user.findMany({
        where: { id: { in: userIds }, approved: true, hasLeftCompany: false },
        select: { id: true },
      });
      const now = new Date();
      for (const u of validUsers) {
        await prisma.chatMember.upsert({
          where: { conversationId_userId: { conversationId, userId: u.id } },
          create: {
            conversationId,
            userId: u.id,
            role: "MEMBER",
            joinedAt: now,
            clearedBeforeAt: now, // Default new members to history from joining
          },
          update: {
            leftAt: null,
            removedAt: null,
            deletedChatAt: null,
            joinedAt: now,
            clearedBeforeAt: now,
          },
        });
      }
      const memberIds = await getActiveMemberUserIds(conversationId);
      await emitChatEventToMembers(memberIds, {
        type: "CHAT_MEMBER_UPDATED",
        conversationId,
        senderId: me.id,
      });
      return NextResponse.json({ success: true, invited: validUsers.map((u) => u.id) });
    }

    if (action === "REMOVE_MEMBER") {
      if (!isAdminOrOwner) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      const targetUserId = String(body.userId || "").trim();
      if (!targetUserId) return NextResponse.json({ error: "userId is required" }, { status: 400 });

      const targetMember = await prisma.chatMember.findUnique({
        where: { conversationId_userId: { conversationId, userId: targetUserId } },
      });
      if (!targetMember) return NextResponse.json({ error: "Member not found" }, { status: 404 });
      if (targetMember.role === "OWNER" && !isOwner) {
        return NextResponse.json({ error: "Only an owner can remove an owner" }, { status: 403 });
      }
      if (targetMember.role === "OWNER") {
        const ownerCount = await prisma.chatMember.count({
          where: { conversationId, role: "OWNER", leftAt: null, removedAt: null },
        });
        if (ownerCount <= 1) {
          return NextResponse.json({ error: "Cannot remove the last owner. Transfer ownership first." }, { status: 400 });
        }
      }

      await prisma.chatMember.update({
        where: { id: targetMember.id },
        data: { removedAt: new Date() },
      });
      // Delete wrapped keys belonging to the removed member so future rotation excludes them
      await prisma.chatConversationKey.deleteMany({
        where: { conversationId, userId: targetUserId },
      });
      const memberIds = await getActiveMemberUserIds(conversationId);
      await emitChatEventToMembers([...memberIds, targetUserId], {
        type: "CHAT_MEMBER_UPDATED",
        conversationId,
        senderId: me.id,
      });
      return NextResponse.json({ success: true });
    }

    if (action === "LEAVE") {
      if (myMember.role === "OWNER") {
        const ownerCount = await prisma.chatMember.count({
          where: { conversationId, role: "OWNER", leftAt: null, removedAt: null },
        });
        if (ownerCount <= 1) {
          return NextResponse.json(
            { error: "Transfer ownership before leaving as the last owner" },
            { status: 400 }
          );
        }
      }
      await prisma.chatMember.update({
        where: { id: myMember.id },
        data: { leftAt: new Date() },
      });
      const memberIds = await getActiveMemberUserIds(conversationId);
      await emitChatEventToMembers(memberIds, {
        type: "CHAT_MEMBER_UPDATED",
        conversationId,
        senderId: me.id,
      });
      return NextResponse.json({ success: true });
    }

    if (action === "SET_ROLE") {
      if (!isOwner) return NextResponse.json({ error: "Only owners can change member roles" }, { status: 403 });
      const targetUserId = String(body.userId || "").trim();
      const nextRole = String(body.role || "MEMBER").toUpperCase();
      if (!["OWNER", "ADMIN", "MEMBER"].includes(nextRole)) {
        return NextResponse.json({ error: "Invalid role" }, { status: 400 });
      }
      const targetMember = await prisma.chatMember.findUnique({
        where: { conversationId_userId: { conversationId, userId: targetUserId } },
      });
      if (!targetMember || targetMember.leftAt || targetMember.removedAt) {
        return NextResponse.json({ error: "Member not found" }, { status: 404 });
      }
      if (targetMember.role === "OWNER" && nextRole !== "OWNER") {
        const ownerCount = await prisma.chatMember.count({
          where: { conversationId, role: "OWNER", leftAt: null, removedAt: null },
        });
        if (ownerCount <= 1) {
          return NextResponse.json({ error: "Cannot demote the last owner" }, { status: 400 });
        }
      }
      await prisma.chatMember.update({
        where: { id: targetMember.id },
        data: { role: nextRole as "OWNER" | "ADMIN" | "MEMBER" },
      });
      const memberIds = await getActiveMemberUserIds(conversationId);
      await emitChatEventToMembers(memberIds, {
        type: "CHAT_MEMBER_UPDATED",
        conversationId,
        senderId: me.id,
      });
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err) {
    console.error("[PATCH /api/chat/conversations/[id]]", err);
    return NextResponse.json({ error: "Failed to update conversation" }, { status: 500 });
  }
}
