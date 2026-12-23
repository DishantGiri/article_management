import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  getAuthenticatedChatUser,
  requireConversationMember,
} from "@/lib/chat/server";
import {
  dispatchDueScheduledMessages,
  dispatchScheduledRow,
} from "@/lib/chat/scheduled";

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

function serializeScheduled(row: {
  id: string;
  conversationId: string;
  senderId: string;
  type: string;
  keyVersion: number;
  ciphertext: string;
  iv: string;
  replyToId: string | null;
  articleId: string | null;
  mediaIdsJson: string | null;
  scheduledFor: Date;
  status: string;
  createdAt: Date;
}) {
  let mediaIds: string[] = [];
  if (row.mediaIdsJson) {
    try {
      const parsed = JSON.parse(row.mediaIdsJson);
      if (Array.isArray(parsed)) mediaIds = parsed.map((x) => String(x)).filter(Boolean);
    } catch {
      mediaIds = [];
    }
  }
  return {
    id: row.id,
    conversationId: row.conversationId,
    senderId: row.senderId,
    type: row.type,
    keyVersion: row.keyVersion,
    ciphertext: row.ciphertext,
    iv: row.iv,
    replyToId: row.replyToId,
    articleId: row.articleId,
    mediaIds,
    scheduledFor: row.scheduledFor.toISOString(),
    status: row.status,
    createdAt: row.createdAt.toISOString(),
  };
}

// GET /api/chat/conversations/[id]/scheduled
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const me = await getAuthenticatedChatUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const conversationId = id?.trim();
  if (!conversationId) return NextResponse.json({ error: "Invalid ID" }, { status: 400 });

  const myMember = await requireConversationMember(conversationId, me.id);
  if (!myMember) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const dispatched = await dispatchDueScheduledMessages(conversationId);

  const rows = await prisma.chatScheduledMessage.findMany({
    where: {
      conversationId,
      senderId: me.id,
      status: "PENDING",
    },
    orderBy: { scheduledFor: "asc" },
  });

  return NextResponse.json({
    scheduled: rows.map(serializeScheduled),
    dispatchedCount: dispatched.length,
  });
}

// POST /api/chat/conversations/[id]/scheduled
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
    const scheduledForRaw = String(body?.scheduledFor || "").trim();
    const scheduledFor = new Date(scheduledForRaw);
    if (!scheduledForRaw || isNaN(scheduledFor.getTime())) {
      return NextResponse.json({ error: "Invalid schedule time" }, { status: 400 });
    }
    if (scheduledFor.getTime() <= Date.now() + 5000) {
      return NextResponse.json({ error: "Scheduled time must be in the future" }, { status: 400 });
    }

    const type = String(body?.type || "TEXT").trim().toUpperCase();
    const ciphertext = String(body?.ciphertext || "");
    const iv = String(body?.iv || "PLAIN");
    const keyVersion = Math.max(1, Number(body?.keyVersion) || 1);
    const replyToId = body?.replyToId ? String(body.replyToId).trim() : null;
    const articleId = body?.articleId ? String(body.articleId).trim() : null;
    const mediaIds: string[] = Array.isArray(body?.mediaIds)
      ? body.mediaIds.map((m: unknown) => String(m).trim()).filter(Boolean)
      : [];

    if (!ALLOWED_MSG_TYPES.has(type) || !ciphertext) {
      return NextResponse.json({ error: "Invalid message payload" }, { status: 400 });
    }

    const created = await prisma.chatScheduledMessage.create({
      data: {
        conversationId,
        senderId: me.id,
        type: type as "TEXT" | "ARTICLE_REF" | "REVIEW_REQUEST" | "IMAGE" | "VIDEO" | "VOICE" | "FILE" | "GIF",
        keyVersion,
        ciphertext,
        iv,
        replyToId,
        articleId,
        mediaIdsJson: mediaIds.length > 0 ? JSON.stringify(mediaIds) : null,
        scheduledFor,
        status: "PENDING",
      },
    });

    return NextResponse.json({ scheduled: serializeScheduled(created) }, { status: 201 });
  } catch (err) {
    console.error("[POST /api/chat/conversations/[id]/scheduled]", err);
    return NextResponse.json({ error: "Failed to schedule message" }, { status: 500 });
  }
}

// PATCH /api/chat/conversations/[id]/scheduled - Send now or reschedule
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

  try {
    const body = await req.json();
    const scheduledId = String(body?.id || "").trim();
    const action = String(body?.action || "SEND_NOW").toUpperCase();
    if (!scheduledId) return NextResponse.json({ error: "Missing scheduled ID" }, { status: 400 });

    const existing = await prisma.chatScheduledMessage.findFirst({
      where: {
        id: scheduledId,
        conversationId,
        senderId: me.id,
        status: "PENDING",
      },
    });
    if (!existing) {
      return NextResponse.json({ error: "Scheduled message not found" }, { status: 404 });
    }

    if (action === "SEND_NOW") {
      const sent = await dispatchScheduledRow(existing);
      return NextResponse.json({ ok: true, message: sent });
    }

    if (action === "RESCHEDULE") {
      const nextTime = new Date(String(body?.scheduledFor || ""));
      if (isNaN(nextTime.getTime()) || nextTime.getTime() <= Date.now() + 5000) {
        return NextResponse.json({ error: "Scheduled time must be in the future" }, { status: 400 });
      }
      const updated = await prisma.chatScheduledMessage.update({
        where: { id: existing.id },
        data: { scheduledFor: nextTime },
      });
      return NextResponse.json({ scheduled: serializeScheduled(updated) });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (err) {
    console.error("[PATCH /api/chat/conversations/[id]/scheduled]", err);
    return NextResponse.json({ error: "Failed to update scheduled message" }, { status: 500 });
  }
}

// DELETE /api/chat/conversations/[id]/scheduled?scheduledId=...
export async function DELETE(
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

  const scheduledId = new URL(req.url).searchParams.get("scheduledId")?.trim();
  if (!scheduledId) return NextResponse.json({ error: "Missing scheduledId" }, { status: 400 });

  await prisma.chatScheduledMessage.updateMany({
    where: {
      id: scheduledId,
      conversationId,
      senderId: me.id,
      status: "PENDING",
    },
    data: { status: "CANCELLED" },
  });

  return NextResponse.json({ ok: true });
}
