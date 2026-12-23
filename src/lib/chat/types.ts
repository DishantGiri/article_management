export type ChatConversationType = "DIRECT" | "GROUP";
export type ChatMemberRole = "OWNER" | "ADMIN" | "MEMBER";
export type ChatMessageType =
  | "TEXT"
  | "ARTICLE_REF"
  | "REVIEW_REQUEST"
  | "IMAGE"
  | "VIDEO"
  | "VOICE"
  | "FILE"
  | "GIF";

export type ChatDeliveryStatus = "SENDING" | "SENT" | "DELIVERED" | "SEEN" | "FAILED";

export interface DecryptedMessagePayload {
  text?: string;
  caption?: string;
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
  durationMs?: number;
  articleId?: string;
  articleTitleHint?: string;
  reviewNote?: string;
  reviewerId?: string;
  reviewerName?: string;
  replyPreview?: string;
  replySenderName?: string;
  gifId?: string;
  // End-to-end encrypted KLIPY media metadata (server never inspects whether GIF, sticker, or meme)
  mediaUrl?: string;
  mediaPreviewUrl?: string;
  mediaStillUrl?: string;
  mediaTitle?: string;
  mediaWidth?: number;
  mediaHeight?: number;
  mediaKind?: "gif" | "sticker" | "meme";
  mediaProvider?: "KLIPY";
  mediaSlug?: string;
  // Messenger-style centered system notice (e.g. theme/color/font or group member changes)
  systemEvent?: "THEME_CHANGED" | "GROUP_UPDATED";
  mentions?: string[];
  links?: string[];
}

export interface ChatUserSummary {
  id: string;
  name: string;
  email: string;
  role: string | null;
  image?: string | null;
  approved?: boolean;
}

export interface ChatMemberSummary {
  id: string;
  userId: string;
  role: ChatMemberRole;
  joinedAt: string;
  leftAt?: string | null;
  removedAt?: string | null;
  isPinned: boolean;
  isArchived: boolean;
  isMuted: boolean;
  mutedUntil?: string | null;
  mentionsOnly: boolean;
  lastReadMessageId?: string | null;
  lastReadAt?: string | null;
  clearedBeforeAt?: string | null;
  user: ChatUserSummary;
}

export interface ChatMediaRecord {
  id: string;
  mimeType: string;
  sizeBytes: number;
  keyVersion: number;
  iv: string;
  thumbIv?: string | null;
  durationMs?: number | null;
  hasThumb?: boolean;
}

export interface ChatReactionRecord {
  id: string;
  messageId: string;
  userId: string;
  emoji: string;
}

export interface ChatReceiptRecord {
  userId: string;
  deliveredAt?: string | null;
  seenAt?: string | null;
}

export interface ChatMessageRecord {
  id: string;
  conversationId: string;
  senderId: string;
  senderName?: string;
  senderImage?: string | null;
  clientTxnId: string;
  type: ChatMessageType;
  keyVersion: number;
  ciphertext: string;
  iv: string;
  replyToId?: string | null;
  articleId?: string | null;
  isPinned: boolean;
  pinnedAt?: string | null;
  editedAt?: string | null;
  unsentAt?: string | null;
  createdAt: string;
  reactions: ChatReactionRecord[];
  receipts: ChatReceiptRecord[];
  media: ChatMediaRecord[];
  // Client-only hydrated fields (never stored plaintext on server)
  decrypted?: DecryptedMessagePayload | null;
  decryptError?: boolean;
  localStatus?: ChatDeliveryStatus;
  localError?: string;
}

export interface ScheduledChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  type: ChatMessageType;
  keyVersion: number;
  ciphertext: string;
  iv: string;
  replyToId?: string | null;
  articleId?: string | null;
  mediaIds: string[];
  scheduledFor: string;
  status: "PENDING" | "SENT" | "CANCELLED";
  createdAt: string;
  decrypted?: DecryptedMessagePayload | null;
}

export interface ChatConversationSummary {
  id: string;
  type: ChatConversationType;
  workspace: string;
  title?: string | null;
  description?: string | null;
  avatarMediaId?: string | null;
  createdById: string;
  lastMessageAt?: string | null;
  unreadCount: number;
  me: {
    role: ChatMemberRole;
    isPinned: boolean;
    isArchived: boolean;
    isMuted: boolean;
    mutedUntil?: string | null;
    mentionsOnly: boolean;
    lastReadMessageId?: string | null;
    lastReadAt?: string | null;
    clearedBeforeAt?: string | null;
  };
  members: ChatMemberSummary[];
  latestMessage?: ChatMessageRecord | null;
  keyEnvelope?: {
    keyVersion: number;
    wrappedKey: string;
    wrapIv: string;
    senderPubJwk: string;
  } | null;
}

