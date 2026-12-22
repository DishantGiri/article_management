import { NextRequest, NextResponse } from "next/server";
import {
  getAuthenticatedChatUser,
  requireConversationMember,
  getActiveMemberUserIds,
  emitChatEventToMembers,
} from "@/lib/chat/server";

// POST /api/chat/conversations/[id]/typing - Ephemeral typing indicator (never persisted)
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

  const body = await req.json().catch(() => ({}));
  const isTyping = Boolean(body?.isTyping);

  const memberIds = await getActiveMemberUserIds(conversationId);
  const recipients = memberIds.filter((uid) => uid !== me.id);

  await emitChatEventToMembers(recipients, {
    type: "CHAT_TYPING",
    conversationId,
    senderId: me.id,
    data: {
      userId: me.id,
      userName: me.name,
      isTyping,
      expiresAt: Date.now() + 4500,
    },
  });

  return NextResponse.json({ ok: true });
}
