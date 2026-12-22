"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  ArrowLeft,
  ArrowDown,
  Archive,
  Check,
  CheckCheck,
  Copy,
  Edit3,
  Info,
  Lock,
  Maximize2,
  MessageSquare,
  Minimize2,
  MoreVertical,
  Pin,
  Plus,
  Reply,
  Search,
  Settings,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
  RotateCcw,
  FileText,
  Mic,
  Link2,
  Image as ImageIcon,
} from "lucide-react";
import { useChat } from "@/context/ChatContext";
import {
  CHAT_QUICK_REACTIONS,
  isSafeHttpUrl,
  type ChatConversationSummary,
  type ChatMessageRecord,
} from "@/lib/chat/types";
import ChatComposer from "./ChatComposer";
import ChatEncryptedMedia from "./ChatEncryptedMedia";
import ChatArticleCard from "./ChatArticleCard";
import ChatAppearancePanel from "./ChatAppearancePanel";
import { getChatThemeStyleVars } from "@/lib/chat/theme";
import { toast } from "react-hot-toast";

interface ChatUserOption {
  id: string;
  name: string;
  email: string;
  role: string | null;
  image?: string | null;
}

function getConversationTitle(conv: ChatConversationSummary, meId: string): string {
  if (conv.type === "GROUP") return conv.title || "Group Chat";
  const other = conv.members.find((m) => m.userId !== meId);
  return other?.user?.name || "Direct Message";
}

function getInitials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0])
    .join("")
    .toUpperCase() || "U";
}

