import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  getAuthenticatedChatUser,
  requireConversationMember,
  getActiveMemberUserIds,
  getChatUserMap,
  emitChatEventToMembers,
} from "@/lib/chat/server";
import { dispatchDueScheduledMessages } from "@/lib/chat/scheduled";

const ALLOWED_MSG_TYPES = new Set([
  "TEXT",
  "ARTICLE_REF",
  "REVIEW_REQUEST",
  "IMAGE",
  "VIDEO",
  "VOICE",
  "FILE",
  "GIF",
]);

// GET /api/chat/conversations/[id]/messages - Cursor-paginated encrypted message history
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

  await dispatchDueScheduledMessages(conversationId).catch(() => {});

  const sp = new URL(req.url).searchParams;
  const limit = Math.min(100, Math.max(10, Number(sp.get("limit")) || 40));
  const before = sp.get("before");

  const where: Record<string, unknown> = {
    conversationId,
    deletions: { none: { userId: me.id } },
  };

  if (myMember.clearedBeforeAt) {
    where.createdAt = { gt: myMember.clearedBeforeAt };
  }

  if (before) {
    const beforeDate = new Date(before);
    if (!isNaN(beforeDate.getTime())) {
      where.createdAt = myMember.clearedBeforeAt
        ? { gt: myMember.clearedBeforeAt, lt: beforeDate }
        : { lt: beforeDate };
    }
  }

  const rows = await prisma.chatMessage.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: limit + 1,
    include: {
      reactions: true,
      receipts: true,
      media: true,
    },
  });

  const hasMore = rows.length > limit;
  const slice = hasMore ? rows.slice(0, limit) : rows;
  slice.reverse();

  const userMap = await getChatUserMap(slice.map((r) => r.senderId));

  return NextResponse.json({
    messages: slice.map((m) => ({
      id: m.id,
      conversationId: m.conversationId,
      senderId: m.senderId,
      senderName: userMap.get(m.senderId)?.name || "User",
      senderImage: userMap.get(m.senderId)?.image || null,
      clientTxnId: m.clientTxnId,
      type: m.type,
      keyVersion: m.keyVersion,
      ciphertext: m.unsentAt ? "" : m.ciphertext,
      iv: m.unsentAt ? "" : m.iv,
      replyToId: m.replyToId,
      articleId: m.unsentAt ? null : m.articleId,
      isPinned: m.unsentAt ? false : m.isPinned,
      pinnedAt: m.unsentAt ? null : m.pinnedAt?.toISOString() || null,
      editedAt: m.editedAt?.toISOString() || null,
      unsentAt: m.unsentAt?.toISOString() || null,
      createdAt: m.createdAt.toISOString(),
      reactions: m.unsentAt
        ? []
        : m.reactions.map((r) => ({
            id: r.id,
            messageId: r.messageId,
            userId: r.userId,
            emoji: r.emoji,
          })),
      receipts: m.receipts.map((rc) => ({
        userId: rc.userId,
        deliveredAt: rc.deliveredAt?.toISOString() || null,
        seenAt: rc.seenAt?.toISOString() || null,
      })),
      media: m.unsentAt
        ? []
        : m.media.map((md) => ({
            id: md.id,
            mimeType: md.mimeType,
            sizeBytes: md.sizeBytes,
            keyVersion: md.keyVersion,
            iv: md.iv,
            thumbIv: md.thumbIv,
            durationMs: md.durationMs,
            hasThumb: Boolean(md.thumbStorageKey),
          })),
    })),
    hasMore,
    nextCursor: hasMore && slice[0] ? slice[0].createdAt.toISOString() : null,
  });
}

