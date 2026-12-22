import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { sendRealtimeNotification } from "@/lib/notifier";

export interface AuthenticatedChatUser {
  id: string;
  name: string;
  email: string;
  role: string;
  roles: string[];
  workspace: string;
}

export async function getAuthenticatedChatUser(): Promise<AuthenticatedChatUser | null> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  if (session.user.approved === false) return null;

  const id = String(session.user.id);
  const role = String(session.user.role || "GUEST").toUpperCase();
  const rawRoles = Array.isArray((session.user as { roles?: string[] }).roles)
    ? (session.user as { roles?: string[] }).roles!.map((r) => String(r).toUpperCase())
    : [role];

  return {
    id,
    name: String(session.user.name || "User"),
    email: String(session.user.email || ""),
    role,
    roles: Array.from(new Set([role, ...rawRoles])),
    workspace: "DEFAULT",
  };
}

export async function requireConversationMember(
  conversationId: string,
  userId: string
) {
  const member = await prisma.chatMember.findUnique({
    where: {
      conversationId_userId: {
        conversationId,
        userId,
      },
    },
  });

  if (!member || member.leftAt || member.removedAt) {
    return null;
  }
  return member;
}

export async function getActiveMemberUserIds(conversationId: string): Promise<string[]> {
  const members = await prisma.chatMember.findMany({
    where: {
      conversationId,
      leftAt: null,
      removedAt: null,
    },
    select: { userId: true },
  });
  return members.map((m) => m.userId);
}

/**
 * Push an opaque, plaintext-free realtime chat event to all active participants of a conversation.
 * Uses the existing WebSocket notification bridge in `server.ts` (`/notify`).
 */
export async function emitChatEventToMembers(
  userIds: string[],
  event: {
    type:
      | "CHAT_MESSAGE_CREATED"
      | "CHAT_MESSAGE_UPDATED"
      | "CHAT_MESSAGE_UNSENT"
      | "CHAT_RECEIPT_UPDATED"
      | "CHAT_REACTION_UPDATED"
      | "CHAT_TYPING"
      | "CHAT_CONVERSATION_UPDATED"
      | "CHAT_MEMBER_UPDATED"
      | "CHAT_APPEARANCE_UPDATED";
    conversationId: string;
    senderId?: string | null;
    data?: unknown;
  }
) {
  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
  await Promise.all(
    uniqueIds.map((uid) =>
      sendRealtimeNotification(uid, {
        id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        type: event.type,
        senderId: event.senderId ?? null,
        message: "", // Never put plaintext message content in realtime notifications
        createdAt: new Date(),
        silent: true,
        data: event.data !== undefined ? { conversationId: event.conversationId, ...(event.data as object) } : { conversationId: event.conversationId },
      })
    )
  );
}

/**
 * Enrich an array of userIds with safe public profile fields.
 */
export async function getChatUserMap(userIds: string[]) {
  const unique = Array.from(new Set(userIds.filter(Boolean)));
  if (unique.length === 0) return new Map<string, { id: string; name: string; email: string; role: string | null; image: string | null; approved: boolean }>();

  const rows = await prisma.user.findMany({
    where: { id: { in: unique } },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      image: true,
      approved: true,
    },
  });
  return new Map(rows.map((u) => [u.id, { ...u, role: u.role ? String(u.role) : null }]));
}
