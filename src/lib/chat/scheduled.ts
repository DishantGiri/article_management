import { prisma } from "@/lib/prisma";
import {
  getActiveMemberUserIds,
  getChatUserMap,
  emitChatEventToMembers,
} from "@/lib/chat/server";

export async function dispatchScheduledRow(row: {
  id: string;
  conversationId: string;
  senderId: string;
  type: "TEXT" | "ARTICLE_REF" | "REVIEW_REQUEST" | "IMAGE" | "VIDEO" | "VOICE" | "FILE" | "GIF";
  keyVersion: number;
  ciphertext: string;
  iv: string;
  replyToId: string | null;
  articleId: string | null;
  mediaIdsJson: string | null;
}) {
  // Atomically claim PENDING -> SENT so concurrent callers never double-send
  const claimed = await prisma.chatScheduledMessage.updateMany({
    where: { id: row.id, status: "PENDING" },
    data: { status: "SENT" },
  });
  if (claimed.count === 0) return null;

  let mediaIds: string[] = [];
  if (row.mediaIdsJson) {
    try {
      const parsed = JSON.parse(row.mediaIdsJson);
      if (Array.isArray(parsed)) {
        mediaIds = parsed.map((x) => String(x)).filter(Boolean);
      }
    } catch {
      mediaIds = [];
    }
  }

  const now = new Date();
  const created = await prisma.chatMessage.create({
    data: {
      conversationId: row.conversationId,
      senderId: row.senderId,
      clientTxnId: `sched_${row.id}`,
      type: row.type,
      keyVersion: row.keyVersion,
      ciphertext: row.ciphertext,
      iv: row.iv,
      replyToId: row.replyToId,
      articleId: row.articleId,
    },
    include: { reactions: true, receipts: true, media: true },
  });

  await prisma.chatScheduledMessage.update({
    where: { id: row.id },
    data: { sentMessageId: created.id },
  });

  let attachedMedia = created.media;
  if (mediaIds.length > 0) {
    await prisma.chatMedia.updateMany({
      where: {
        id: { in: mediaIds },
        conversationId: row.conversationId,
        uploaderId: row.senderId,
        messageId: null,
      },
      data: { messageId: created.id },
    });
    attachedMedia = await prisma.chatMedia.findMany({
      where: { messageId: created.id },
    });
  }

  await Promise.all([
    prisma.chatConversation.update({
      where: { id: row.conversationId },
      data: { lastMessageAt: now },
    }),
    prisma.chatMember.updateMany({
      where: { conversationId: row.conversationId, userId: row.senderId },
      data: { lastReadMessageId: created.id, lastReadAt: now, deletedChatAt: null },
    }),
    prisma.chatMember.updateMany({
      where: {
        conversationId: row.conversationId,
        leftAt: null,
        removedAt: null,
        deletedChatAt: { not: null },
      },
      data: { deletedChatAt: null },
    }),
  ]);

  const userMap = await getChatUserMap([row.senderId]);
  const sender = userMap.get(row.senderId);

  const serialized = {
    id: created.id,
    conversationId: created.conversationId,
    senderId: created.senderId,
    senderName: sender?.name || "User",
    senderImage: sender?.image || null,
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

  const memberIds = await getActiveMemberUserIds(row.conversationId);
  await emitChatEventToMembers(memberIds, {
    type: "CHAT_MESSAGE_CREATED",
    conversationId: row.conversationId,
    senderId: row.senderId,
    data: { message: serialized },
  });

  return serialized;
}

export async function dispatchDueScheduledMessages(conversationId?: string) {
  const due = await prisma.chatScheduledMessage.findMany({
    where: {
      status: "PENDING",
      scheduledFor: { lte: new Date() },
      ...(conversationId ? { conversationId } : {}),
    },
    orderBy: { scheduledFor: "asc" },
    take: 25,
  });

  const sent = [];
  for (const row of due) {
    const res = await dispatchScheduledRow(row);
    if (res) sent.push(res);
  }
  return sent;
}
