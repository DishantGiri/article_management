import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  getAuthenticatedChatUser,
  getChatUserMap,
  emitChatEventToMembers,
} from "@/lib/chat/server";
import { buildDirectKey } from "@/lib/chat/types";

// GET /api/chat/conversations - List all active conversations for the current user
export async function GET(req: NextRequest) {
  const me = await getAuthenticatedChatUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const deviceId = (new URL(req.url).searchParams.get("deviceId") || "").trim();

  const memberships = await prisma.chatMember.findMany({
    where: {
      userId: me.id,
      leftAt: null,
      removedAt: null,
      deletedChatAt: null,
    },
    include: {
      conversation: {
        include: {
          members: {
            where: { leftAt: null, removedAt: null },
          },
          messages: {
            where: {
              deletions: { none: { userId: me.id } },
            },
            orderBy: { createdAt: "desc" },
            take: 1,
            include: {
              reactions: true,
              receipts: true,
              media: true,
            },
          },
        },
      },
    },
    orderBy: [
      { isPinned: "desc" },
      { conversation: { lastMessageAt: "desc" } },
      { conversation: { updatedAt: "desc" } },
    ],
  });

  const allUserIds: string[] = [];
  const convIds: string[] = [];
  for (const m of memberships) {
    convIds.push(m.conversationId);
    for (const member of m.conversation.members) {
      allUserIds.push(member.userId);
    }
    if (m.conversation.messages[0]) {
      allUserIds.push(m.conversation.messages[0].senderId);
    }
  }

  const [userMap, keyRows, unreadCounts] = await Promise.all([
    getChatUserMap(allUserIds),
    deviceId && convIds.length > 0
      ? prisma.chatConversationKey.findMany({
          where: {
            conversationId: { in: convIds },
            deviceId,
            userId: me.id,
          },
          orderBy: { keyVersion: "desc" },
        })
      : Promise.resolve([]),
    Promise.all(
      memberships.map(async (m) => {
        const afterDate =
          m.lastReadAt && m.clearedBeforeAt
            ? m.lastReadAt > m.clearedBeforeAt
              ? m.lastReadAt
              : m.clearedBeforeAt
            : m.lastReadAt || m.clearedBeforeAt || m.joinedAt;
        const count = await prisma.chatMessage.count({
          where: {
            conversationId: m.conversationId,
            senderId: { not: me.id },
            unsentAt: null,
            createdAt: { gt: afterDate },
            deletions: { none: { userId: me.id } },
          },
        });
        return [m.conversationId, count] as const;
      })
    ),
  ]);

  const unreadMap = new Map<string, number>(unreadCounts);
  const latestKeyByConv = new Map<string, typeof keyRows[number]>();
  for (const k of keyRows) {
    if (!latestKeyByConv.has(k.conversationId)) {
      latestKeyByConv.set(k.conversationId, k);
    }
  }

  const conversations = memberships.map((m) => {
    const conv = m.conversation;
    const latest = conv.messages[0] || null;
    const visibleLatest =
      latest && (!m.clearedBeforeAt || latest.createdAt > m.clearedBeforeAt)
        ? latest
        : null;
    const env = latestKeyByConv.get(conv.id) || null;

    return {
      id: conv.id,
      type: conv.type,
      workspace: conv.workspace,
      title: conv.title,
      description: conv.description,
      avatarMediaId: conv.avatarMediaId,
      createdById: conv.createdById,
      lastMessageAt: conv.lastMessageAt?.toISOString() || null,
      unreadCount: unreadMap.get(conv.id) || 0,
      me: {
        role: m.role,
        isPinned: m.isPinned,
        isArchived: m.isArchived,
        isMuted: m.isMuted,
        mutedUntil: m.mutedUntil?.toISOString() || null,
        mentionsOnly: m.mentionsOnly,
        lastReadMessageId: m.lastReadMessageId,
        lastReadAt: m.lastReadAt?.toISOString() || null,
        clearedBeforeAt: m.clearedBeforeAt?.toISOString() || null,
      },
      members: conv.members.map((mem) => ({
        id: mem.id,
        userId: mem.userId,
        role: mem.role,
        joinedAt: mem.joinedAt.toISOString(),
        leftAt: mem.leftAt?.toISOString() || null,
        removedAt: mem.removedAt?.toISOString() || null,
        isPinned: mem.isPinned,
        isArchived: mem.isArchived,
        isMuted: mem.isMuted,
        mutedUntil: mem.mutedUntil?.toISOString() || null,
        mentionsOnly: mem.mentionsOnly,
        lastReadMessageId: mem.lastReadMessageId,
        lastReadAt: mem.lastReadAt?.toISOString() || null,
        clearedBeforeAt: mem.clearedBeforeAt?.toISOString() || null,
        user: userMap.get(mem.userId) || {
          id: mem.userId,
          name: "Unknown User",
          email: "",
          role: null,
          image: null,
          approved: false,
        },
      })),
      latestMessage: visibleLatest
        ? {
            id: visibleLatest.id,
            conversationId: visibleLatest.conversationId,
            senderId: visibleLatest.senderId,
            senderName: userMap.get(visibleLatest.senderId)?.name || "User",
            senderImage: userMap.get(visibleLatest.senderId)?.image || null,
            clientTxnId: visibleLatest.clientTxnId,
            type: visibleLatest.type,
            keyVersion: visibleLatest.keyVersion,
            ciphertext: visibleLatest.ciphertext,
            iv: visibleLatest.iv,
            replyToId: visibleLatest.replyToId,
            articleId: visibleLatest.articleId,
            isPinned: visibleLatest.isPinned,
            pinnedAt: visibleLatest.pinnedAt?.toISOString() || null,
            editedAt: visibleLatest.editedAt?.toISOString() || null,
            unsentAt: visibleLatest.unsentAt?.toISOString() || null,
            createdAt: visibleLatest.createdAt.toISOString(),
            reactions: visibleLatest.reactions.map((r) => ({
              id: r.id,
              messageId: r.messageId,
              userId: r.userId,
              emoji: r.emoji,
            })),
            receipts: visibleLatest.receipts.map((rc) => ({
              userId: rc.userId,
              deliveredAt: rc.deliveredAt?.toISOString() || null,
              seenAt: rc.seenAt?.toISOString() || null,
            })),
            media: visibleLatest.media.map((md) => ({
              id: md.id,
              mimeType: md.mimeType,
              sizeBytes: md.sizeBytes,
              keyVersion: md.keyVersion,
              iv: md.iv,
              thumbIv: md.thumbIv,
              durationMs: md.durationMs,
              hasThumb: Boolean(md.thumbStorageKey),
            })),
          }
        : null,
      keyEnvelope: env
        ? {
            keyVersion: env.keyVersion,
            wrappedKey: env.wrappedKey,
            wrapIv: env.wrapIv,
            senderPubJwk: env.senderPubJwk,
          }
        : null,
    };
  });

  return NextResponse.json({ conversations });
}