// POST /api/chat/conversations/[id]/messages - Send an encrypted message (idempotent by clientTxnId)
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

  await dispatchDueScheduledMessages(conversationId).catch(() => {});

  try {
    const body = await req.json();
    const clientTxnId = String(body?.clientTxnId || "").trim().slice(0, 120);
    const type = String(body?.type || "TEXT").toUpperCase();
    const ciphertext = String(body?.ciphertext || "").trim();
    const iv = String(body?.iv || "").trim();
    const keyVersion = Math.max(1, Number(body?.keyVersion) || 1);
    const replyToId = body?.replyToId ? String(body.replyToId).trim() : null;
    const articleId = body?.articleId ? String(body.articleId).trim() : null;
    const mediaIds: string[] = Array.isArray(body?.mediaIds)
      ? body.mediaIds.map((m: unknown) => String(m).trim()).filter(Boolean)
      : [];

    if (!clientTxnId || !ciphertext || !iv) {
      return NextResponse.json({ error: "clientTxnId, ciphertext, and iv are required" }, { status: 400 });
    }
    if (!ALLOWED_MSG_TYPES.has(type)) {
      return NextResponse.json({ error: "Invalid message type" }, { status: 400 });
    }
    if (ciphertext.length > 100000) {
      return NextResponse.json({ error: "Message payload too large" }, { status: 413 });
    }

    // Idempotent deduplication on retry
    const existing = await prisma.chatMessage.findUnique({
      where: {
        conversationId_senderId_clientTxnId: {
          conversationId,
          senderId: me.id,
          clientTxnId,
        },
      },
      include: { reactions: true, receipts: true, media: true },
    });

    if (existing) {
      return NextResponse.json({
        message: {
          ...existing,
          senderName: me.name,
          createdAt: existing.createdAt.toISOString(),
          editedAt: existing.editedAt?.toISOString() || null,
          unsentAt: existing.unsentAt?.toISOString() || null,
          pinnedAt: existing.pinnedAt?.toISOString() || null,
          receipts: existing.receipts.map((rc) => ({
            userId: rc.userId,
            deliveredAt: rc.deliveredAt?.toISOString() || null,
            seenAt: rc.seenAt?.toISOString() || null,
          })),
          media: existing.media.map((md) => ({
            id: md.id,
            mimeType: md.mimeType,
            sizeBytes: md.sizeBytes,
            keyVersion: md.keyVersion,
            iv: md.iv,
            thumbIv: md.thumbIv,
            durationMs: md.durationMs,
            hasThumb: Boolean(md.thumbStorageKey),
          })),
        },
        deduplicated: true,
      });
    }

    const now = new Date();
    const created = await prisma.chatMessage.create({
      data: {
        conversationId,
        senderId: me.id,
        clientTxnId,
        type: type as "TEXT" | "ARTICLE_REF" | "REVIEW_REQUEST" | "IMAGE" | "VIDEO" | "VOICE" | "FILE" | "GIF",
        keyVersion,
        ciphertext,
        iv,
        replyToId,
        articleId,
      },
      include: { reactions: true, receipts: true, media: true },
    });

    // Attach uploaded encrypted media records belonging to this conversation & sender
    let attachedMedia = created.media;
    if (mediaIds.length > 0) {
      await prisma.chatMedia.updateMany({
        where: {
          id: { in: mediaIds },
          conversationId,
          uploaderId: me.id,
          messageId: null,
        },
        data: { messageId: created.id },
      });
      attachedMedia = await prisma.chatMedia.findMany({
        where: { messageId: created.id },
      });
    }

    // Update conversation timestamp & sender's lastReadAt; reopen deleted inbox entries without restoring clearedBeforeAt
    await Promise.all([
      prisma.chatConversation.update({
        where: { id: conversationId },
        data: { lastMessageAt: now },
      }),
      prisma.chatMember.update({
        where: { id: myMember.id },
        data: { lastReadMessageId: created.id, lastReadAt: now, deletedChatAt: null },
      }),
      prisma.chatMember.updateMany({
        where: {
          conversationId,
          leftAt: null,
          removedAt: null,
          deletedChatAt: { not: null },
        },
        data: { deletedChatAt: null },
      }),
    ]);

    const serialized = {
      id: created.id,
      conversationId: created.conversationId,
      senderId: created.senderId,
      senderName: me.name,
      senderImage: null as string | null,
      clientTxnId: created.clientTxnId,
      type: created.type,
      keyVersion: created.keyVersion,
      ciphertext: created.ciphertext,
      iv: created.iv,
      replyToId: created.replyToId,
      articleId: created.articleId,
      isPinned: created.isPinned,
      pinnedAt: null,
      editedAt: null,
      unsentAt: null,
      createdAt: created.createdAt.toISOString(),
      reactions: [],
      receipts: [],
      media: attachedMedia.map((md) => ({
        id: md.id,
        mimeType: md.mimeType,
        sizeBytes: md.sizeBytes,
        keyVersion: md.keyVersion,
        iv: md.iv,
        thumbIv: md.thumbIv,
        durationMs: md.durationMs,
        hasThumb: Boolean(md.thumbStorageKey),
      })),
    };

    const memberIds = await getActiveMemberUserIds(conversationId);
    await emitChatEventToMembers(memberIds, {
      type: "CHAT_MESSAGE_CREATED",
      conversationId,
      senderId: me.id,
      data: { message: serialized },
    });

    return NextResponse.json({ message: serialized }, { status: 201 });
  } catch (err) {
    console.error("[POST /api/chat/conversations/[id]/messages]", err);
    return NextResponse.json({ error: "Failed to send message" }, { status: 500 });
  }
}