export interface ChatSlashCommand {
  id: string;
  command: string;
  label: string;
  description: string;
  category: "workflow" | "media" | "chat";
}

export const CHAT_SLASH_COMMANDS: ChatSlashCommand[] = [
  {
    id: "article",
    command: "/article",
    label: "Share article",
    description: "Pick an accessible article and send a secure reference",
    category: "workflow",
  },
  {
    id: "review",
    command: "/review",
    label: "Request review",
    description: "Send a labeled review request for an article",
    category: "workflow",
  },
  {
    id: "gif",
    command: "/gif",
    label: "Insert GIF",
    description: "Search and send animated GIFs via KLIPY",
    category: "media",
  },
  {
    id: "sticker",
    command: "/sticker",
    label: "Insert sticker",
    description: "Browse and send stickers via KLIPY",
    category: "media",
  },
  {
    id: "meme",
    command: "/meme",
    label: "Insert meme",
    description: "Browse and send memes via KLIPY",
    category: "media",
  },
  {
    id: "emoji",
    command: "/emoji",
    label: "Insert emoji",
    description: "Open the native emoji picker",
    category: "media",
  },
  {
    id: "voice",
    command: "/voice",
    label: "Record voice note",
    description: "Start recording a voice message",
    category: "media",
  },
  {
    id: "attach",
    command: "/attach",
    label: "Attach file",
    description: "Upload an encrypted image, video, audio, or document",
    category: "media",
  },
  {
    id: "search",
    command: "/search",
    label: "Search thread",
    description: "Search decrypted messages inside this conversation",
    category: "chat",
  },
  {
    id: "media",
    command: "/media",
    label: "Shared content",
    description: "Open Media, Links, Files, Voice & Pinned tabs",
    category: "chat",
  },
  {
    id: "pin",
    command: "/pin",
    label: "Pin conversation",
    description: "Pin or unpin this thread in your inbox",
    category: "chat",
  },
  {
    id: "mute",
    command: "/mute",
    label: "Mute notifications",
    description: "Toggle mute or silence this conversation",
    category: "chat",
  },
  {
    id: "help",
    command: "/help",
    label: "Show commands",
    description: "List all available slash commands",
    category: "chat",
  },
];

export const CHAT_QUICK_REACTIONS = ["👍", "❤️", "😂", "🎉", "👀", "✅"];

export const CHAT_LOCAL_GIFS = [
  { id: "approved", label: "Approved", emoji: "✅", bg: "from-emerald-500/20 to-teal-500/20", text: "Approved!" },
  { id: "shipped", label: "Shipped", emoji: "🚀", bg: "from-sky-500/20 to-indigo-500/20", text: "Live & Shipped" },
  { id: "review", label: "Reviewing", emoji: "👀", bg: "from-violet-500/20 to-fuchsia-500/20", text: "Checking now..." },
  { id: "thanks", label: "Thank you", emoji: "🙏", bg: "from-amber-500/20 to-orange-500/20", text: "Thanks a lot!" },
  { id: "onit", label: "On it", emoji: "⚡", bg: "from-cyan-500/20 to-blue-500/20", text: "On it!" },
  { id: "nice", label: "Nice work", emoji: "👏", bg: "from-rose-500/20 to-pink-500/20", text: "Great work!" },
];

export const CHAT_ALLOWED_MIME_PREFIXES = [
  "image/",
  "video/",
  "audio/",
  "application/pdf",
  "text/plain",
  "text/csv",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.",
];

export const CHAT_MAX_FILE_BYTES = 25 * 1024 * 1024; // 25 MB limit per attachment
export const CHAT_MAX_TEXT_LENGTH = 8000;

export function isAllowedChatMime(mimeType: string): boolean {
  const m = (mimeType || "").toLowerCase().trim();
  if (!m) return false;
  return CHAT_ALLOWED_MIME_PREFIXES.some((prefix) => m.startsWith(prefix));
}

export function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function extractSafeUrls(text: string): string[] {
  const matches = text.match(/https?:\/\/[^\s<>()]+/gi) || [];
  return Array.from(new Set(matches.filter((u) => isSafeHttpUrl(u))));
}

export function buildDirectKey(workspace: string, userA: string, userB: string): string {
  const sorted = [userA.trim(), userB.trim()].sort();
  return `${workspace.toUpperCase()}:${sorted[0]}:${sorted[1]}`;
}
