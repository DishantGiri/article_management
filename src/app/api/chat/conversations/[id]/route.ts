import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  getAuthenticatedChatUser,
  requireConversationMember,
  getActiveMemberUserIds,
  emitChatEventToMembers,
  postChatSystemMessage,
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
      const nextTitle =
        body.title !== undefined ? String(body.title).trim().slice(0, 120) || conv.title : conv.title;
      const nextDesc =
        body.description !== undefined
          ? String(body.description).trim().slice(0, 500) || null
          : conv.description;
      const titleChanged = nextTitle !== conv.title;
      const descChanged = nextDesc !== conv.description;

      const updated = await prisma.chatConversation.update({
        where: { id: conversationId },
        data: {
          title: nextTitle,
          description: nextDesc,
          ...(body.avatarMediaId !== undefined ? { avatarMediaId: body.avatarMediaId ? String(body.avatarMediaId) : null } : {}),
        },
      });
      const memberIds = await getActiveMemberUserIds(conversationId);
      await emitChatEventToMembers(memberIds, {
        type: "CHAT_CONVERSATION_UPDATED",
        conversationId,
        senderId: me.id,
      });
      if (titleChanged) {
        await postChatSystemMessage(
          conversationId,
          me.id,
          me.name,
          `${me.name} renamed the group to ${nextTitle}`,
          "GROUP_UPDATED"
        );
      } else if (descChanged) {
        await postChatSystemMessage(
          conversationId,
          me.id,
          me.name,
          `${me.name} updated the group description`,
          "GROUP_UPDATED"
        );
      }
      return NextResponse.json({ conversation: updated });
    }

    if (action === "INVITE") {
      if (!isAdminOrOwner) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      const userIds: string[] = Array.isArray(body.userIds)
        ? Array.from(new Set(body.userIds.map((u: unknown) => String(u).trim()).filter(Boolean)))
        : [];
      if (userIds.length === 0) {
        return NextResponse.json({ error: "Select at least one member to add" }, { status: 400 });
      }
      const existingActive = await prisma.chatMember.findMany({
        where: { conversationId, userId: { in: userIds }, leftAt: null, removedAt: null },
        select: { userId: true },
      });
      const activeSet = new Set(existingActive.map((m) => m.userId));
      const newIds = userIds.filter((uid) => !activeSet.has(uid));

      if (newIds.length === 0) {
        return NextResponse.json({ success: true, invited: [] });
      }

      const validUsers = await prisma.user.findMany({
        where: { id: { in: newIds }, approved: true, hasLeftCompany: false },
        select: { id: true, name: true },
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
            role: "MEMBER",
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
      if (validUsers.length > 0) {
        const names = validUsers.map((u) => u.name || "Member");
        const label =
          names.length === 1
            ? names[0]
            : names.length === 2
              ? `${names[0]} and ${names[1]}`
              : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
        await postChatSystemMessage(
          conversationId,
          me.id,
          me.name,
          `${me.name} added ${label} to the group`,
          "GROUP_UPDATED"
        );
      }
      return NextResponse.json({ success: true, invited: validUsers.map((u) => u.id) });
    }

    if (action === "REMOVE_MEMBER") {
      if (!isAdminOrOwner) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      const targetUserId = String(body.userId || "").trim();
      if (!targetUserId) return NextResponse.json({ error: "userId is required" }, { status: 400 });
      if (targetUserId === me.id) {
        return NextResponse.json({ error: "Use Leave group to remove yourself" }, { status: 400 });
      }

      const targetMember = await prisma.chatMember.findUnique({
        where: { conversationId_userId: { conversationId, userId: targetUserId } },
      });
      if (!targetMember || targetMember.leftAt || targetMember.removedAt) {
        return NextResponse.json({ error: "Member not found" }, { status: 404 });
      }
      if (targetMember.role === "OWNER" && !isOwner) {
        return NextResponse.json({ error: "Only an owner can remove an owner" }, { status: 403 });
      }
      if (targetMember.role === "ADMIN" && !isOwner) {
        return NextResponse.json({ error: "Only an owner can remove an admin" }, { status: 403 });
      }
      if (targetMember.role === "OWNER") {
        const ownerCount = await prisma.chatMember.count({
          where: { conversationId, role: "OWNER", leftAt: null, removedAt: null },
        });
        if (ownerCount <= 1) {
          return NextResponse.json({ error: "Cannot remove the last owner. Transfer ownership first." }, { status: 400 });
        }
      }

      const targetUser = await prisma.user.findUnique({
        where: { id: targetUserId },
        select: { name: true },
      });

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
      await postChatSystemMessage(
        conversationId,
        me.id,
        me.name,
        `${me.name} removed ${targetUser?.name || "a member"} from the group`,
        "GROUP_UPDATED"
      );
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
      await emitChatEventToMembers([...memberIds, me.id], {
        type: "CHAT_MEMBER_UPDATED",
        conversationId,
        senderId: me.id,
      });
      await postChatSystemMessage(
        conversationId,
        me.id,
        me.name,
        `${me.name} left the group`,
        "GROUP_UPDATED"
      );
      return NextResponse.json({ success: true });
    }

    if (action === "TRANSFER_OWNERSHIP") {
      if (!isOwner) return NextResponse.json({ error: "Only owners can transfer ownership" }, { status: 403 });
      const targetUserId = String(body.userId || "").trim();
      if (!targetUserId || targetUserId === me.id) {
        return NextResponse.json({ error: "Select another member to transfer ownership to" }, { status: 400 });
      }
      const targetMember = await prisma.chatMember.findUnique({
        where: { conversationId_userId: { conversationId, userId: targetUserId } },
      });
      if (!targetMember || targetMember.leftAt || targetMember.removedAt) {
        return NextResponse.json({ error: "Member not found" }, { status: 404 });
      }
      const targetUser = await prisma.user.findUnique({
        where: { id: targetUserId },
        select: { name: true },
      });
      await prisma.$transaction([
        prisma.chatMember.update({
          where: { id: targetMember.id },
          data: { role: "OWNER" },
        }),
        prisma.chatMember.update({
          where: { id: myMember.id },
          data: { role: "ADMIN" },
        }),
      ]);
      const memberIds = await getActiveMemberUserIds(conversationId);
      await emitChatEventToMembers(memberIds, {
        type: "CHAT_MEMBER_UPDATED",
        conversationId,
        senderId: me.id,
      });
      await postChatSystemMessage(
        conversationId,
        me.id,
        me.name,
        `${me.name} transferred group ownership to ${targetUser?.name || "a member"}`,
        "GROUP_UPDATED"
      );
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
      if (targetMember.role === nextRole) {
        return NextResponse.json({ success: true });
      }
      if (targetMember.role === "OWNER" && nextRole !== "OWNER") {
        const ownerCount = await prisma.chatMember.count({
          where: { conversationId, role: "OWNER", leftAt: null, removedAt: null },
        });
        if (ownerCount <= 1) {
          return NextResponse.json({ error: "Cannot demote the last owner" }, { status: 400 });
        }
      }
      const targetUser = await prisma.user.findUnique({
        where: { id: targetUserId },
        select: { name: true },
      });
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
      const roleMsg =
        nextRole === "ADMIN"
          ? `${me.name} made ${targetUser?.name || "a member"} an admin`
          : nextRole === "OWNER"
            ? `${me.name} made ${targetUser?.name || "a member"} an owner`
            : `${me.name} changed ${targetUser?.name || "a member"} to member`;
      await postChatSystemMessage(conversationId, me.id, me.name, roleMsg, "GROUP_UPDATED");
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err) {
    console.error("[PATCH /api/chat/conversations/[id]]", err);
    return NextResponse.json({ error: "Failed to update conversation" }, { status: 500 });
  }
}