function formatShortTime(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

function formatDateHeading(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return "Today";
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
}

export function ChatThreadView({
  conversation,
  onBack,
  showBack = true,
  onToggleDetails,
  onOpenAppearance,
}: {
  conversation: ChatConversationSummary;
  onBack?: () => void;
  showBack?: boolean;
  onToggleDetails?: () => void;
  onOpenAppearance?: () => void;
}) {
  const { data: session } = useSession();
  const meId = String(session?.user?.id || "");
  const {
    messagesByConv,
    hasMoreByConv,
    loadingMessages,
    loadOlderMessages,
    sendMessage,
    editMessage,
    togglePinMessage,
    toggleReaction,
    deleteMessage,
    bulkDeleteMessages,
    setReplyTo,
    markVisibleSeen,
    typingByConv,
    getRoomKey,
    updateConversationPrefs,
    clearChatForMe,
    deleteChatForMe,
    getResolvedAppearance,
    systemDark,
  } = useChat();

  const resolvedAppearanceConfig = getResolvedAppearance(conversation.id);
  const { style: chatThemeStyle, resolved: chatThemeResolved } = useMemo(
    () => getChatThemeStyleVars(resolvedAppearanceConfig, systemDark),
    [resolvedAppearanceConfig, systemDark]
  );

  const messages = messagesByConv[conversation.id] || [];
  const typingUsers = typingByConv[conversation.id] || [];

  const [roomKey, setRoomKey] = useState<string | null>(null);
  const [threadSearchOpen, setThreadSearchOpen] = useState(false);
  const [threadSearch, setThreadSearch] = useState("");
  const [showHeaderMenu, setShowHeaderMenu] = useState(false);
  const [editingMsg, setEditingMsg] = useState<{ id: string; text: string } | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [highlightId, setHighlightId] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const isAtBottomRef = useRef(true);

  useEffect(() => {
    let active = true;
    getRoomKey(conversation.id).then((k) => {
      if (active) setRoomKey(k);
    });
    return () => {
      active = false;
    };
  }, [conversation.id, getRoomKey, messages.length]);

  // Scroll to bottom when opening or receiving new message while near bottom
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (isAtBottomRef.current) {
      el.scrollTop = el.scrollHeight;
    } else {
      setShowScrollBottom(true);
    }
  }, [messages.length, conversation.id]);

  // Mark incoming messages Seen only when visible and tab is active
  useEffect(() => {
    if (typeof document === "undefined" || document.visibilityState !== "visible") return;
    const unseen = messages
      .filter(
        (m) =>
          m.senderId !== meId &&
          !m.unsentAt &&
          !m.receipts.some((r) => r.userId === meId && r.seenAt)
      )
      .map((m) => m.id)
      .filter((id) => !id.startsWith("txn_"));
    if (unseen.length > 0 && isAtBottomRef.current) {
      markVisibleSeen(conversation.id, unseen);
    }
  }, [messages, meId, conversation.id, markVisibleSeen]);

  const jumpToMessage = (msgId: string) => {
    const target = document.getElementById(`chat-msg-${msgId}`);
    if (!target) {
      toast("Original message is outside loaded history");
      return;
    }
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightId(msgId);
    setTimeout(() => setHighlightId(null), 1600);
  };

  const filteredMessages = useMemo(() => {
    const q = threadSearch.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter((m) => {
      if (m.unsentAt) return false;
      const body = `${m.decrypted?.text || ""} ${m.decrypted?.caption || ""} ${m.decrypted?.fileName || ""}`.toLowerCase();
      return body.includes(q);
    });
  }, [messages, threadSearch]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectedAllMine = selectedIds.every((id) => {
    const found = messages.find((m) => m.id === id);
    return found?.senderId === meId;
  });

  const renderMessageText = (text: string) => {
    const parts = text.split(/(https?:\/\/[^\s<>()]+)/gi);
    return parts.map((part, idx) => {
      if (isSafeHttpUrl(part)) {
        return (
          <a
            key={idx}
            href={part}
            target="_blank"
            rel="noopener noreferrer"
            className="underline break-all hover:opacity-80"
          >
            {part}
          </a>
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  };

  const convTitle = getConversationTitle(conversation, meId);

  return (
    <div
      className="chat-root flex flex-col h-full min-h-0"
      data-chat-mode={chatThemeResolved.dark ? "dark" : "light"}
      style={chatThemeStyle}
    >
      {/* Header */}
      <div className="px-3 py-2.5 border-b border-slate-200 dark:border-[#2A313B] bg-white dark:bg-[#101318] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          {showBack && (
            <button
              type="button"
              onClick={onBack}
              className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-[#1C222B] text-slate-600 dark:text-[#A3ACB8] cursor-pointer shrink-0"
              aria-label="Back to conversations"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onToggleDetails}
            className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
          >
            <div className="w-9 h-9 rounded-full bg-slate-100 dark:bg-[#1C222B] border border-slate-200 dark:border-[#2A313B] flex items-center justify-center text-xs font-bold text-slate-700 dark:text-[#F3F5F7] shrink-0">
              {conversation.type === "GROUP" ? (
                <Users className="w-4 h-4 text-[#6D8196] dark:text-[#8EAAC4]" />
              ) : (
                getInitials(convTitle)
              )}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 dark:text-[#F3F5F7] truncate">
                {convTitle}
              </p>
              <p className="text-[10px] text-slate-500 dark:text-[#77818E] flex items-center gap-1 truncate">
                <Lock className="w-2.5 h-2.5 text-[#35C98A]" />
                <span>
                  {typingUsers.length > 0
                    ? `${typingUsers[0].userName} is typing...`
                    : conversation.type === "GROUP"
                    ? `${conversation.members.length} members · Encrypted`
                    : "End-to-end encrypted"}
                </span>
              </p>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-1 relative shrink-0">
          <button
            type="button"
            onClick={() => setThreadSearchOpen((v) => !v)}
            className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-[#1C222B] text-slate-500 dark:text-[#A3ACB8] cursor-pointer"
            aria-label="Search in conversation"
          >
            <Search className="w-4 h-4" />
          </button>
          {onOpenAppearance && (
            <button
              type="button"
              onClick={onOpenAppearance}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-[#1C222B] text-slate-500 dark:text-[#A3ACB8] cursor-pointer transition"
              title="Chat appearance"
              aria-label="Chat appearance"
            >
              <Settings className="w-4 h-4" />
            </button>
          )}
          {onToggleDetails && (
            <button
              type="button"
              onClick={onToggleDetails}
              className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-[#1C222B] text-slate-500 dark:text-[#A3ACB8] cursor-pointer"
              aria-label="Conversation details"
            >
              <Info className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowHeaderMenu((v) => !v)}
            className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-[#1C222B] text-slate-500 dark:text-[#A3ACB8] cursor-pointer"
            aria-label="Conversation options"
          >
            <MoreVertical className="w-4 h-4" />
          </button>

          {showHeaderMenu && (
            <div className="absolute right-0 top-full mt-1 w-48 rounded-2xl bg-white dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] shadow-2xl p-1.5 z-50 text-xs">
              <button
                type="button"
                onClick={() => {
                  updateConversationPrefs(conversation.id, { isPinned: !conversation.me.isPinned });
                  setShowHeaderMenu(false);
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-[#1C222B] text-slate-700 dark:text-[#F3F5F7] cursor-pointer"
              >
                <Pin className="w-3.5 h-3.5" />
                <span>{conversation.me.isPinned ? "Unpin chat" : "Pin chat"}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  updateConversationPrefs(conversation.id, { isMuted: !conversation.me.isMuted });
                  setShowHeaderMenu(false);
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-[#1C222B] text-slate-700 dark:text-[#F3F5F7] cursor-pointer"
              >
                {conversation.me.isMuted ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                <span>{conversation.me.isMuted ? "Unmute" : "Mute notifications"}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  updateConversationPrefs(conversation.id, { isArchived: !conversation.me.isArchived });
                  setShowHeaderMenu(false);
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-[#1C222B] text-slate-700 dark:text-[#F3F5F7] cursor-pointer"
              >
                <Archive className="w-3.5 h-3.5" />
                <span>{conversation.me.isArchived ? "Unarchive" : "Archive"}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (window.confirm("Clear chat history for your account only?")) {
                    clearChatForMe(conversation.id);
                  }
                  setShowHeaderMenu(false);
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-[#1C222B] text-amber-600 dark:text-[#F4B740] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear chat for me</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (window.confirm("Remove this conversation from your inbox and clear history for you?")) {
                    deleteChatForMe(conversation.id);
                  }
                  setShowHeaderMenu(false);
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-500/10 text-rose-600 dark:text-[#F06A78] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete chat for me</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Inline Thread Search Bar */}
      {threadSearchOpen && (
        <div className="px-3 py-2 border-b border-slate-200 dark:border-[#2A313B] bg-slate-50 dark:bg-[#15191F] flex items-center gap-2 shrink-0">
          <Search className="w-3.5 h-3.5 text-slate-400" />
          <input
            type="text"
            value={threadSearch}
            onChange={(e) => setThreadSearch(e.target.value)}
            placeholder="Search loaded messages..."
            className="flex-1 text-xs bg-transparent focus:outline-none text-slate-800 dark:text-[#F3F5F7]"
          />
          <span className="text-[10px] text-slate-400">
            {threadSearch ? `${filteredMessages.length} matches` : ""}
          </span>
          <button
            type="button"
            onClick={() => {
              setThreadSearch("");
              setThreadSearchOpen(false);
            }}
            className="p-0.5 text-slate-400 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Multi-Select Bulk Deletion Bar */}
      {selectedIds.length > 0 && (
        <div className="px-3 py-2 bg-[#1C222B] text-[#F3F5F7] flex items-center justify-between gap-2 text-xs shrink-0">
          <span className="font-bold">{selectedIds.length} selected</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={async () => {
                if (!window.confirm(`Delete ${selectedIds.length} message(s) for you?`)) return;
                await bulkDeleteMessages(conversation.id, selectedIds, "me");
                setSelectedIds([]);
              }}
              className="px-2.5 py-1 rounded-lg bg-slate-700 hover:bg-slate-600 font-semibold cursor-pointer"
            >
              Delete for me
            </button>
            {selectedAllMine ? (
              <button
                type="button"
                onClick={async () => {
                  if (!window.confirm(`Unsend ${selectedIds.length} message(s) for everyone?`)) return;
                  await bulkDeleteMessages(conversation.id, selectedIds, "everyone");
                  setSelectedIds([]);
                }}
                className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 font-semibold cursor-pointer"
              >
                Unsend
              </button>
            ) : (
              <span className="text-[10px] text-amber-300">Mixed authors</span>
            )}
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="p-1 rounded hover:bg-white/10 cursor-pointer"
              aria-label="Cancel selection"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Message Timeline */}
      <div
        ref={scrollRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
          const atBottom = distFromBottom < 80;
          isAtBottomRef.current = atBottom;
          if (atBottom) setShowScrollBottom(false);
        }}
        className="chat-timeline flex-1 overflow-y-auto px-3 py-3 space-y-2 relative"
      >
        {hasMoreByConv[conversation.id] && (
          <div className="text-center pb-2">
            <button
              type="button"
              onClick={() => loadOlderMessages(conversation.id)}
              className="px-3 py-1 rounded-full text-[11px] font-semibold bg-white dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] text-slate-600 dark:text-[#A3ACB8] cursor-pointer"
            >
              Load older messages
            </button>
          </div>
        )}

        {loadingMessages && messages.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400">Loading encrypted messages...</div>
        ) : filteredMessages.length === 0 ? (
          <div className="py-16 text-center space-y-2 px-4">
            <Lock className="w-6 h-6 text-[#35C98A] mx-auto" />
            <p className="text-xs font-semibold text-slate-700 dark:text-[#F3F5F7]">
              End-to-end encrypted conversation
            </p>
            <p className="text-[11px] text-slate-400 dark:text-[#77818E]">
              Say hello, share an article with /article, or record a voice note.
            </p>
          </div>
        ) : (
          filteredMessages.map((msg, idx) => {
            const isMine = msg.senderId === meId;
            const prev = filteredMessages[idx - 1];
            const showDate =
              !prev || new Date(prev.createdAt).toDateString() !== new Date(msg.createdAt).toDateString();
            const isSameSender = prev && prev.senderId === msg.senderId && !showDate;
            const isSelected = selectedIds.includes(msg.id);
            const isHighlighted = highlightId === msg.id;

            const otherReceipts = msg.receipts.filter((r) => r.userId !== meId);
            const isSeen = otherReceipts.some((r) => Boolean(r.seenAt));
            const isDelivered = otherReceipts.some((r) => Boolean(r.deliveredAt));

            const groupedReactions = msg.reactions.reduce<Record<string, { count: number; mine: boolean }>>(
              (acc, r) => {
                if (!acc[r.emoji]) acc[r.emoji] = { count: 0, mine: false };
                acc[r.emoji].count += 1;
                if (r.userId === meId) acc[r.emoji].mine = true;
                return acc;
              },
              {}
            );

            return (
              <React.Fragment key={msg.id}>
                {showDate && (
                  <div className="flex items-center justify-center my-3">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-200/80 dark:bg-[#15191F] text-slate-500 dark:text-[#77818E] border border-transparent dark:border-[#2A313B]">
                      {formatDateHeading(msg.createdAt)}
                    </span>
                  </div>
                )}

                <div
                  id={`chat-msg-${msg.id}`}
                  className={`flex flex-col group ${isMine ? "items-end" : "items-start"} ${
                    isSameSender ? "mt-0.5" : "mt-2.5"
                  } ${isHighlighted ? "bg-[#8B7CFF]/15 -mx-2 px-2 py-1 rounded-xl transition-colors" : ""}`}
                >
                  {conversation.type === "GROUP" && !isMine && !isSameSender && (
                    <span className="text-[10px] font-semibold text-slate-500 dark:text-[#A3ACB8] mb-0.5 ml-1">
                      {msg.senderName || "Member"}
                    </span>
                  )}

                  <div className={`flex items-center gap-1.5 max-w-[86%] sm:max-w-[78%] ${isMine ? "flex-row-reverse" : "flex-row"}`}>
                    <div
                      onClick={() => {
                        if (selectedIds.length > 0) toggleSelect(msg.id);
                      }}
                      className={`chat-message transition ${
                        isSelected ? "ring-2 ring-[#8B7CFF]" : ""
                      } ${
                        msg.unsentAt
                          ? "unsent"
                          : isMine
                          ? "outgoing"
                          : ""
                      }`}
                    >
                      {msg.unsentAt ? (
                        <span className="text-xs">Message unsent</span>
                      ) : msg.decryptError ? (
                        <span className="text-xs italic text-amber-600 dark:text-[#F4B740] flex items-center gap-1.5">
                          <Lock className="w-3 h-3" /> Encrypted message (key unavailable)
                        </span>
                      ) : editingMsg?.id === msg.id ? (
                        <div className="space-y-1.5 min-w-[180px]">
                          <textarea
                            rows={2}
                            value={editingMsg.text}
                            onChange={(e) => setEditingMsg({ ...editingMsg, text: e.target.value })}
                            className="w-full p-1.5 text-xs rounded-lg bg-white dark:bg-[#101318] border border-slate-200 dark:border-[#2A313B]"
                          />
                          <div className="flex justify-end gap-1.5 text-[10px]">
                            <button
                              type="button"
                              onClick={() => setEditingMsg(null)}
                              className="px-2 py-0.5 rounded bg-slate-200 dark:bg-[#1C222B] cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await editMessage(conversation.id, msg.id, editingMsg.text);
                                setEditingMsg(null);
                              }}
                              className="px-2 py-0.5 rounded bg-[#6D8196] dark:bg-[#8EAAC4] text-white dark:text-[#0B0D10] font-bold cursor-pointer"
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          {msg.replyToId && (
                            <button
                              type="button"
                              onClick={() => jumpToMessage(msg.replyToId!)}
                              className="block w-full text-left px-2 py-1 rounded-lg bg-black/5 dark:bg-white/5 border-l-2 border-[#8B7CFF] text-[11px] opacity-85 cursor-pointer"
                            >
                              <span className="font-bold mr-1">{msg.decrypted?.replySenderName || "Reply"}:</span>
                              <span className="truncate">{msg.decrypted?.replyPreview || "Jump to message"}</span>
                            </button>
                          )}

                          {msg.media && msg.media.length > 0 && (
                            <div className="space-y-1.5">
                              {msg.media.map((m) => (
                                <ChatEncryptedMedia
                                  key={m.id}
                                  media={m}
                                  roomKey={roomKey}
                                  fileName={msg.decrypted?.fileName}
                                />
                              ))}
                            </div>
                          )}

                          {msg.articleId && (
                            <ChatArticleCard
                              articleId={msg.articleId}
                              isReviewRequest={msg.type === "REVIEW_REQUEST"}
                              reviewNote={msg.decrypted?.reviewNote}
                              reviewerName={msg.decrypted?.reviewerName}
                            />
                          )}

                          {msg.decrypted?.text && <p>{renderMessageText(msg.decrypted.text)}</p>}
                          {msg.decrypted?.caption && <p className="text-xs">{renderMessageText(msg.decrypted.caption)}</p>}

                          {msg.localStatus === "FAILED" && (
                            <div className="flex items-center gap-2 text-[10px] text-rose-600 dark:text-[#F06A78] pt-1">
                              <span>{msg.localError || "Failed to send"}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  sendMessage(conversation.id, msg.decrypted || {}, {
                                    type: msg.type,
                                    replyToId: msg.replyToId,
                                    articleId: msg.articleId,
                                    retryTxnId: msg.clientTxnId,
                                  })
                                }
                                className="inline-flex items-center gap-1 font-bold underline cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" /> Retry
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Hover Actions */}
                    {!msg.unsentAt && (
                      <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center gap-0.5 bg-white dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] rounded-full p-0.5 shadow-sm shrink-0">
                        <button
                          type="button"
                          onClick={() => setReplyTo(conversation.id, msg)}
                          className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-[#1C222B] text-slate-500 cursor-pointer"
                          title="Reply"
                          aria-label="Reply"
                        >
                          <Reply className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleReaction(conversation.id, msg.id, CHAT_QUICK_REACTIONS[0])}
                          className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-[#1C222B] text-xs leading-none cursor-pointer"
                          title="React"
                          aria-label="React"
                        >
                          👍
                        </button>
                        {msg.decrypted?.text && (
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(msg.decrypted?.text || "");
                              toast.success("Copied");
                            }}
                            className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-[#1C222B] text-slate-500 cursor-pointer"
                            title="Copy"
                            aria-label="Copy"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                        )}
                        {isMine && msg.type === "TEXT" && (
                          <button
                            type="button"
                            onClick={() => setEditingMsg({ id: msg.id, text: msg.decrypted?.text || "" })}
                            className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-[#1C222B] text-slate-500 cursor-pointer"
                            title="Edit"
                            aria-label="Edit"
                          >
                            <Edit3 className="w-3 h-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => togglePinMessage(conversation.id, msg.id)}
                          className={`p-1 rounded-full hover:bg-slate-100 dark:hover:bg-[#1C222B] cursor-pointer ${
                            msg.isPinned ? "text-[#8B7CFF]" : "text-slate-500"
                          }`}
                          title={msg.isPinned ? "Unpin" : "Pin"}
                          aria-label="Pin"
                        >
                          <Pin className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleSelect(msg.id)}
                          className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-[#1C222B] text-slate-500 cursor-pointer"
                          title="Select"
                          aria-label="Select"
                        >
                          <Check className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            deleteMessage(conversation.id, msg.id, isMine ? "everyone" : "me")
                          }
                          className="p-1 rounded-full hover:bg-rose-500/10 text-rose-500 cursor-pointer"
                          title={isMine ? "Unsend for everyone" : "Delete for me"}
                          aria-label={isMine ? "Unsend for everyone" : "Delete for me"}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Reactions Strip */}
                  {Object.keys(groupedReactions).length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1 px-1">
                      {Object.entries(groupedReactions).map(([emoji, info]) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => toggleReaction(conversation.id, msg.id, emoji)}
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer ${
                            info.mine
                              ? "bg-[#8B7CFF]/15 border-[#8B7CFF]/40 text-slate-900 dark:text-[#F3F5F7]"
                              : "bg-white dark:bg-[#15191F] border-slate-200 dark:border-[#2A313B] text-slate-600 dark:text-[#A3ACB8]"
                          }`}
                        >
                          <span>{emoji}</span>
                          <span>{info.count}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Timestamp & Delivery/Seen receipt */}
                  <div className="flex items-center gap-1 mt-0.5 px-1 text-[10px] text-slate-400 dark:text-[#77818E]">
                    {msg.isPinned && <Pin className="w-2.5 h-2.5 text-[#8B7CFF]" />}
                    <span>{formatShortTime(msg.createdAt)}</span>
                    {msg.editedAt && <span>· edited</span>}
                    {isMine && !msg.unsentAt && (
                      <span className="inline-flex items-center" title={isSeen ? "Seen" : isDelivered ? "Delivered" : "Sent"}>
                        {msg.localStatus === "SENDING" ? (
                          <span>Sending</span>
                        ) : msg.localStatus === "FAILED" ? (
                          <span className="text-rose-500">Failed</span>
                        ) : isSeen ? (
                          <CheckCheck className="w-3 h-3 text-[#55B9E8]" />
                        ) : isDelivered ? (
                          <CheckCheck className="w-3 h-3 text-slate-400" />
                        ) : (
                          <Check className="w-3 h-3 text-slate-400" />
                        )}
                      </span>
                    )}
                  </div>
                </div>
              </React.Fragment>
            );
          })
        )}

        {showScrollBottom && (
          <button
            type="button"
            onClick={() => {
              const el = scrollRef.current;
              if (el) el.scrollTop = el.scrollHeight;
              setShowScrollBottom(false);
            }}
            className="sticky bottom-2 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#1C222B] text-[#F3F5F7] border border-[#2A313B] text-[11px] font-bold shadow-lg cursor-pointer"
          >
            <ArrowDown className="w-3 h-3" /> New messages
          </button>
        )}
      </div>

      {/* Composer */}
      <ChatComposer
        conversationId={conversation.id}
        onOpenSearch={() => setThreadSearchOpen(true)}
        onOpenMedia={onToggleDetails}
      />
    </div>
  );
}

export function ChatDetailsDrawer({
  conversation,
  onClose,
}: {
  conversation: ChatConversationSummary;
  onClose: () => void;
}) {
  const { data: session } = useSession();
  const meId = String(session?.user?.id || "");
  const { messagesByConv, getRoomKey } = useChat();
  const [tab, setTab] = useState<"media" | "links" | "files" | "voice" | "pinned" | "members">("media");
  const [roomKey, setRoomKey] = useState<string | null>(null);

  const messages = messagesByConv[conversation.id] || [];

  useEffect(() => {
    getRoomKey(conversation.id).then(setRoomKey);
  }, [conversation.id, getRoomKey]);

  const mediaMsgs = messages.filter((m) => !m.unsentAt && (m.type === "IMAGE" || m.type === "VIDEO"));
  const voiceMsgs = messages.filter((m) => !m.unsentAt && m.type === "VOICE");
  const fileMsgs = messages.filter((m) => !m.unsentAt && m.type === "FILE");
  const pinnedMsgs = messages.filter((m) => !m.unsentAt && m.isPinned);
  const linkMsgs = messages.filter((m) => !m.unsentAt && (m.decrypted?.links?.length || 0) > 0);

  return (
    <div className="h-full flex flex-col bg-white dark:bg-[#101318] border-l border-slate-200 dark:border-[#2A313B]">
      <div className="p-3 border-b border-slate-200 dark:border-[#2A313B] flex items-center justify-between">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A3ACB8]">
          Shared Content &amp; Details
        </h3>
        <button type="button" onClick={onClose} className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-[#1C222B] cursor-pointer">
          <X className="w-4 h-4 text-slate-400" />
        </button>
      </div>

      <div className="flex items-center gap-1 p-2 border-b border-slate-200 dark:border-[#2A313B] overflow-x-auto no-scrollbar">
        {[
          { id: "media", label: "Media", icon: ImageIcon, count: mediaMsgs.length },
          { id: "voice", label: "Voice", icon: Mic, count: voiceMsgs.length },
          { id: "files", label: "Files", icon: FileText, count: fileMsgs.length },
          { id: "links", label: "Links", icon: Link2, count: linkMsgs.length },
          { id: "pinned", label: "Pinned", icon: Pin, count: pinnedMsgs.length },
          { id: "members", label: "Members", icon: Users, count: conversation.members.length },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                tab === t.id
                  ? "bg-[#6D8196] dark:bg-[#1C222B] text-white dark:text-[#F3F5F7]"
                  : "text-slate-500 dark:text-[#A3ACB8] hover:bg-slate-100 dark:hover:bg-[#1C222B]/60"
              }`}
            >
              <Icon className="w-3 h-3" />
              <span>{t.label}</span>
              <span className="opacity-70">{t.count}</span>
            </button>
          );
        })}
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2 text-xs">
        {tab === "media" &&
          (mediaMsgs.length === 0 ? (
            <p className="text-center text-slate-400 py-8">No shared images or videos yet.</p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {mediaMsgs.flatMap((m) =>
                m.media.map((md) => (
                  <ChatEncryptedMedia key={md.id} media={md} roomKey={roomKey} fileName={m.decrypted?.fileName} />
                ))
              )}
            </div>
          ))}

        {tab === "voice" &&
          (voiceMsgs.length === 0 ? (
            <p className="text-center text-slate-400 py-8">No voice notes yet.</p>
          ) : (
            voiceMsgs.flatMap((m) =>
              m.media.map((md) => (
                <ChatEncryptedMedia key={md.id} media={md} roomKey={roomKey} fileName={m.decrypted?.fileName} />
              ))
            )
          ))}

        {tab === "files" &&
          (fileMsgs.length === 0 ? (
            <p className="text-center text-slate-400 py-8">No files shared yet.</p>
          ) : (
            fileMsgs.flatMap((m) =>
              m.media.map((md) => (
                <ChatEncryptedMedia key={md.id} media={md} roomKey={roomKey} fileName={m.decrypted?.fileName} />
              ))
            )
          ))}

        {tab === "links" &&
          (linkMsgs.length === 0 ? (
            <p className="text-center text-slate-400 py-8">No links shared yet.</p>
          ) : (
            linkMsgs.flatMap((m) =>
              (m.decrypted?.links || []).map((url, i) => (
                <a
                  key={`${m.id}-${i}`}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block p-2.5 rounded-xl bg-slate-50 dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] text-[#6D8196] dark:text-[#8EAAC4] break-all hover:underline"
                >
                  {url}
                </a>
              ))
            )
          ))}

        {tab === "pinned" &&
          (pinnedMsgs.length === 0 ? (
            <p className="text-center text-slate-400 py-8">No pinned messages yet.</p>
          ) : (
            pinnedMsgs.map((m) => (
              <div key={m.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B]">
                <p className="font-bold text-[10px] text-slate-500 dark:text-[#A3ACB8] mb-0.5">
                  {m.senderName || "Member"} · {formatShortTime(m.createdAt)}
                </p>
                <p className="text-slate-800 dark:text-[#F3F5F7]">{m.decrypted?.text || m.type}</p>
              </div>
            ))
          ))}

        {tab === "members" && (
          <div className="space-y-1.5">
            {conversation.members.map((m) => (
              <div key={m.id} className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-[#15191F] border border-slate-200/70 dark:border-[#2A313B]">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-full bg-slate-200 dark:bg-[#1C222B] flex items-center justify-center text-[10px] font-bold shrink-0">
                    {getInitials(m.user.name)}
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-800 dark:text-[#F3F5F7] truncate">
                      {m.user.name} {m.userId === meId ? "(You)" : ""}
                    </p>
                    <p className="text-[10px] text-slate-400 truncate">{m.user.email}</p>
                  </div>
                </div>
                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-200 dark:bg-[#1C222B] text-slate-600 dark:text-[#A3ACB8]">
                  {m.role}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function ChatPanel() {
  const { data: session } = useSession();
  const meId = String(session?.user?.id || "");
  const {
    isOpen,
    isMinimized,
    activeConversationId,
    setActiveConversation,
    conversations,
    loadingConversations,
    totalUnread,
    openPanel,
    closePanel,
    minimizePanel,
    createDirectChat,
    createGroupChat,
    cryptoError,
    connectionState,
    drafts,
  } = useChat();

  const [filter, setFilter] = useState<"ALL" | "UNREAD" | "GROUPS" | "ARCHIVED">("ALL");
  const [search, setSearch] = useState("");
  const [showNewModal, setShowNewModal] = useState<"direct" | "group" | null>(null);
  const [userOptions, setUserOptions] = useState<ChatUserOption[]>([]);
  const [userSearch, setUserSearch] = useState("");
  const [groupTitle, setGroupTitle] = useState("");
  const [groupDesc, setGroupDesc] = useState("");
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [showDetails, setShowDetails] = useState(false);
  const [showAppearance, setShowAppearance] = useState(false);

  // Escape dismisses topmost chat overlay
  useEffect(() => {
    if (!isOpen || isMinimized) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (showAppearance) setShowAppearance(false);
        else if (showNewModal) setShowNewModal(null);
        else if (showDetails) setShowDetails(false);
        else closePanel();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, isMinimized, showAppearance, showNewModal, showDetails, closePanel]);

  useEffect(() => {
    if (!showNewModal) return;
    fetch(`/api/chat/users?q=${encodeURIComponent(userSearch.trim())}`)
      .then((res) => (res.ok ? res.json() : { users: [] }))
      .then((data) => {
        const list: ChatUserOption[] = Array.isArray(data?.users) ? data.users : [];
        setUserOptions(list.filter((u) => u.id !== meId));
      })
      .catch(() => {});
  }, [showNewModal, userSearch, meId]);

  const filteredConversations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return conversations.filter((c) => {
      if (filter === "ARCHIVED") {
        if (!c.me.isArchived) return false;
      } else {
        if (c.me.isArchived) return false;
      }
      if (filter === "UNREAD" && c.unreadCount <= 0) return false;
      if (filter === "GROUPS" && c.type !== "GROUP") return false;
      if (!q) return true;
      const title = getConversationTitle(c, meId).toLowerCase();
      return title.includes(q);
    });
  }, [conversations, filter, search, meId]);

  const activeConv = conversations.find((c) => c.id === activeConversationId) || null;

  if (!session?.user?.id) return null;

  // Minimized floating unread pill
  if (isOpen && isMinimized) {
    return (
      <button
        type="button"
        onClick={() => openPanel()}
        className="fixed bottom-4 right-4 z-[70] inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#1C222B] text-[#F3F5F7] border border-[#2A313B] shadow-2xl text-xs font-bold cursor-pointer hover:bg-[#232A35]"
      >
        <MessageSquare className="w-4 h-4 text-[#8EAAC4]" />
        <span>Messages</span>
        {totalUnread > 0 && (
          <span className="px-1.5 py-0.5 rounded-full bg-[#8B7CFF] text-white text-[10px]">
            {totalUnread}
          </span>
        )}
      </button>
    );
  }

  if (!isOpen) return null;

  return (
    <aside
      aria-label="Private Messages"
      className="fixed top-0 right-0 bottom-0 w-full sm:w-[400px] max-w-full z-[70] bg-white dark:bg-[#101318] border-l border-slate-200 dark:border-[#2A313B] shadow-2xl flex flex-col h-[100dvh]"
    >
      {/* Connection / Crypto Warning Banner */}
      {(connectionState !== "connected" || cryptoError) && (
        <div className="px-3 py-1.5 bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-800/60 text-[11px] text-amber-800 dark:text-[#F4B740] flex items-center gap-1.5 shrink-0">
          <Lock className="w-3 h-3 shrink-0" />
          <span className="truncate">
            {cryptoError || (connectionState === "offline" ? "Offline — messages will retry" : "Reconnecting...")}
          </span>
        </div>
      )}

      {showNewModal ? (
        <div className="flex flex-col h-full">
          <div className="p-3 border-b border-slate-200 dark:border-[#2A313B] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setShowNewModal(null)} className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-[#1C222B] cursor-pointer">
                <ArrowLeft className="w-4 h-4" />
              </button>
              <h2 className="text-sm font-bold text-slate-900 dark:text-[#F3F5F7]">
                {showNewModal === "group" ? "New Group Chat" : "New Direct Message"}
              </h2>
            </div>
            <button type="button" onClick={closePanel} className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-[#1C222B] cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-3 space-y-2.5 flex-1 overflow-y-auto">
            {showNewModal === "group" && (
              <>
                <input
                  type="text"
                  value={groupTitle}
                  onChange={(e) => setGroupTitle(e.target.value)}
                  placeholder="Group name"
                  className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B]"
                />
                <input
                  type="text"
                  value={groupDesc}
                  onChange={(e) => setGroupDesc(e.target.value)}
                  placeholder="Description (optional)"
                  className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B]"
                />
              </>
            )}

            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search teammates..."
              className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B]"
            />

            <div className="space-y-1">
              {userOptions.map((u) => {
                const isSelected = selectedUserIds.includes(u.id);
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={async () => {
                      if (showNewModal === "direct") {
                        setShowNewModal(null);
                        await createDirectChat(u.id);
                      } else {
                        setSelectedUserIds((prev) =>
                          prev.includes(u.id) ? prev.filter((x) => x !== u.id) : [...prev, u.id]
                        );
                      }
                    }}
                    className={`w-full flex items-center justify-between gap-2 p-2.5 rounded-xl text-left text-xs transition cursor-pointer ${
                      isSelected
                        ? "bg-[#8B7CFF]/15 border border-[#8B7CFF]/40"
                        : "hover:bg-slate-50 dark:hover:bg-[#1C222B] border border-transparent"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-[#1C222B] flex items-center justify-center text-[11px] font-bold shrink-0">
                        {getInitials(u.name)}
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-[#F3F5F7] truncate">{u.name}</p>
                        <p className="text-[10px] text-slate-400 truncate">{u.email}</p>
                      </div>
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-[#8B7CFF]" />}
                  </button>
                );
              })}
            </div>
          </div>

          {showNewModal === "group" && (
            <div className="p-3 border-t border-slate-200 dark:border-[#2A313B]">
              <button
                type="button"
                disabled={!groupTitle.trim() || selectedUserIds.length === 0}
                onClick={async () => {
                  const id = await createGroupChat(groupTitle.trim(), groupDesc.trim(), selectedUserIds);
                  if (id) {
                    setShowNewModal(null);
                    setGroupTitle("");
                    setGroupDesc("");
                    setSelectedUserIds([]);
                  }
                }}
                className="w-full py-2.5 rounded-xl bg-[#6D8196] dark:bg-[#8EAAC4] text-white dark:text-[#0B0D10] text-xs font-bold disabled:opacity-40 cursor-pointer"
              >
                Create Group ({selectedUserIds.length})
              </button>
            </div>
          )}
        </div>
      ) : showAppearance ? (
        <ChatAppearancePanel
          conversationId={activeConv?.id || null}
          conversationTitle={activeConv ? getConversationTitle(activeConv, meId) : undefined}
          compact={true}
          onClose={() => setShowAppearance(false)}
        />
      ) : activeConv ? (
        showDetails ? (
          <ChatDetailsDrawer conversation={activeConv} onClose={() => setShowDetails(false)} />
        ) : (
          <ChatThreadView
            conversation={activeConv}
            onBack={() => setActiveConversation(null)}
            onToggleDetails={() => setShowDetails(true)}
            onOpenAppearance={() => {
              setShowDetails(false);
              setShowAppearance(true);
            }}
          />
        )
      ) : (
        /* Conversation List View inside 400px Panel */
        <div className="flex flex-col h-full">
          <div className="px-3.5 py-3 border-b border-slate-200 dark:border-[#2A313B] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#6D8196] dark:text-[#8EAAC4]" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-[#F3F5F7]">Messages</h2>
              {totalUnread > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-[#8B7CFF] text-white text-[10px] font-bold">
                  {totalUnread}
                </span>
              )}
            </div>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => setShowAppearance(true)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-[#1C222B] text-slate-500 dark:text-[#A3ACB8] cursor-pointer"
                title="Chat appearance"
                aria-label="Chat appearance"
              >
                <Settings className="w-4 h-4" />
              </button>
              <Link
                href="/messages"
                onClick={() => closePanel()}
                className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-[#1C222B] text-slate-500 dark:text-[#A3ACB8]"
                title="Open full inbox"
                aria-label="Open full inbox"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </Link>
              <button
                type="button"
                onClick={minimizePanel}
                className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-[#1C222B] text-slate-500 dark:text-[#A3ACB8] cursor-pointer"
                title="Minimize"
                aria-label="Minimize"
              >
                <Minimize2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={closePanel}
                className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-[#1C222B] text-slate-500 dark:text-[#A3ACB8] cursor-pointer"
                title="Close"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="p-3 space-y-2.5 border-b border-slate-100 dark:border-[#2A313B]">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search conversations..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl text-xs bg-slate-100 dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] focus:outline-none focus:border-[#8B7CFF]"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {(["ALL", "UNREAD", "GROUPS", "ARCHIVED"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFilter(f)}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                      filter === f
                        ? "bg-[#6D8196] dark:bg-[#1C222B] text-white dark:text-[#F3F5F7]"
                        : "text-slate-500 dark:text-[#A3ACB8] hover:bg-slate-100 dark:hover:bg-[#1C222B]/60"
                    }`}
                  >
                    {f === "ALL" ? "All" : f === "UNREAD" ? "Unread" : f === "GROUPS" ? "Groups" : "Archived"}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setShowNewModal("direct")}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#6D8196] dark:bg-[#8EAAC4] text-white dark:text-[#0B0D10] text-[10px] font-bold cursor-pointer"
                  title="New chat"
                >
                  <Plus className="w-3 h-3" /> Chat
                </button>
                <button
                  type="button"
                  onClick={() => setShowNewModal("group")}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 dark:bg-[#1C222B] text-slate-700 dark:text-[#F3F5F7] text-[10px] font-bold cursor-pointer"
                  title="New group"
                >
                  <Users className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-[#2A313B]">
            {loadingConversations && conversations.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">Loading conversations...</div>
            ) : filteredConversations.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <MessageSquare className="w-7 h-7 text-slate-300 dark:text-[#2A313B] mx-auto" />
                <p className="text-xs font-semibold text-slate-600 dark:text-[#A3ACB8]">No conversations yet</p>
                <p className="text-[11px] text-slate-400">Start an encrypted chat with a teammate.</p>
              </div>
            ) : (
              filteredConversations.map((c) => {
                const title = getConversationTitle(c, meId);
                const draftText = drafts[c.id];
                const preview = draftText
                  ? `Draft: ${draftText}`
                  : c.latestMessage?.unsentAt
                  ? "Message unsent"
                  : c.latestMessage?.decrypted?.text ||
                    c.latestMessage?.decrypted?.caption ||
                    (c.latestMessage?.type === "VOICE"
                      ? "Voice message"
                      : c.latestMessage?.type === "IMAGE"
                      ? "Image"
                      : c.latestMessage?.type === "VIDEO"
                      ? "Video"
                      : c.latestMessage?.type === "ARTICLE_REF"
                      ? "Shared an article"
                      : c.latestMessage?.type === "REVIEW_REQUEST"
                      ? "Review request"
                      : c.latestMessage
                      ? "Encrypted message"
                      : "No messages yet");

                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setActiveConversation(c.id)}
                    className="w-full px-3.5 py-3 flex items-center gap-3 text-left hover:bg-slate-50 dark:hover:bg-[#1C222B]/60 transition cursor-pointer"
                  >
                    <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-[#1C222B] border border-slate-200 dark:border-[#2A313B] flex items-center justify-center text-xs font-bold text-slate-700 dark:text-[#F3F5F7] shrink-0">
                      {c.type === "GROUP" ? (
                        <Users className="w-4 h-4 text-[#6D8196] dark:text-[#8EAAC4]" />
                      ) : (
                        getInitials(title)
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-[#F3F5F7] truncate flex items-center gap-1">
                          {c.me.isPinned && <Pin className="w-3 h-3 text-[#8B7CFF] shrink-0" />}
                          <span className="truncate">{title}</span>
                          {c.me.isMuted && <VolumeX className="w-3 h-3 text-slate-400 shrink-0" />}
                        </span>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {formatShortTime(c.lastMessageAt)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <p className={`text-[11px] truncate ${draftText ? "text-[#8B7CFF] italic" : "text-slate-500 dark:text-[#77818E]"}`}>
                          {preview}
                        </p>
                        {c.unreadCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-[#8B7CFF] text-white text-[10px] font-bold shrink-0">
                            {c.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