// POST /api/chat/conversations - Create or reuse a 1:1 direct thread, or create an invite-only group
export async function POST(req: NextRequest) {
  const me = await getAuthenticatedChatUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const type = body?.type === "GROUP" ? "GROUP" : "DIRECT";
    const title = body?.title ? String(body.title).trim().slice(0, 120) : null;
    const description = body?.description ? String(body.description).trim().slice(0, 500) : null;
    const memberIds: string[] = Array.isArray(body?.memberIds)
      ? Array.from(new Set(body.memberIds.map((id: unknown) => String(id).trim()).filter(Boolean)))
      : [];
    const keyEnvelopes: Array<{
      deviceId: string;
      userId: string;
      keyVersion?: number;
      wrappedKey: string;
      wrapIv: string;
      senderPubJwk: string;
    }> = Array.isArray(body?.keyEnvelopes) ? body.keyEnvelopes : [];

    // Ensure creator is included
    const participantIds = Array.from(new Set([me.id, ...memberIds]));

    // Validate all participants are approved, active users
    const validUsers = await prisma.user.findMany({
      where: {
        id: { in: participantIds },
        approved: true,
        hasLeftCompany: false,
      },
      select: { id: true },
    });
    const validIdSet = new Set(validUsers.map((u) => u.id));
    if (!validIdSet.has(me.id)) {
      return NextResponse.json({ error: "Your account is not eligible for chat" }, { status: 403 });
    }
    const filteredIds = participantIds.filter((id) => validIdSet.has(id));

    if (type === "DIRECT") {
      if (filteredIds.length !== 2) {
        return NextResponse.json(
          { error: "Select one eligible teammate to start a direct chat" },
          { status: 400 }
        );
      }
      const otherId = filteredIds.find((id) => id !== me.id)!;
      const directKey = buildDirectKey(me.workspace, me.id, otherId);

      // Reuse existing direct thread (safe against concurrent creation via unique directKey)
      const existing = await prisma.chatConversation.findUnique({
        where: { directKey },
      });

      if (existing) {
        // Restore deletedChatAt for the caller if they previously hid the thread
        await prisma.chatMember.updateMany({
          where: { conversationId: existing.id, userId: me.id },
          data: { deletedChatAt: null, leftAt: null, removedAt: null },
        });
        return NextResponse.json({ conversationId: existing.id, reused: true });
      }

      const conv = await prisma.chatConversation.create({
        data: {
          type: "DIRECT",
          workspace: me.workspace,
          directKey,
          createdById: me.id,
          lastMessageAt: new Date(),
          members: {
            create: [
              { userId: me.id, role: "MEMBER" },
              { userId: otherId, role: "MEMBER" },
            ],
          },
          ...(keyEnvelopes.length > 0
            ? {
                keys: {
                  create: keyEnvelopes
                    .filter((k) => k.deviceId && k.wrappedKey && k.wrapIv && k.senderPubJwk)
                    .map((k) => ({
                      deviceId: String(k.deviceId),
                      userId: String(k.userId),
                      keyVersion: Number(k.keyVersion) || 1,
                      wrappedKey: String(k.wrappedKey),
                      wrapIv: String(k.wrapIv),
                      senderPubJwk: String(k.senderPubJwk),
                    })),
                },
              }
            : {}),
        },
      });

      await emitChatEventToMembers(filteredIds, {
        type: "CHAT_CONVERSATION_UPDATED",
        conversationId: conv.id,
        senderId: me.id,
      });

      return NextResponse.json({ conversationId: conv.id, reused: false }, { status: 201 });
    }

    // GROUP creation
    if (!title) {
      return NextResponse.json({ error: "Group name is required" }, { status: 400 });
    }
    if (filteredIds.length < 2) {
      return NextResponse.json(
        { error: "Invite at least one teammate to create a group" },
        { status: 400 }
      );
    }

    const conv = await prisma.chatConversation.create({
      data: {
        type: "GROUP",
        workspace: me.workspace,
        title,
        description,
        createdById: me.id,
        lastMessageAt: new Date(),
        members: {
          create: filteredIds.map((uid) => ({
            userId: uid,
            role: uid === me.id ? "OWNER" : "MEMBER",
          })),
        },
        ...(keyEnvelopes.length > 0
          ? {
              keys: {
                create: keyEnvelopes
                  .filter((k) => k.deviceId && k.wrappedKey && k.wrapIv && k.senderPubJwk)
                  .map((k) => ({
                    deviceId: String(k.deviceId),
                    userId: String(k.userId),
                    keyVersion: Number(k.keyVersion) || 1,
                    wrappedKey: String(k.wrappedKey),
                    wrapIv: String(k.wrapIv),
                    senderPubJwk: String(k.senderPubJwk),
                  })),
              },
            }
          : {}),
      },
    });

    await emitChatEventToMembers(filteredIds, {
      type: "CHAT_CONVERSATION_UPDATED",
      conversationId: conv.id,
      senderId: me.id,
    });

    return NextResponse.json({ conversationId: conv.id, reused: false }, { status: 201 });
  } catch (err) {
    console.error("[POST /api/chat/conversations]", err);
    return NextResponse.json({ error: "Failed to create conversation" }, { status: 500 });
  }
}
