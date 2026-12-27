"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  ArrowLeft,
  ArrowDown,
  Archive,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Copy,
  Crown,
  Edit3,
  Forward,
  Info,
  KeyRound,
  Lock,
  LogOut,
  Maximize2,
  MessageSquare,
  Minimize2,
  MoreHorizontal,
  MoreVertical,
  Palette,
  Pencil,
  Pin,
  Plus,
  RefreshCw,
  Reply,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  SmilePlus,
  Trash2,
  UserMinus,
  UserPlus,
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
  extractSafeUrls,
  isSafeHttpUrl,
  type ChatConversationSummary,
  type ChatMessageRecord,
} from "@/lib/chat/types";
import ChatComposer, { type ChatComposerDropPayload } from "./ChatComposer";
import ChatEncryptedMedia from "./ChatEncryptedMedia";
import ChatArticleCard from "./ChatArticleCard";
import ChatLinkPreviewCard from "./ChatLinkPreviewCard";
import ChatAppearancePanel from "./ChatAppearancePanel";
import ChatWallpaperLayer from "./ChatWallpaperLayer";
import LinkedDevicesPanel from "./LinkedDevicesPanel";
import { PresenceAvatar, TypingBubble, TypingDots } from "./TypingIndicator";
import ConfirmDialog from "@/components/ConfirmDialog";
import { ANIMATED_WALLPAPER_MAP, getChatThemeStyleVars, isAnimatedWallpaperId, luminance } from "@/lib/chat/theme";
import { isStandaloneEmoji } from "@/lib/chat/klipy-types";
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
    return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
  }
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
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
  onOpenPinned,
  onOpenMembers,
  jumpRequest,
  isWallpaperVisible = true,
  hideHeader = false,
  keyboardOpen = false,
}: {
  conversation: ChatConversationSummary;
  onBack?: () => void;
  showBack?: boolean;
  onToggleDetails?: () => void;
  onOpenAppearance?: () => void;
  onOpenPinned?: () => void;
  onOpenMembers?: () => void;
  jumpRequest?: { id: string; seq: number } | null;
  isWallpaperVisible?: boolean;
  hideHeader?: boolean;
  keyboardOpen?: boolean;
}) {
  const { data: session } = useSession();
  const meId = String(session?.user?.id || "");
  const {
    conversations,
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
    retryDecryptAll,
    deviceId,
    updateConversationPrefs,
    clearChatForMe,
    deleteChatForMe,
    getResolvedAppearance,
    systemDark,
    effectiveAllowMotion,
    prefersReducedMotion,
    isUserOnline,
  } = useChat();

  const [forwardingMsg, setForwardingMsg] = useState<ChatMessageRecord | null>(null);
  const [showRecoveryModal, setShowRecoveryModal] = useState(false);
  const [syncingKeys, setSyncingKeys] = useState(false);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    variant: "danger" | "warning";
    onConfirm: () => void;
  } | null>(null);
  const [swipeState, setSwipeState] = useState<{ msgId: string; dx: number } | null>(null);
  const touchStartRef = useRef<{ msgId: string; x: number; y: number; timer: ReturnType<typeof setTimeout> | null } | null>(null);
  const lastTapRef = useRef<{ msgId: string; at: number } | null>(null);

  const resolvedAppearanceConfig = getResolvedAppearance(conversation.id);
  const { style: chatThemeStyle, resolved: chatThemeResolved } = useMemo(
    () => getChatThemeStyleVars(resolvedAppearanceConfig, systemDark),
    [resolvedAppearanceConfig, systemDark]
  );

  // Determine actual wallpaper backdrop brightness (handles dark wallpapers used with Light site mode)
  const hasWallpaper = resolvedAppearanceConfig.wall !== "Plain" && resolvedAppearanceConfig.intensity > 0;
  const isDarkBackdrop = useMemo(() => {
    const wall = resolvedAppearanceConfig.wall;
    if (resolvedAppearanceConfig.dim >= 45) return true;
    if (hasWallpaper && wall === "photo") return true;
    if (hasWallpaper && isAnimatedWallpaperId(wall)) {
      const entry = ANIMATED_WALLPAPER_MAP.get(wall);
      if (entry) return entry.theme === "dark";
    }
    return chatThemeResolved.dark || luminance(chatThemeResolved.bg) < 0.35;
  }, [resolvedAppearanceConfig.wall, resolvedAppearanceConfig.dim, hasWallpaper, chatThemeResolved.dark, chatThemeResolved.bg]);

  const messages = messagesByConv[conversation.id] || [];
  const typingUsers = typingByConv[conversation.id] || [];

  const [roomKey, setRoomKey] = useState<string | null>(null);
  const [threadSearchOpen, setThreadSearchOpen] = useState(false);
  const [threadSearch, setThreadSearch] = useState("");
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const [showHeaderMenu, setShowHeaderMenu] = useState(false);
  const [editingMsg, setEditingMsg] = useState<{ id: string; text: string } | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [newBelowCount, setNewBelowCount] = useState(0);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [openMenuMsgId, setOpenMenuMsgId] = useState<string | null>(null);
  const [openReactMsgId, setOpenReactMsgId] = useState<string | null>(null);
  const [popoverPlacement, setPopoverPlacement] = useState<"top" | "bottom">("top");
  const [popoverAlign, setPopoverAlign] = useState<"left" | "right">("left");
  const [threadDragActive, setThreadDragActive] = useState(false);
  const [droppedPayload, setDroppedPayload] = useState<ChatComposerDropPayload | null>(null);
  const dragDepthRef = useRef(0);

  const computePlacement = (btn: HTMLElement, neededSpaceAbove: number): "top" | "bottom" => {
    const container = scrollRef.current;
    if (!container) return "top";
    const btnRect = btn.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    const spaceAbove = btnRect.top - containerRect.top;
    const spaceBelow = containerRect.bottom - btnRect.bottom;
    if (spaceAbove < neededSpaceAbove && spaceBelow >= spaceAbove) return "bottom";
    return "top";
  };

  const computeHorizontalAlign = (btn: HTMLElement, neededWidth: number): "left" | "right" => {
    const container = scrollRef.current;
    if (!container) return "right";
    const btnRect = btn.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    const spaceRight = containerRect.right - btnRect.left;
    const spaceLeft = btnRect.right - containerRect.left;
    if (spaceRight < neededWidth && spaceLeft >= spaceRight) return "right";
    return "left";
  };

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const bottomAnchorRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const isAtBottomRef = useRef(true);
  const lastConvIdRef = useRef<string | null>(null);
  const lastTailMsgIdRef = useRef<string | null>(null);

  const scrollToBottom = (behavior: ScrollBehavior = "auto") => {
    const el = scrollRef.current;
    if (!el) return;
    isAtBottomRef.current = true;
    setShowScrollBottom(false);
    setNewBelowCount(0);
    if (behavior === "smooth") {
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    } else {
      el.scrollTop = el.scrollHeight;
    }
  };

  // Cmd/Ctrl+K shortcut opens and focuses the in-thread message search pill
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setThreadSearchOpen(true);
        requestAnimationFrame(() => {
          searchInputRef.current?.focus();
          searchInputRef.current?.select();
        });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (threadSearchOpen) {
      requestAnimationFrame(() => searchInputRef.current?.focus());
    }
  }, [threadSearchOpen]);

  useEffect(() => {
    if (!openMenuMsgId && !openReactMsgId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenMenuMsgId(null);
        setOpenReactMsgId(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openMenuMsgId, openReactMsgId]);

  useEffect(() => {
    let active = true;
    getRoomKey(conversation.id).then((k) => {
      if (active) setRoomKey(k);
    });
    return () => {
      active = false;
    };
  }, [conversation.id, getRoomKey, messages.length]);

  // Reset to bottom when switching conversations, and keep anchored on new tail messages or typing
  useEffect(() => {
    const el = scrollRef.current;
    const convChanged = lastConvIdRef.current !== conversation.id;
    const tailMsg = messages.length > 0 ? messages[messages.length - 1] : null;
    const tailId = tailMsg?.id || null;
    const tailChanged = tailId !== lastTailMsgIdRef.current;

    if (convChanged) {
      lastConvIdRef.current = conversation.id;
      lastTailMsgIdRef.current = tailId;
      isAtBottomRef.current = true;
      setShowScrollBottom(false);
      setNewBelowCount(0);
      if (el) {
        el.scrollTop = el.scrollHeight;
        requestAnimationFrame(() => {
          if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        });
      }
      return;
    }

    if (!el) return;

    if (tailChanged && tailMsg) {
      const hadPreviousTail = lastTailMsgIdRef.current !== null;
      lastTailMsgIdRef.current = tailId;
      const isMine = tailMsg.senderId === meId;

      if (!hadPreviousTail || isMine || isAtBottomRef.current) {
        el.scrollTop = el.scrollHeight;
        requestAnimationFrame(() => {
          if (scrollRef.current && (isMine || isAtBottomRef.current)) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
          }
        });
        setShowScrollBottom(false);
        setNewBelowCount(0);
      } else {
        setShowScrollBottom(true);
        setNewBelowCount((c) => c + 1);
      }
      return;
    }

    // Typing bubble appeared while already at bottom
    if (typingUsers.length > 0 && isAtBottomRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, typingUsers.length, conversation.id, meId]);

  // Mark incoming messages Seen only when visible, active, and tab is focused
  useEffect(() => {
    if (!isWallpaperVisible) return;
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
  }, [messages, meId, conversation.id, markVisibleSeen, isWallpaperVisible]);

  const jumpToMessage = (msgId: string) => {
    const target = document.getElementById(`chat-msg-${msgId}`);
    if (!target) {
      toast("Original message is outside loaded history");
      return;
    }
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightId(msgId);
    setTimeout(() => setHighlightId(null), 1800);
  };

  // Handle external jump requests (e.g., clicking a pinned message in the side panel)
  useEffect(() => {
    if (!jumpRequest?.id) return;
    requestAnimationFrame(() => jumpToMessage(jumpRequest.id));
  }, [jumpRequest?.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  const searchMatches = useMemo(() => {
    const q = threadSearch.trim().toLowerCase();
    if (!q) return [];
    return messages.filter((m) => {
      if (m.unsentAt) return false;
      const body = `${m.decrypted?.text || ""} ${m.decrypted?.caption || ""} ${m.decrypted?.fileName || ""}`.toLowerCase();
      return body.includes(q);
    });
  }, [messages, threadSearch]);

  const searchMatchIdSet = useMemo(() => new Set(searchMatches.map((m) => m.id)), [searchMatches]);

  useEffect(() => {
    if (searchMatches.length > 0) {
      const last = searchMatches.length - 1;
      setActiveMatchIdx(last);
      requestAnimationFrame(() => jumpToMessage(searchMatches[last].id));
    } else {
      setActiveMatchIdx(0);
    }
  }, [threadSearch]); // eslint-disable-line react-hooks/exhaustive-deps

  const stepSearchMatch = (delta: -1 | 1) => {
    if (searchMatches.length === 0) return;
    const nextIdx = (activeMatchIdx + delta + searchMatches.length) % searchMatches.length;
    setActiveMatchIdx(nextIdx);
    jumpToMessage(searchMatches[nextIdx].id);
  };

  const pinnedMessages = useMemo(
    () => messages.filter((m) => !m.unsentAt && m.isPinned),
    [messages]
  );

  // Keep full timeline visible so search highlights & jumps in context
  const filteredMessages = messages;

  // Map each message ID to the list of other participants whose latest seen message is this one
  const seenAvatarsByMsgId = useMemo(() => {
    const map = new Map<string, Array<{ userId: string; name: string; image: string | null }>>();
    const otherMembers = conversation.members.filter((m) => m.userId !== meId);
    for (const member of otherMembers) {
      let lastMsgId: string | null = null;
      for (let i = filteredMessages.length - 1; i >= 0; i--) {
        const m = filteredMessages[i];
        if (m.decrypted?.systemEvent || m.unsentAt || m.id.startsWith("txn_")) continue;
        if (
          m.receipts.some((r) => r.userId === member.userId && Boolean(r.seenAt)) ||
          member.lastReadMessageId === m.id
        ) {
          lastMsgId = m.id;
          break;
        }
      }
      if (lastMsgId) {
        const list = map.get(lastMsgId) || [];
        list.push({
          userId: member.userId,
          name: member.user.name || "User",
          image: member.user.image || null,
        });
        map.set(lastMsgId, list);
      }
    }
    return map;
  }, [conversation.members, filteredMessages, meId]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectedAllMine = selectedIds.every((id) => {
    const found = messages.find((m) => m.id === id);
    return found?.senderId === meId;
  });

  const meName = String(session?.user?.name || "").trim();

  // Build escaped regex matching @everyone and all conversation member names (longest first)
  const mentionNamesRegex = useMemo(() => {
    const names = new Set<string>(["everyone"]);
    for (const m of conversation.members) {
      if (m.user.name?.trim()) names.add(m.user.name.trim());
    }
    const sorted = Array.from(names).sort((a, b) => b.length - a.length);
    const escaped = sorted.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    return escaped.length > 0 ? new RegExp(`(@(?:${escaped.join("|")}))(?=$|[\\s.,!?;:)])`, "gi") : null;
  }, [conversation.members]);

  const renderMentionsInSegment = (segment: string, keyPrefix: string) => {
    if (!mentionNamesRegex) return <React.Fragment key={keyPrefix}>{segment}</React.Fragment>;
    const chunks = segment.split(mentionNamesRegex);
    return chunks.map((chunk, i) => {
      if (chunk.startsWith("@") && chunk.length > 1) {
        const tagName = chunk.slice(1).toLowerCase();
        const isMeTag =
          tagName === "everyone" || (meName && tagName === meName.toLowerCase());
        return (
          <span
            key={`${keyPrefix}-m-${i}`}
            className={`inline-block px-1 py-0.2 rounded-md font-semibold ${isMeTag
                ? "bg-amber-300/35 ring-1 ring-amber-300/60"
                : "bg-black/15 dark:bg-white/15"
              }`}
          >
            {chunk}
          </span>
        );
      }
      return <React.Fragment key={`${keyPrefix}-t-${i}`}>{chunk}</React.Fragment>;
    });
  };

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
      return <React.Fragment key={idx}>{renderMentionsInSegment(part, `p${idx}`)}</React.Fragment>;
    });
  };

  const convTitle = getConversationTitle(conversation, meId);
  const peerMember =
    conversation.type === "DIRECT"
      ? conversation.members.find((m) => m.userId !== meId)
      : null;
  const peerOnline = peerMember ? isUserOnline(peerMember.userId) : false;
  const groupOnlineCount =
    conversation.type === "GROUP"
      ? conversation.members.filter((m) => m.userId !== meId && isUserOnline(m.userId)).length
      : 0;

  return (
    <div
      className="chat-root relative flex flex-col h-full min-h-0 overflow-hidden"
      data-chat-mode={chatThemeResolved.dark ? "dark" : "light"}
      style={chatThemeStyle}
      onDragEnter={(e) => {
        if (!e.dataTransfer?.types?.includes("Files") && !e.dataTransfer?.types?.includes("text/plain")) return;
        e.preventDefault();
        dragDepthRef.current += 1;
        setThreadDragActive(true);
      }}
      onDragOver={(e) => {
        if (!e.dataTransfer?.types?.includes("Files") && !e.dataTransfer?.types?.includes("text/plain")) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
      }}
      onDragLeave={() => {
        dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
        if (dragDepthRef.current === 0) setThreadDragActive(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        dragDepthRef.current = 0;
        setThreadDragActive(false);
        const files = e.dataTransfer?.files ? Array.from(e.dataTransfer.files) : [];
        if (files.length > 0) {
          setDroppedPayload({ files, file: files[0], seq: Date.now() });
          return;
        }
        const droppedText = e.dataTransfer?.getData("text/plain") || e.dataTransfer?.getData("text/uri-list");
        if (droppedText?.trim()) {
          setDroppedPayload({ text: droppedText.trim(), seq: Date.now() });
        }
      }}
    >
      {/* Full-thread drop overlay */}
      {threadDragActive && (
        <div
          className="pointer-events-none absolute inset-3 z-50 rounded-3xl border-2 border-dashed flex flex-col items-center justify-center gap-2 backdrop-blur-xs transition"
          style={{
            borderColor: "var(--chat-accent, #8B7CFF)",
            backgroundColor: chatThemeResolved.dark ? "rgba(16, 19, 24, 0.72)" : "rgba(255, 255, 255, 0.78)",
            color: "var(--chat-text)",
          }}
        >
          <ImageIcon className="w-8 h-8" style={{ color: "var(--chat-accent, #8B7CFF)" }} />
          <p className="text-sm font-bold">Drop to add to message</p>
          <p className="text-xs opacity-75">Images, files, or text go straight into the input box</p>
        </div>
      )}
      {/* Top Chrome Slot (Header + Search + Pinned + Selection bars) */}
      <div className="shrink-0 min-w-0">
        {/* Header (compact sticky MD3/Messenger style on mobile, full actions on desktop) */}
        {!hideHeader && (
          <div
            className="px-2 sm:px-3 py-2 flex items-center justify-between gap-2 shrink-0 border-b transition-colors min-h-[60px]"
            style={{
              backgroundColor: "var(--chat-panel)",
              borderColor: "var(--chat-line)",
              color: "var(--chat-text)",
              paddingTop: "max(0.5rem, env(safe-area-inset-top))",
            }}
          >
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
              {showBack && (
                <button
                  type="button"
                  onClick={onBack}
                  className="w-11 h-11 md:w-9 md:h-9 flex items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0 transition"
                  style={{ color: "var(--chat-text)" }}
                  aria-label="Back to conversations"
                >
                  <ArrowLeft className="w-5 h-5 md:w-4 md:h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onToggleDetails}
                className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
              >
                <PresenceAvatar
                  name={convTitle}
                  isGroup={conversation.type === "GROUP"}
                  online={peerOnline}
                  image={peerMember?.user?.image}
                  size="md"
                />
                <div className="min-w-0 flex-1">
                  <p
                    className="text-[16px] md:text-[14px] font-semibold md:font-bold truncate leading-tight"
                    style={{ color: "var(--chat-text)" }}
                  >
                    {convTitle}
                  </p>
                  <p
                    className="text-[11.5px] md:text-[10.5px] flex items-center gap-1 truncate mt-0.5"
                    style={{ color: "var(--chat-muted)" }}
                  >
                    {typingUsers.length > 0 ? (
                      <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: "var(--chat-accent)" }}>
                        <TypingDots size="xs" />
                        <span className="truncate">
                          {typingUsers.length === 1
                            ? `${typingUsers[0].userName} is typing`
                            : `${typingUsers.length} people typing`}
                        </span>
                      </span>
                    ) : conversation.type === "GROUP" ? (
                      <>
                        <Lock className="w-2.5 h-2.5 text-[#35C98A] shrink-0" />
                        <span className="truncate">
                          {conversation.members.length} members
                          {groupOnlineCount > 0 ? ` · ${groupOnlineCount} online` : " · Private"}
                        </span>
                      </>
                    ) : (
                      <>
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${peerOnline ? "bg-[#35C98A]" : "bg-slate-400"
                            }`}
                        />
                        <span className={peerOnline ? "text-[#35C98A] font-medium" : ""}>
                          {peerOnline ? "Active now" : "Offline"}
                        </span>
                      </>
                    )}
                  </p>
                </div>
              </button>
            </div>

            <div className="flex items-center gap-0.5 relative shrink-0">
              <button
                type="button"
                onClick={() => setThreadSearchOpen((v) => !v)}
                className="w-11 h-11 md:w-9 md:h-9 flex items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer transition"
                style={{ color: threadSearchOpen ? "var(--chat-accent)" : "var(--chat-muted)" }}
                title="Search in conversation (⌘K / Ctrl+K)"
                aria-label="Search in conversation"
              >
                <Search className="w-5 h-5 md:w-4 md:h-4" />
              </button>
              {onOpenAppearance && (
                <button
                  type="button"
                  onClick={onOpenAppearance}
                  className="hidden md:flex w-9 h-9 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer transition"
                  style={{ color: "var(--chat-muted)" }}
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
                  className="hidden md:flex w-9 h-9 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer transition"
                  style={{ color: "var(--chat-muted)" }}
                  title="Conversation details"
                  aria-label="Conversation details"
                >
                  <Info className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowHeaderMenu((v) => !v)}
                className="w-11 h-11 md:w-9 md:h-9 flex items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer transition"
                style={{ color: "var(--chat-muted)" }}
                title="Conversation options"
                aria-label="Conversation options"
              >
                <MoreVertical className="w-5 h-5 md:w-4 md:h-4" />
              </button>

              {showHeaderMenu && (
                <div className="absolute right-0 top-full mt-1 w-56 rounded-2xl bg-white dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] shadow-2xl p-1.5 z-50 text-xs space-y-0.5">
                  {onToggleDetails && (
                    <button
                      type="button"
                      onClick={() => {
                        onToggleDetails();
                        setShowHeaderMenu(false);
                      }}
                      className="md:hidden w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-[#1C222B] text-slate-700 dark:text-[#F3F5F7] cursor-pointer"
                    >
                      <Info className="w-4 h-4" />
                      <span>View details &amp; media</span>
                    </button>
                  )}
                  {onOpenAppearance && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenAppearance();
                        setShowHeaderMenu(false);
                      }}
                      className="md:hidden w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-[#1C222B] text-slate-700 dark:text-[#F3F5F7] cursor-pointer"
                    >
                      <Palette className="w-4 h-4" />
                      <span>Chat appearance</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setShowRecoveryModal(true);
                      setShowHeaderMenu(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-[#1C222B] text-slate-700 dark:text-[#F3F5F7] cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-[#35C98A]" />
                    <span>Linked devices &amp; backup</span>
                  </button>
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
                  {conversation.type === "GROUP" && onOpenMembers && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenMembers();
                        setShowHeaderMenu(false);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-[#1C222B] text-slate-700 dark:text-[#F3F5F7] cursor-pointer"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>Manage members</span>
                    </button>
                  )}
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
                      setShowHeaderMenu(false);
                      setConfirmState({
                        title: "Clear Chat History",
                        message: "Clear chat history for your account only?",
                        confirmLabel: "Clear Chat",
                        variant: "warning",
                        onConfirm: () => {
                          setConfirmState(null);
                          clearChatForMe(conversation.id);
                        },
                      });
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-[#1C222B] text-amber-600 dark:text-[#F4B740] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear chat for me</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowHeaderMenu(false);
                      setConfirmState({
                        title: "Delete Conversation",
                        message: "Remove this conversation from your inbox and clear history for you?",
                        confirmLabel: "Delete",
                        variant: "danger",
                        onConfirm: () => {
                          setConfirmState(null);
                          deleteChatForMe(conversation.id);
                        },
                      });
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
        )}

        {/* Inline Thread Search Bar (sleek rounded pill, zero harsh browser outline, ⌘K support) */}
        {threadSearchOpen && (
          <div
            className="px-3 py-2 border-b shrink-0"
            style={{
              backgroundColor: "var(--chat-panel)",
              borderColor: "var(--chat-line)",
            }}
          >
            <div
              className="flex items-center gap-2 px-3 py-1.5 rounded-full border transition focus-within:ring-2 focus-within:ring-[var(--chat-accent,#8B7CFF)]/40"
              style={{
                backgroundColor: "var(--chat-soft)",
                borderColor: "var(--chat-line)",
              }}
            >
              <Search className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--chat-muted)" }} />
              <input
                ref={searchInputRef}
                type="text"
                value={threadSearch}
                onChange={(e) => setThreadSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    setThreadSearch("");
                    setThreadSearchOpen(false);
                  } else if (e.key === "Enter") {
                    e.preventDefault();
                    stepSearchMatch(e.shiftKey ? 1 : -1);
                  }
                }}
                placeholder="Search in conversation..."
                className="chat-input-bare flex-1 min-w-0 text-xs bg-transparent border-0 outline-none focus:outline-none focus:ring-0"
                style={{ color: "var(--chat-text)" }}
              />
              {threadSearch.trim() ? (
                <div className="flex items-center gap-1 shrink-0">
                  <span
                    className="text-[10px] font-mono tabular-nums px-1"
                    style={{ color: "var(--chat-muted)" }}
                  >
                    {searchMatches.length === 0 ? "0 / 0" : `${activeMatchIdx + 1} / ${searchMatches.length}`}
                  </span>
                  <button
                    type="button"
                    disabled={searchMatches.length === 0}
                    onClick={() => stepSearchMatch(-1)}
                    className="w-6 h-6 flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 disabled:opacity-35 cursor-pointer"
                    style={{ color: "var(--chat-muted)" }}
                    title="Previous match (Enter)"
                    aria-label="Previous match"
                  >
                    <ChevronUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={searchMatches.length === 0}
                    onClick={() => stepSearchMatch(1)}
                    className="w-6 h-6 flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 disabled:opacity-35 cursor-pointer"
                    style={{ color: "var(--chat-muted)" }}
                    title="Next match (Shift+Enter)"
                    aria-label="Next match"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <kbd
                  className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md text-[9.5px] font-mono border opacity-70 shrink-0"
                  style={{ borderColor: "var(--chat-line)", color: "var(--chat-muted)" }}
                >
                  ⌘K
                </kbd>
              )}
              <button
                type="button"
                onClick={() => {
                  setThreadSearch("");
                  setThreadSearchOpen(false);
                }}
                className="w-6 h-6 flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer shrink-0"
                style={{ color: "var(--chat-muted)" }}
                title="Close search (Esc)"
                aria-label="Close search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Pinned Message Quick Banner */}
        {pinnedMessages.length > 0 && (
          <div
            className="px-3.5 py-1.5 border-b flex items-center justify-between gap-2 shrink-0 text-[11px]"
            style={{
              backgroundColor: "var(--chat-panel)",
              borderColor: "var(--chat-line)",
              color: "var(--chat-text)",
            }}
          >
            <button
              type="button"
              onClick={() => jumpToMessage(pinnedMessages[pinnedMessages.length - 1].id)}
              className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer hover:opacity-80 transition"
            >
              <Pin className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--chat-accent)" }} />
              <span className="font-semibold shrink-0">Pinned:</span>
              <span className="truncate opacity-80">
                {(() => {
                  const pm = pinnedMessages[pinnedMessages.length - 1];
                  if (pm.decryptError) return "Encrypted message";
                  if (pm.decrypted?.text) return pm.decrypted.text;
                  if (pm.decrypted?.caption) return pm.decrypted.caption;
                  return pm.type.replace(/_/g, " ").toLowerCase();
                })()}
              </span>
            </button>
            {onOpenPinned && (
              <button
                type="button"
                onClick={onOpenPinned}
                className="text-[10.5px] font-semibold whitespace-nowrap hover:underline cursor-pointer shrink-0"
                style={{ color: "var(--chat-accent)" }}
              >
                {pinnedMessages.length > 1 ? `View all (${pinnedMessages.length})` : "View"}
              </button>
            )}
          </div>
        )}

        {/* Multi-Select Bulk Deletion Bar */}
        {selectedIds.length > 0 && (
          <div className="px-3 py-2 bg-[#1C222B] text-[#F3F5F7] flex items-center justify-between gap-2 text-xs shrink-0">
            <span className="font-bold">{selectedIds.length} selected</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const count = selectedIds.length;
                  setConfirmState({
                    title: "Delete Messages",
                    message: `Delete ${count} message(s) for you?`,
                    confirmLabel: "Delete for me",
                    variant: "warning",
                    onConfirm: async () => {
                      setConfirmState(null);
                      await bulkDeleteMessages(conversation.id, selectedIds, "me");
                      setSelectedIds([]);
                    },
                  });
                }}
                className="px-2.5 py-1 rounded-lg bg-slate-700 hover:bg-slate-600 font-semibold cursor-pointer"
              >
                Delete for me
              </button>
              {selectedAllMine ? (
                <button
                  type="button"
                  onClick={() => {
                    const count = selectedIds.length;
                    setConfirmState({
                      title: "Unsend Messages",
                      message: `Unsend ${count} message(s) for everyone?`,
                      confirmLabel: "Unsend",
                      variant: "danger",
                      onConfirm: async () => {
                        setConfirmState(null);
                        await bulkDeleteMessages(conversation.id, selectedIds, "everyone");
                        setSelectedIds([]);
                      },
                    });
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
      </div>

      {/* Isolated Wallpaper + Scrollable Message Timeline */}
      <div className="relative flex-1 min-h-0 overflow-hidden">
        <ChatWallpaperLayer
          wall={resolvedAppearanceConfig.wall}
          theme={resolvedAppearanceConfig.theme}
          bg={chatThemeResolved.bg}
          dark={chatThemeResolved.dark}
          intensity={resolvedAppearanceConfig.intensity}
          dim={resolvedAppearanceConfig.dim}
          brightness={resolvedAppearanceConfig.brightness}
          photoId={resolvedAppearanceConfig.photoId}
          focalX={resolvedAppearanceConfig.focalX}
          focalY={resolvedAppearanceConfig.focalY}
          allowMotion={effectiveAllowMotion}
          isVisible={isWallpaperVisible}
        />
        <div
          ref={scrollRef}
          onClick={() => {
            if (openMenuMsgId) setOpenMenuMsgId(null);
            if (openReactMsgId) setOpenReactMsgId(null);
          }}
          onScroll={(e) => {
            const el = e.currentTarget;
            const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
            const atBottom = distFromBottom < 90;
            isAtBottomRef.current = atBottom;
            if (atBottom) {
              setShowScrollBottom(false);
              setNewBelowCount(0);
            } else if (messages.length > 0 && distFromBottom > 160) {
              setShowScrollBottom(true);
            }
          }}
          className="relative z-10 h-full overflow-y-auto overflow-x-hidden px-3.5 sm:px-5 py-4"
        >
          <div className="min-h-full flex flex-col justify-end space-y-2">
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
              <div className="py-12 text-center text-xs text-slate-400">Loading messages...</div>
            ) : null}

            {/* Single Compact Multi-Device Recovery Banner (replaces repetitive error bubbles) */}
            {(() => {
              const decryptErrCount = filteredMessages.filter((m) => !m.unsentAt && m.decryptError).length;
              if (decryptErrCount === 0) return null;
              return (
                <div
                  className="mx-auto my-2 w-full max-w-md rounded-2xl border p-3 shadow-sm backdrop-blur-xs space-y-2 text-xs"
                  style={{
                    backgroundColor: chatThemeResolved.dark ? "rgba(21, 25, 31, 0.88)" : "rgba(255, 255, 255, 0.92)",
                    borderColor: chatThemeResolved.dark ? "rgba(139, 124, 255, 0.35)" : "rgba(139, 124, 255, 0.3)",
                    color: "var(--chat-text)",
                  }}
                >
                  <div className="flex items-start gap-2.5">
                    {syncingKeys ? (
                      <RefreshCw className="w-4 h-4 text-[#8B7CFF] animate-spin shrink-0 mt-0.5" />
                    ) : (
                      <KeyRound className="w-4 h-4 text-[#8B7CFF] shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold leading-snug">
                        {syncingKeys
                          ? "Syncing your messages from other devices…"
                          : "Verify this device to restore your chat history."}
                      </p>
                      <p className="text-[11px] opacity-75 mt-0.5">
                        {decryptErrCount} older message{decryptErrCount === 1 ? "" : "s"} were encrypted on another browser. Messages are never deleted.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 pl-6">
                    <button
                      type="button"
                      onClick={async () => {
                        if (!deviceId) {
                          setShowRecoveryModal(true);
                          return;
                        }
                        setSyncingKeys(true);
                        try {
                          await fetch("/api/chat/devices", {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ deviceId, action: "VERIFY" }),
                          });
                          const count = await retryDecryptAll();
                          toast.success(
                            count > 0
                              ? `Verified & restored ${count} message${count === 1 ? "" : "s"}`
                              : "Device verified. Enter recovery key if older messages need restoring."
                          );
                        } finally {
                          setSyncingKeys(false);
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#8B7CFF] text-white text-[11px] font-semibold cursor-pointer hover:opacity-90"
                    >
                      Verify device
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowRecoveryModal(true)}
                      className="px-2.5 py-1 rounded-lg border border-[#8B7CFF]/40 text-[#8B7CFF] text-[11px] font-semibold cursor-pointer hover:bg-[#8B7CFF]/10"
                    >
                      Enter recovery key
                    </button>
                    <button
                      type="button"
                      disabled={syncingKeys}
                      onClick={async () => {
                        setSyncingKeys(true);
                        try {
                          const count = await retryDecryptAll();
                          toast(
                            count > 0 ? `Restored ${count} message${count === 1 ? "" : "s"}` : "No new keys available yet",
                            { icon: count > 0 ? "🔓" : "ℹ️" }
                          );
                        } finally {
                          setSyncingKeys(false);
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-50"
                      style={{ borderColor: "var(--chat-line)" }}
                    >
                      Retry sync
                    </button>
                  </div>
                </div>
              );
            })()}

            {loadingMessages && messages.length === 0 ? null : filteredMessages.length === 0 ? (
              <div className="py-16 text-center space-y-2 px-4">
                <Lock className="w-6 h-6 text-[#35C98A] mx-auto" />
                <p className="text-xs font-semibold text-slate-700 dark:text-[#F3F5F7]">
                  Private team conversation
                </p>
                <p className="text-[11px] text-slate-400 dark:text-[#77818E]">
                  Say hello, share an article with /article, or record a voice note.
                </p>
              </div>
            ) : (
              filteredMessages.map((msg, idx) => {
                const isMine = msg.senderId === meId;
                const prev = filteredMessages[idx - 1];
                const next = filteredMessages[idx + 1];
                const showDate =
                  !prev || new Date(prev.createdAt).toDateString() !== new Date(msg.createdAt).toDateString();
                const isSameSender =
                  Boolean(prev) &&
                  !prev.decrypted?.systemEvent &&
                  prev.senderId === msg.senderId &&
                  !showDate;
                const nextDiffDate =
                  !next || new Date(next.createdAt).toDateString() !== new Date(msg.createdAt).toDateString();
                const isSameAsNext =
                  Boolean(next) &&
                  !next.decrypted?.systemEvent &&
                  next.senderId === msg.senderId &&
                  !nextDiffDate;
                const groupCornerClass = isSameSender && isSameAsNext
                  ? "grp-mid"
                  : isSameSender
                    ? "grp-last"
                    : isSameAsNext
                      ? "grp-first"
                      : "grp-single";
                const isSwiping = swipeState?.msgId === msg.id && swipeState.dx > 0;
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
                        <span
                          className={`px-3 py-0.5 rounded-full text-[10.5px] font-semibold backdrop-blur-xs shadow-sm border ${chatThemeResolved.dark
                              ? "bg-black/40 text-white/95 border-white/15"
                              : "bg-white/80 text-slate-700 border-black/10"
                            }`}
                        >
                          {formatDateHeading(msg.createdAt)}
                        </span>
                      </div>
                    )}

                    {msg.decrypted?.systemEvent === "THEME_CHANGED" || msg.decrypted?.systemEvent === "GROUP_UPDATED" ? (
                      <div id={`chat-msg-${msg.id}`} className="flex items-center justify-center my-2 px-4">
                        <span
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium backdrop-blur-xs border shadow-xs text-center ${chatThemeResolved.dark
                              ? "bg-black/45 text-white/90 border-white/15"
                              : "bg-white/85 text-slate-700 border-black/10"
                            }`}
                        >
                          {msg.decrypted.systemEvent === "THEME_CHANGED" ? (
                            <Palette className="w-3 h-3 shrink-0" style={{ color: "var(--chat-accent)" }} />
                          ) : (
                            <Users className="w-3 h-3 shrink-0" style={{ color: "var(--chat-accent)" }} />
                          )}
                          <span>{msg.decrypted.text}</span>
                        </span>
                      </div>
                    ) : (
                      <div
                        id={`chat-msg-${msg.id}`}
                        className={`relative flex flex-col group ${isMine ? "items-end" : "items-start"} ${openMenuMsgId === msg.id || openReactMsgId === msg.id ? "z-40" : "z-0"
                          } ${isSameSender ? "mt-0.5" : "mt-2.5"
                          } ${isHighlighted ? "bg-[#8B7CFF]/15 -mx-2 px-2 py-1 rounded-xl transition-colors" : ""}`}
                      >
                        {conversation.type === "GROUP" && !isMine && !isSameSender && (
                          <span
                            className={`text-[10.5px] font-semibold mb-0.5 ml-1.5 px-1.5 py-0.5 rounded-full ${hasWallpaper
                                ? isDarkBackdrop
                                  ? "bg-black/40 text-white/95 backdrop-blur-[2px]"
                                  : "bg-white/75 text-slate-800 backdrop-blur-[2px]"
                                : isDarkBackdrop
                                  ? "text-white/90"
                                  : "text-slate-700"
                              }`}
                          >
                            {msg.senderName || "Member"}
                          </span>
                        )}

                        <div
                          className="relative max-w-[82%] sm:max-w-[72%] transition-transform duration-150 ease-out"
                          style={
                            isSwiping
                              ? { transform: `translate3d(${Math.min(68, swipeState.dx)}px, 0, 0)`, transition: "none" }
                              : undefined
                          }
                          onTouchStart={(e) => {
                            if (msg.unsentAt || editingMsg?.id === msg.id) return;
                            const t = e.touches[0];
                            if (!t) return;
                            const timer = setTimeout(() => {
                              setOpenMenuMsgId(msg.id);
                              setOpenReactMsgId(msg.id);
                            }, 450);
                            touchStartRef.current = { msgId: msg.id, x: t.clientX, y: t.clientY, timer };
                          }}
                          onTouchMove={(e) => {
                            const s = touchStartRef.current;
                            const t = e.touches[0];
                            if (!s || !t || s.msgId !== msg.id) return;
                            const dx = t.clientX - s.x;
                            const dy = Math.abs(t.clientY - s.y);
                            if (Math.abs(dx) > 10 || dy > 10) {
                              if (s.timer) {
                                clearTimeout(s.timer);
                                s.timer = null;
                              }
                            }
                            if (dx > 12 && dy < 24) {
                              setSwipeState({ msgId: msg.id, dx });
                            }
                          }}
                          onTouchEnd={() => {
                            const s = touchStartRef.current;
                            if (s?.timer) clearTimeout(s.timer);
                            if (swipeState?.msgId === msg.id && swipeState.dx >= 52) {
                              setReplyTo(conversation.id, msg);
                            }
                            setSwipeState(null);
                            touchStartRef.current = null;
                          }}
                          onDoubleClick={() => {
                            if (msg.unsentAt || msg.decryptError) return;
                            toggleReaction(conversation.id, msg.id, "❤️");
                          }}
                          onClick={() => {
                            if (selectedIds.length > 0) return;
                            const now = Date.now();
                            if (lastTapRef.current?.msgId === msg.id && now - lastTapRef.current.at < 280) {
                              if (!msg.unsentAt && !msg.decryptError) {
                                toggleReaction(conversation.id, msg.id, "❤️");
                              }
                              lastTapRef.current = null;
                            } else {
                              lastTapRef.current = { msgId: msg.id, at: now };
                            }
                          }}
                        >
                          {isSwiping && (
                            <span
                              className="pointer-events-none absolute -left-8 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center bg-[#8B7CFF]/20 text-[#8B7CFF]"
                              aria-hidden="true"
                            >
                              <Reply className="w-3.5 h-3.5" />
                            </span>
                          )}
                          {(() => {
                            const isBigEmoji =
                              !msg.unsentAt &&
                              !msg.decryptError &&
                              msg.type === "TEXT" &&
                              !msg.replyToId &&
                              !msg.articleId &&
                              (!msg.media || msg.media.length === 0) &&
                              !msg.decrypted?.mediaUrl &&
                              isStandaloneEmoji(msg.decrypted?.text);
                            const hasCaptionOrText = Boolean(msg.decrypted?.text?.trim() || msg.decrypted?.caption?.trim());
                            const isFramelessKlipy =
                              !msg.unsentAt &&
                              !msg.decryptError &&
                              Boolean(msg.decrypted?.mediaUrl) &&
                              !hasCaptionOrText &&
                              !msg.replyToId;
                            const isFramelessMedia =
                              !msg.unsentAt &&
                              !msg.decryptError &&
                              (msg.type === "IMAGE" || msg.type === "VIDEO" || msg.type === "GIF") &&
                              !hasCaptionOrText &&
                              !msg.replyToId &&
                              !msg.articleId;
                            const isFramelessCard =
                              !msg.unsentAt &&
                              !msg.decryptError &&
                              Boolean(msg.articleId) &&
                              !hasCaptionOrText &&
                              !msg.replyToId;
                            const isFrameless =
                              isBigEmoji || isFramelessKlipy || isFramelessMedia || isFramelessCard;
                            return (
                              <div
                                onClick={() => {
                                  if (selectedIds.length > 0) toggleSelect(msg.id);
                                }}
                                style={
                                  isFrameless
                                    ? { background: "transparent", padding: 0, boxShadow: "none", borderRadius: 0 }
                                    : undefined
                                }
                                className={`${isFrameless
                                    ? `bg-transparent p-0 shadow-none ${isBigEmoji ? "text-[2.6rem] leading-tight p-0.5" : ""
                                    }`
                                    : `chat-message ${groupCornerClass} ${msg.unsentAt ? "unsent" : isMine ? "outgoing" : ""
                                    }`
                                  } transition ${isSelected
                                    ? "ring-2 ring-[#8B7CFF] rounded-2xl"
                                    : searchMatchIdSet.has(msg.id)
                                      ? searchMatches[activeMatchIdx]?.id === msg.id
                                        ? "ring-2 ring-amber-400 rounded-2xl"
                                        : "ring-1 ring-amber-300/70 rounded-2xl"
                                      : ""
                                  }`}
                              >
                                {msg.unsentAt ? (
                                  <span className="text-xs">Message unsent</span>
                                ) : msg.decryptError ? (
                                  <button
                                    type="button"
                                    onClick={() => setShowRecoveryModal(true)}
                                    className="text-[12px] italic opacity-75 flex items-center gap-1.5 text-left cursor-pointer hover:opacity-100"
                                  >
                                    <Lock className="w-3 h-3 shrink-0" />
                                    <span>Encrypted before this device was linked</span>
                                  </button>
                                ) : editingMsg?.id === msg.id ? (
                                  <div className="space-y-2 min-w-[220px] w-[min(340px,68vw)]">
                                    <textarea
                                      rows={2}
                                      autoFocus
                                      value={editingMsg.text}
                                      onFocus={(e) => {
                                        const len = e.currentTarget.value.length;
                                        e.currentTarget.setSelectionRange(len, len);
                                      }}
                                      onChange={(e) => setEditingMsg({ ...editingMsg, text: e.target.value })}
                                      onKeyDown={async (e) => {
                                        if (e.key === "Escape") {
                                          e.preventDefault();
                                          setEditingMsg(null);
                                        } else if (e.key === "Enter" && !e.shiftKey) {
                                          e.preventDefault();
                                          const trimmed = editingMsg.text.trim();
                                          if (!trimmed) return;
                                          await editMessage(conversation.id, msg.id, trimmed);
                                          setEditingMsg(null);
                                        }
                                      }}
                                      style={{
                                        backgroundColor: isMine
                                          ? "rgba(0, 0, 0, 0.22)"
                                          : chatThemeResolved.dark
                                            ? "rgba(255, 255, 255, 0.08)"
                                            : "rgba(255, 255, 255, 0.92)",
                                        borderColor: isMine
                                          ? "rgba(255, 255, 255, 0.28)"
                                          : "var(--chat-line)",
                                        color: isMine ? "var(--chat-on-out)" : "var(--chat-text)",
                                      }}
                                      className="chat-edit-input w-full px-3 py-2 text-[16px] md:text-[14px] leading-snug rounded-xl border resize-none outline-none focus:ring-2 focus:ring-white/40 placeholder:opacity-60"
                                      placeholder="Edit message..."
                                    />
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="hidden sm:inline text-[10px] opacity-75">
                                        Esc to cancel · Enter to save
                                      </span>
                                      <div className="flex items-center gap-1.5 ml-auto text-[11px]">
                                        <button
                                          type="button"
                                          onClick={() => setEditingMsg(null)}
                                          style={{
                                            backgroundColor: isMine
                                              ? "rgba(255, 255, 255, 0.16)"
                                              : "var(--chat-soft)",
                                            color: isMine ? "var(--chat-on-out)" : "var(--chat-text)",
                                          }}
                                          className="px-3 py-1 rounded-full font-semibold hover:opacity-85 transition cursor-pointer"
                                        >
                                          Cancel
                                        </button>
                                        <button
                                          type="button"
                                          disabled={!editingMsg.text.trim()}
                                          onClick={async () => {
                                            const trimmed = editingMsg.text.trim();
                                            if (!trimmed) return;
                                            await editMessage(conversation.id, msg.id, trimmed);
                                            setEditingMsg(null);
                                          }}
                                          style={{
                                            backgroundColor: isMine ? "#FFFFFF" : "var(--chat-accent)",
                                            color: isMine ? "#0F172A" : "var(--chat-on-accent)",
                                          }}
                                          className="px-3 py-1 rounded-full font-bold shadow-xs hover:opacity-90 disabled:opacity-45 transition cursor-pointer"
                                        >
                                          Save
                                        </button>
                                      </div>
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
                                      <div
                                        className={
                                          msg.media.length > 1 &&
                                            msg.media.every(
                                              (m) => m.mimeType.startsWith("image/") || m.mimeType.startsWith("video/")
                                            )
                                            ? "grid grid-cols-2 gap-1.5 max-w-[320px]"
                                            : "space-y-1.5"
                                        }
                                      >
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

                                    {msg.decrypted?.mediaUrl && (
                                      <div className="relative inline-block overflow-hidden rounded-2xl bg-transparent">
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img
                                          src={
                                            prefersReducedMotion && msg.decrypted.mediaStillUrl
                                              ? msg.decrypted.mediaStillUrl
                                              : msg.decrypted.mediaUrl
                                          }
                                          alt={msg.decrypted.mediaTitle || "GIF"}
                                          loading="lazy"
                                          decoding="async"
                                          className={
                                            msg.decrypted.mediaKind === "sticker"
                                              ? "w-[156px] h-[156px] object-contain block"
                                              : "max-w-[260px] max-h-[260px] w-auto h-auto object-cover rounded-2xl block shadow-sm"
                                          }
                                        />
                                        {msg.decrypted.mediaProvider === "KLIPY" && msg.decrypted.mediaKind !== "sticker" && (
                                          <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded-full bg-black/60 text-white/90 text-[9px] font-bold tracking-tight pointer-events-none">
                                            KLIPY
                                          </span>
                                        )}
                                      </div>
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
                            );
                          })()}

                          {/* Compact Messenger-style 3-action hover pill (React · Reply · More) */}
                          {!msg.unsentAt && (
                            <div
                              className={`hidden sm:flex absolute top-1/2 -translate-y-1/2 z-20 items-center gap-0.5 rounded-full px-1 py-0.5 border shadow-lg backdrop-blur-md transition-all duration-150 ${openMenuMsgId === msg.id || openReactMsgId === msg.id
                                  ? "opacity-100 scale-100 pointer-events-auto"
                                  : openMenuMsgId || openReactMsgId
                                    ? "opacity-0 scale-95 pointer-events-none"
                                    : "opacity-0 scale-95 pointer-events-none group-hover:opacity-100 group-hover:scale-100 group-hover:pointer-events-auto focus-within:opacity-100 focus-within:scale-100 focus-within:pointer-events-auto"
                                } ${isMine ? "right-full mr-2" : "left-full ml-2"}`}
                              style={{
                                backgroundColor: "var(--chat-panel)",
                                borderColor: "var(--chat-line)",
                                color: "var(--chat-muted)",
                              }}
                            >
                              <div className="relative">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setOpenMenuMsgId(null);
                                    if (openReactMsgId === msg.id) {
                                      setOpenReactMsgId(null);
                                    } else {
                                      setPopoverPlacement(computePlacement(e.currentTarget, 64));
                                      setPopoverAlign(computeHorizontalAlign(e.currentTarget, 230));
                                      setOpenReactMsgId(msg.id);
                                    }
                                  }}
                                  className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 transition cursor-pointer"
                                  style={{ color: openReactMsgId === msg.id ? "var(--chat-accent)" : "var(--chat-muted)" }}
                                  aria-label="React"
                                >
                                  <SmilePlus className="w-3.5 h-3.5" />
                                </button>

                                {openReactMsgId === msg.id && (
                                  <div
                                    onClick={(e) => e.stopPropagation()}
                                    className={`absolute flex items-center gap-0.5 px-1.5 py-1 rounded-full border shadow-xl z-50 ${popoverPlacement === "bottom" ? "top-full mt-1.5" : "bottom-full mb-1.5"
                                      } ${popoverAlign === "right" ? "right-0" : "left-0"}`}
                                    style={{
                                      backgroundColor: "var(--chat-panel)",
                                      borderColor: "var(--chat-line)",
                                    }}
                                  >
                                    {CHAT_QUICK_REACTIONS.map((emoji) => (
                                      <button
                                        key={emoji}
                                        type="button"
                                        onClick={() => {
                                          toggleReaction(conversation.id, msg.id, emoji);
                                          setOpenReactMsgId(null);
                                        }}
                                        className="w-7 h-7 flex items-center justify-center rounded-full text-sm hover:scale-125 hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
                                      >
                                        {emoji}
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOpenMenuMsgId(null);
                                  setOpenReactMsgId(null);
                                  setReplyTo(conversation.id, msg);
                                }}
                                className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 transition cursor-pointer"
                                style={{ color: "var(--chat-muted)" }}
                                aria-label="Reply"
                              >
                                <Reply className="w-3.5 h-3.5" />
                              </button>

                              <div className="relative">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setOpenReactMsgId(null);
                                    if (openMenuMsgId === msg.id) {
                                      setOpenMenuMsgId(null);
                                    } else {
                                      setPopoverPlacement(computePlacement(e.currentTarget, 220));
                                      setPopoverAlign(computeHorizontalAlign(e.currentTarget, 176));
                                      setOpenMenuMsgId(msg.id);
                                    }
                                  }}
                                  className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 transition cursor-pointer"
                                  style={{ color: openMenuMsgId === msg.id ? "var(--chat-text)" : "var(--chat-muted)" }}
                                  aria-label="More actions"
                                >
                                  <MoreHorizontal className="w-3.5 h-3.5" />
                                </button>

                                {openMenuMsgId === msg.id && (
                                  <div
                                    onClick={(e) => e.stopPropagation()}
                                    className={`absolute w-40 rounded-2xl border shadow-2xl p-1.5 z-50 text-xs space-y-0.5 ${popoverPlacement === "bottom" ? "top-full mt-1.5" : "bottom-full mb-1.5"
                                      } ${popoverAlign === "right" ? "right-0" : "left-0"}`}
                                    style={{
                                      backgroundColor: "var(--chat-panel)",
                                      borderColor: "var(--chat-line)",
                                      color: "var(--chat-text)",
                                    }}
                                  >
                                    {msg.decrypted?.text && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          navigator.clipboard?.writeText(msg.decrypted?.text || "");
                                          toast.success("Copied");
                                          setOpenMenuMsgId(null);
                                        }}
                                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer text-left"
                                      >
                                        <Copy className="w-3.5 h-3.5 opacity-75" />
                                        <span>Copy</span>
                                      </button>
                                    )}
                                    {isMine && msg.type === "TEXT" && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingMsg({ id: msg.id, text: msg.decrypted?.text || "" });
                                          setOpenMenuMsgId(null);
                                        }}
                                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer text-left"
                                      >
                                        <Edit3 className="w-3.5 h-3.5 opacity-75" />
                                        <span>Edit</span>
                                      </button>
                                    )}
                                    {!msg.decryptError && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setForwardingMsg(msg);
                                          setOpenMenuMsgId(null);
                                        }}
                                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer text-left"
                                      >
                                        <Forward className="w-3.5 h-3.5 opacity-75" />
                                        <span>Forward</span>
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        const willPin = !msg.isPinned;
                                        setOpenMenuMsgId(null);
                                        await togglePinMessage(conversation.id, msg.id, willPin);
                                        if (willPin) {
                                          onOpenPinned?.();
                                        }
                                      }}
                                      className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer text-left"
                                    >
                                      <Pin className={`w-3.5 h-3.5 ${msg.isPinned ? "text-[#8B7CFF]" : "opacity-75"}`} />
                                      <span>{msg.isPinned ? "Unpin" : "Pin"}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        toggleSelect(msg.id);
                                        setOpenMenuMsgId(null);
                                      }}
                                      className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer text-left"
                                    >
                                      <Check className="w-3.5 h-3.5 opacity-75" />
                                      <span>Select</span>
                                    </button>
                                    <div className="my-1 border-t" style={{ borderColor: "var(--chat-line)" }} />
                                    <button
                                      type="button"
                                      onClick={() => {
                                        deleteMessage(conversation.id, msg.id, isMine ? "everyone" : "me");
                                        setOpenMenuMsgId(null);
                                      }}
                                      className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-rose-500 hover:bg-rose-500/10 transition cursor-pointer text-left font-medium"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      <span>{isMine ? "Unsend" : "Delete"}</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Rich Link Preview Cards (Google Sheets, Docs, Slides, Forms, Drive, & Web) */}
                        {!msg.unsentAt && (() => {
                          const msgUrls = Array.from(
                            new Set([
                              ...(msg.decrypted?.links || []),
                              ...(msg.decrypted?.text ? extractSafeUrls(msg.decrypted.text) : []),
                              ...(msg.decrypted?.caption ? extractSafeUrls(msg.decrypted.caption) : []),
                            ])
                          )
                            .filter((u) => isSafeHttpUrl(u))
                            .slice(0, 3);
                          if (msgUrls.length === 0) return null;
                          return (
                            <div className={`flex flex-col gap-1 ${isMine ? "items-end" : "items-start"}`}>
                              {msgUrls.map((u) => (
                                <ChatLinkPreviewCard key={u} url={u} isMine={isMine} />
                              ))}
                            </div>
                          );
                        })()}

                        {/* Reactions Strip */}
                        {Object.keys(groupedReactions).length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1 px-1">
                            {Object.entries(groupedReactions).map(([emoji, info]) => (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => toggleReaction(conversation.id, msg.id, emoji)}
                                style={{
                                  backgroundColor: info.mine
                                    ? "rgba(139, 124, 255, 0.25)"
                                    : chatThemeResolved.dark
                                      ? "rgba(21, 25, 31, 0.92)"
                                      : "rgba(255, 255, 255, 0.92)",
                                  borderColor: info.mine
                                    ? "rgba(139, 124, 255, 0.55)"
                                    : "var(--chat-line)",
                                  color: "var(--chat-text)",
                                }}
                                className="chat-reaction-pop inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border shadow-xs cursor-pointer hover:scale-105 transition"
                              >
                                <span>{emoji}</span>
                                <span className="tabular-nums">{info.count}</span>
                              </button>
                            ))}
                          </div>
                        )}

                        {/* Timestamp & Delivery/Seen receipt (always legible over any wallpaper, 12-hour format) */}
                        <div
                          className={`inline-flex items-center gap-1 mt-1 text-[10.5px] font-semibold tabular-nums ${hasWallpaper
                              ? isDarkBackdrop
                                ? "px-2 py-0.5 rounded-full bg-black/45 text-white/95 backdrop-blur-[2px] shadow-2xs"
                                : "px-2 py-0.5 rounded-full bg-white/80 text-slate-800 backdrop-blur-[2px] shadow-2xs"
                              : isDarkBackdrop
                                ? "px-1.5 text-white/90"
                                : "px-1.5 text-slate-700"
                            }`}
                        >
                          {msg.isPinned && <Pin className="w-2.5 h-2.5 text-[#A79BFF]" />}
                          <span>{formatShortTime(msg.createdAt)}</span>
                          {msg.editedAt && <span className="opacity-85">· edited</span>}
                          {isMine && !msg.unsentAt && (
                            <span className="inline-flex items-center" title={isSeen ? "Seen" : isDelivered ? "Delivered" : "Sent"}>
                              {msg.localStatus === "SENDING" ? (
                                <span className="opacity-85">Sending</span>
                              ) : msg.localStatus === "FAILED" ? (
                                <span className="text-rose-400">Failed</span>
                              ) : isSeen ? (
                                <CheckCheck className={`w-3.5 h-3.5 ${isDarkBackdrop ? "text-[#55B9E8]" : "text-sky-600"}`} />
                              ) : isDelivered ? (
                                <CheckCheck className="w-3.5 h-3.5 opacity-90" />
                              ) : (
                                <Check className="w-3.5 h-3.5 opacity-90" />
                              )}
                            </span>
                          )}
                        </div>

                        {/* Messenger-style small seen avatar(s) at bottom-right of the latest seen message */}
                        {(() => {
                          const seenUsers = seenAvatarsByMsgId.get(msg.id);
                          if (!seenUsers || seenUsers.length === 0) return null;
                          const visible = seenUsers.slice(0, 5);
                          const overflow = seenUsers.length - visible.length;
                          return (
                            <div
                              className="w-full flex items-center justify-end gap-0.5 mt-1 pr-0.5"
                              title={`Seen by ${seenUsers.map((u) => u.name).join(", ")}`}
                            >
                              <div className="flex items-center -space-x-1">
                                {visible.map((u) => {
                                  const initials =
                                    u.name
                                      .split(" ")
                                      .filter(Boolean)
                                      .slice(0, 2)
                                      .map((n) => n[0])
                                      .join("")
                                      .toUpperCase() || "U";
                                  return u.image ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                      key={u.userId}
                                      src={u.image}
                                      alt={u.name}
                                      title={`Seen by ${u.name}`}
                                      className="w-4 h-4 rounded-full object-cover ring-1 ring-white/80 dark:ring-[#101318] shadow-xs transition-transform duration-150"
                                    />
                                  ) : (
                                    <span
                                      key={u.userId}
                                      title={`Seen by ${u.name}`}
                                      className="w-4 h-4 rounded-full bg-[#8B7CFF] text-white text-[8px] font-bold flex items-center justify-center ring-1 ring-white/80 dark:ring-[#101318] shadow-xs"
                                    >
                                      {initials}
                                    </span>
                                  );
                                })}
                              </div>
                              {overflow > 0 && (
                                <span className="text-[9.5px] font-semibold opacity-75 ml-0.5">
                                  +{overflow}
                                </span>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    )}
                  </React.Fragment>
                );
              })
            )}

            {/* Messenger-style real-time typing bubble */}
            <TypingBubble
              typingUsers={typingUsers}
              isGroup={conversation.type === "GROUP"}
            />

            <div ref={bottomAnchorRef} className="h-px shrink-0" aria-hidden="true" />
          </div>
        </div>

        {/* Floating Jump-to-Latest / New Messages Button */}
        {showScrollBottom && (
          <button
            type="button"
            onClick={() => {
              scrollToBottom("smooth");
              const unseen = messages
                .filter(
                  (m) =>
                    m.senderId !== meId &&
                    !m.unsentAt &&
                    !m.receipts.some((r) => r.userId === meId && r.seenAt)
                )
                .map((m) => m.id)
                .filter((id) => !id.startsWith("txn_"));
              if (unseen.length > 0) {
                markVisibleSeen(conversation.id, unseen);
              }
            }}
            style={
              newBelowCount > 0
                ? {
                  backgroundColor: "var(--chat-accent, #8B7CFF)",
                  color: "var(--chat-on-accent, #ffffff)",
                }
                : {
                  backgroundColor: "var(--chat-panel, #1C222B)",
                  borderColor: "var(--chat-line, #2A313B)",
                  color: "var(--chat-text, #F3F5F7)",
                }
            }
            aria-label={
              newBelowCount > 0
                ? `${newBelowCount} new message${newBelowCount > 1 ? "s" : ""}, scroll to bottom`
                : "Scroll to latest message"
            }
            className={`floating-win-open absolute bottom-3 left-1/2 -translate-x-1/2 z-30 inline-flex items-center gap-1.5 rounded-full text-[11.5px] font-bold shadow-[0_8px_24px_rgba(15,23,42,0.28)] cursor-pointer transition hover:scale-105 active:scale-95 ${newBelowCount > 0 ? "px-3.5 py-2 border border-white/20" : "w-9 h-9 justify-center border"
              }`}
          >
            {newBelowCount > 0 ? (
              <>
                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-white/25 text-[10px] font-extrabold flex items-center justify-center tabular-nums">
                  {newBelowCount > 99 ? "99+" : newBelowCount}
                </span>
                <span>{newBelowCount === 1 ? "New message" : "New messages"}</span>
                <ArrowDown className="w-3.5 h-3.5" />
              </>
            ) : (
              <ArrowDown className="w-4 h-4" />
            )}
          </button>
        )}
      </div>

      {/* Composer */}
      <ChatComposer
        conversationId={conversation.id}
        onOpenSearch={() => setThreadSearchOpen(true)}
        onOpenMedia={onToggleDetails}
        droppedPayload={droppedPayload}
        keyboardOpen={keyboardOpen}
      />

      {/* Forward Message Picker Modal */}
      {forwardingMsg && (
        <div className="fixed inset-0 z-[95] bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] shadow-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-900 dark:text-[#F3F5F7]">Forward message</h4>
              <button
                type="button"
                onClick={() => setForwardingMsg(null)}
                className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-[#1C222B] cursor-pointer"
                aria-label="Close forward modal"
              >
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="max-h-64 overflow-y-auto space-y-1">
              {conversations
                .filter((c) => c.id !== conversation.id && !c.me.isArchived)
                .map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={async () => {
                      const targetId = c.id;
                      const payload = forwardingMsg.decrypted || {};
                      setForwardingMsg(null);
                      const ok = await sendMessage(targetId, payload, {
                        type: forwardingMsg.type === "REVIEW_REQUEST" ? "TEXT" : forwardingMsg.type,
                        articleId: forwardingMsg.articleId,
                      });
                      if (ok) toast.success(`Forwarded to ${getConversationTitle(c, meId)}`);
                    }}
                    className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-[#1C222B] text-left text-xs cursor-pointer"
                  >
                    <PresenceAvatar
                      name={getConversationTitle(c, meId)}
                      isGroup={c.type === "GROUP"}
                      size="sm"
                    />
                    <span className="font-semibold text-slate-800 dark:text-[#F3F5F7] truncate">
                      {getConversationTitle(c, meId)}
                    </span>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Linked Devices & Encrypted Recovery Key Modal */}
      {showRecoveryModal && (
        <div className="fixed inset-0 z-[95] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-md max-h-[86dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#101318] border border-slate-200 dark:border-[#2A313B] shadow-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-[#2A313B] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#35C98A]" />
                <h4 className="text-sm font-bold text-slate-900 dark:text-[#F3F5F7]">
                  Linked Devices &amp; Recovery
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setShowRecoveryModal(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-[#1C222B] cursor-pointer"
                aria-label="Close linked devices modal"
              >
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              <LinkedDevicesPanel
                focusMode="recovery"
                onRecovered={() => setShowRecoveryModal(false)}
              />
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(confirmState)}
        title={confirmState?.title}
        message={confirmState?.message || ""}
        confirmLabel={confirmState?.confirmLabel || "Confirm"}
        variant={confirmState?.variant || "danger"}
        onConfirm={() => confirmState?.onConfirm()}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
}

export function ChatDetailsDrawer({
  conversation,
  onClose,
  initialTab = "media",
  tabRequestSeq,
  onJumpToMessage,
}: {
  conversation: ChatConversationSummary;
  onClose: () => void;
  initialTab?: "media" | "links" | "files" | "voice" | "pinned" | "members";
  tabRequestSeq?: number;
  onJumpToMessage?: (msgId: string) => void;
}) {
  const { data: session } = useSession();
  const meId = String(session?.user?.id || "");
  const {
    messagesByConv,
    getRoomKey,
    isUserOnline,
    chatUsers,
    refreshChatUsers,
    refreshConversations,
    setActiveConversation,
    getResolvedAppearance,
    systemDark,
  } = useChat();
  const drawerAppearance = getResolvedAppearance(conversation.id);
  const { style: drawerThemeStyle, resolved: drawerThemeResolved } = useMemo(
    () => getChatThemeStyleVars(drawerAppearance, systemDark),
    [drawerAppearance, systemDark]
  );
  const [tab, setTab] = useState<"media" | "links" | "files" | "voice" | "pinned" | "members">(initialTab);
  const [roomKey, setRoomKey] = useState<string | null>(null);

  // Group management state
  const isGroup = conversation.type === "GROUP";
  const isOwner = conversation.me.role === "OWNER";
  const isAdminOrOwner = conversation.me.role === "OWNER" || conversation.me.role === "ADMIN";
  const ownerCount = conversation.members.filter((m) => m.role === "OWNER").length;
  const isLastOwner = isOwner && ownerCount <= 1;

  const [editingGroup, setEditingGroup] = useState(false);
  const [editTitle, setEditTitle] = useState(conversation.title || "");
  const [editDesc, setEditDesc] = useState(conversation.description || "");
  const [showAddMembers, setShowAddMembers] = useState(false);
  const [memberSearch, setMemberSearch] = useState("");
  const [selectedAddIds, setSelectedAddIds] = useState<string[]>([]);
  const [openMemberMenuId, setOpenMemberMenuId] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<
    { type: "remove"; userId: string; name: string } | { type: "transfer"; userId: string; name: string } | { type: "leave" } | null
  >(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  useEffect(() => {
    setEditTitle(conversation.title || "");
    setEditDesc(conversation.description || "");
    setEditingGroup(false);
    setShowAddMembers(false);
    setSelectedAddIds([]);
    setOpenMemberMenuId(null);
    setConfirmAction(null);
  }, [conversation.id, conversation.title, conversation.description]);

  useEffect(() => {
    if (showAddMembers && chatUsers.length === 0) {
      refreshChatUsers();
    }
  }, [showAddMembers, chatUsers.length, refreshChatUsers]);

  const callGroupAction = async (
    payload: Record<string, unknown>,
    successMsg: string,
    key: string,
    after?: () => void
  ) => {
    setBusyKey(key);
    try {
      const res = await fetch(`/api/chat/conversations/${conversation.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data?.error || "Could not update group");
        return false;
      }
      await refreshConversations();
      toast.success(successMsg);
      after?.();
      return true;
    } catch {
      toast.error("Network error. Please try again.");
      return false;
    } finally {
      setBusyKey(null);
    }
  };

  const activeMemberIds = useMemo(
    () => new Set(conversation.members.map((m) => m.userId)),
    [conversation.members]
  );

  const sortedMembers = useMemo(() => {
    const rank: Record<string, number> = { OWNER: 0, ADMIN: 1, MEMBER: 2 };
    return [...conversation.members].sort((a, b) => {
      const diff = (rank[a.role] ?? 9) - (rank[b.role] ?? 9);
      if (diff !== 0) return diff;
      return (a.user.name || "").localeCompare(b.user.name || "");
    });
  }, [conversation.members]);

  const addableUsers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return chatUsers
      .filter((u) => !activeMemberIds.has(u.id))
      .filter((u) => {
        if (!q) return true;
        return (
          u.name.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          (u.role || "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const ao = isUserOnline(a.id) ? 0 : 1;
        const bo = isUserOnline(b.id) ? 0 : 1;
        if (ao !== bo) return ao - bo;
        return a.name.localeCompare(b.name);
      });
  }, [chatUsers, activeMemberIds, memberSearch, isUserOnline]);

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab, tabRequestSeq]);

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
    <div
      className="chat-root h-full flex flex-col border-l"
      data-chat-mode={drawerThemeResolved.dark ? "dark" : "light"}
      style={{
        ...drawerThemeStyle,
        backgroundColor: "var(--chat-panel)",
        borderColor: "var(--chat-line)",
        color: "var(--chat-text)",
      }}
    >
      <div
        className="p-3 border-b flex items-center justify-between shrink-0"
        style={{ borderColor: "var(--chat-line)" }}
      >
        <h3
          className="text-xs font-bold uppercase tracking-wider"
          style={{ color: "var(--chat-muted)" }}
        >
          Shared Content &amp; Details
        </h3>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
          style={{ color: "var(--chat-muted)" }}
          aria-label="Close details panel"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div
        className="grid grid-cols-3 gap-1 p-2 border-b shrink-0"
        style={{ borderColor: "var(--chat-line)" }}
      >
        {[
          { id: "media", label: "Media", icon: ImageIcon, count: mediaMsgs.length },
          { id: "voice", label: "Voice", icon: Mic, count: voiceMsgs.length },
          { id: "files", label: "Files", icon: FileText, count: fileMsgs.length },
          { id: "links", label: "Links", icon: Link2, count: linkMsgs.length },
          { id: "pinned", label: "Pinned", icon: Pin, count: pinnedMsgs.length },
          { id: "members", label: "Members", icon: Users, count: conversation.members.length },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              style={
                active
                  ? {
                    backgroundColor: "var(--chat-soft)",
                    color: "var(--chat-text)",
                    borderColor: "var(--chat-line)",
                  }
                  : {
                    color: "var(--chat-muted)",
                  }
              }
              className={`inline-flex items-center justify-center gap-1 px-1.5 py-1.5 rounded-lg text-[10.5px] font-semibold whitespace-nowrap cursor-pointer border transition ${active ? "" : "border-transparent hover:bg-black/5 dark:hover:bg-white/10"
                }`}
            >
              <Icon className="w-3 h-3 shrink-0" />
              <span className="truncate">{t.label}</span>
              <span className="opacity-70 tabular-nums">{t.count}</span>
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
                  style={{
                    backgroundColor: "var(--chat-soft)",
                    borderColor: "var(--chat-line)",
                    color: "var(--chat-accent)",
                  }}
                  className="block p-2.5 rounded-xl border break-all hover:underline"
                >
                  {url}
                </a>
              ))
            )
          ))}

        {tab === "pinned" &&
          (pinnedMsgs.length === 0 ? (
            <div className="text-center text-slate-400 py-8 space-y-1.5">
              <Pin className="w-5 h-5 mx-auto opacity-50" />
              <p>No pinned messages yet.</p>
            </div>
          ) : (
            pinnedMsgs.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onJumpToMessage?.(m.id)}
                style={{
                  backgroundColor: "var(--chat-soft)",
                  borderColor: "var(--chat-line)",
                }}
                className="w-full text-left p-2.5 rounded-xl border hover:border-[#8B7CFF]/60 transition cursor-pointer group"
              >
                <div className="flex items-center justify-between gap-2 mb-0.5">
                  <p className="font-bold text-[10px] truncate" style={{ color: "var(--chat-muted)" }}>
                    {m.senderName || "Member"} · {formatShortTime(m.createdAt)}
                  </p>
                  <span className="text-[10px] font-semibold text-[#8B7CFF] opacity-0 group-hover:opacity-100 transition shrink-0">
                    Jump →
                  </span>
                </div>
                <p className="line-clamp-3" style={{ color: "var(--chat-text)" }}>
                  {m.decryptError
                    ? "Encrypted message"
                    : m.decrypted?.text || m.decrypted?.caption || m.type.replace(/_/g, " ").toLowerCase()}
                </p>
              </button>
            ))
          ))}

        {tab === "members" && (
          <div className="space-y-3">
            {/* Group Info Header + Rename */}
            {isGroup && (
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] space-y-2">
                {editingGroup ? (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      maxLength={120}
                      placeholder="Group name"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0B0D10] border border-slate-200 dark:border-[#2A313B] text-xs text-slate-900 dark:text-[#F3F5F7] focus:outline-none focus:ring-2 focus:ring-[#8B7CFF]/40"
                    />
                    <textarea
                      value={editDesc}
                      onChange={(e) => setEditDesc(e.target.value)}
                      maxLength={500}
                      rows={2}
                      placeholder="Description (optional)"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0B0D10] border border-slate-200 dark:border-[#2A313B] text-xs text-slate-900 dark:text-[#F3F5F7] focus:outline-none focus:ring-2 focus:ring-[#8B7CFF]/40 resize-none"
                    />
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditTitle(conversation.title || "");
                          setEditDesc(conversation.description || "");
                          setEditingGroup(false);
                        }}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-slate-500 dark:text-[#A3ACB8] hover:bg-slate-200/70 dark:hover:bg-[#1C222B] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={!editTitle.trim() || busyKey === "edit"}
                        onClick={() =>
                          callGroupAction(
                            { action: "UPDATE_GROUP", title: editTitle.trim(), description: editDesc.trim() },
                            "Group details updated",
                            "edit",
                            () => setEditingGroup(false)
                          )
                        }
                        className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#8EAAC4] hover:bg-[#A7BED3] text-[#0B0D10] disabled:opacity-50 cursor-pointer"
                      >
                        {busyKey === "edit" ? "Saving..." : "Save"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-[#F3F5F7] truncate">
                        {conversation.title || "Group Chat"}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-[#A3ACB8] mt-0.5 line-clamp-2">
                        {conversation.description || `${conversation.members.length} members`}
                      </p>
                    </div>
                    {isAdminOrOwner && (
                      <button
                        type="button"
                        onClick={() => setEditingGroup(true)}
                        className="p-1.5 rounded-lg text-slate-500 dark:text-[#A3ACB8] hover:bg-slate-200/70 dark:hover:bg-[#1C222B] hover:text-slate-900 dark:hover:text-[#F3F5F7] cursor-pointer shrink-0"
                        title="Edit group name & description"
                        aria-label="Edit group"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}

                {isAdminOrOwner && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddMembers((v) => !v);
                      setSelectedAddIds([]);
                      setMemberSearch("");
                    }}
                    className={`w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${showAddMembers
                        ? "bg-[#1C222B] text-[#F3F5F7] border-[#2A313B]"
                        : "bg-white dark:bg-[#0B0D10] text-slate-700 dark:text-[#F3F5F7] border-slate-200 dark:border-[#2A313B] hover:border-[#8EAAC4]"
                      }`}
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>{showAddMembers ? "Close member picker" : "Add members"}</span>
                  </button>
                )}
              </div>
            )}

            {/* Add Members Picker */}
            {isGroup && isAdminOrOwner && showAddMembers && (
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] space-y-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder="Search teammates to add..."
                    className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0B0D10] border border-slate-200 dark:border-[#2A313B] text-xs text-slate-900 dark:text-[#F3F5F7] focus:outline-none focus:ring-2 focus:ring-[#8B7CFF]/40"
                  />
                </div>
                <div className="max-h-48 overflow-y-auto space-y-1 pr-0.5">
                  {addableUsers.length === 0 ? (
                    <p className="text-center text-[11px] text-slate-400 py-4">
                      {memberSearch.trim() ? "No matching teammates found." : "Everyone is already in this group."}
                    </p>
                  ) : (
                    addableUsers.map((u) => {
                      const checked = selectedAddIds.includes(u.id);
                      const online = isUserOnline(u.id);
                      return (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() =>
                            setSelectedAddIds((prev) =>
                              prev.includes(u.id) ? prev.filter((id) => id !== u.id) : [...prev, u.id]
                            )
                          }
                          className={`w-full flex items-center justify-between gap-2 p-1.5 rounded-lg text-left transition cursor-pointer ${checked
                              ? "bg-[#8B7CFF]/15 border border-[#8B7CFF]/40"
                              : "hover:bg-slate-200/60 dark:hover:bg-[#1C222B] border border-transparent"
                            }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <PresenceAvatar name={u.name} online={online} image={u.image} size="sm" />
                            <div className="min-w-0">
                              <p className="text-[11.5px] font-semibold text-slate-800 dark:text-[#F3F5F7] truncate">
                                {u.name}
                              </p>
                              <p className="text-[10px] text-slate-400 truncate">
                                {online ? "Active now" : u.email}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 ${checked
                                ? "bg-[#8B7CFF] border-[#8B7CFF] text-white"
                                : "border-slate-300 dark:border-[#2A313B]"
                              }`}
                          >
                            {checked && <Check className="w-3 h-3" />}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
                <button
                  type="button"
                  disabled={selectedAddIds.length === 0 || busyKey === "invite"}
                  onClick={() =>
                    callGroupAction(
                      { action: "INVITE", userIds: selectedAddIds },
                      `Added ${selectedAddIds.length} member${selectedAddIds.length === 1 ? "" : "s"}`,
                      "invite",
                      () => {
                        setSelectedAddIds([]);
                        setMemberSearch("");
                        setShowAddMembers(false);
                      }
                    )
                  }
                  className="w-full py-1.5 rounded-lg bg-[#8EAAC4] hover:bg-[#A7BED3] text-[#0B0D10] text-[11px] font-bold disabled:opacity-40 cursor-pointer"
                >
                  {busyKey === "invite"
                    ? "Adding..."
                    : `Add selected${selectedAddIds.length > 0 ? ` (${selectedAddIds.length})` : ""}`}
                </button>
              </div>
            )}

            {/* Inline Confirmation Banner */}
            {confirmAction && (
              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
                <p className="text-[11px] font-medium text-slate-800 dark:text-[#F3F5F7]">
                  {confirmAction.type === "remove"
                    ? `Remove ${confirmAction.name} from this group?`
                    : confirmAction.type === "transfer"
                      ? `Transfer ownership to ${confirmAction.name}? You will become an admin.`
                      : "Leave this group? You won't receive new messages unless re-added."}
                </p>
                <div className="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setConfirmAction(null)}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-slate-600 dark:text-[#A3ACB8] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={busyKey === "confirm"}
                    onClick={() => {
                      if (confirmAction.type === "remove") {
                        callGroupAction(
                          { action: "REMOVE_MEMBER", userId: confirmAction.userId },
                          `Removed ${confirmAction.name}`,
                          "confirm",
                          () => setConfirmAction(null)
                        );
                      } else if (confirmAction.type === "transfer") {
                        callGroupAction(
                          { action: "TRANSFER_OWNERSHIP", userId: confirmAction.userId },
                          `Transferred ownership to ${confirmAction.name}`,
                          "confirm",
                          () => setConfirmAction(null)
                        );
                      } else {
                        callGroupAction(
                          { action: "LEAVE" },
                          "Left the group",
                          "confirm",
                          () => {
                            setConfirmAction(null);
                            setActiveConversation(null);
                            onClose();
                          }
                        );
                      }
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer disabled:opacity-50 ${confirmAction.type === "transfer"
                        ? "bg-[#8EAAC4] text-[#0B0D10]"
                        : "bg-rose-500/90 hover:bg-rose-500 text-white"
                      }`}
                  >
                    {busyKey === "confirm"
                      ? "Working..."
                      : confirmAction.type === "remove"
                        ? "Remove"
                        : confirmAction.type === "transfer"
                          ? "Transfer"
                          : "Leave"}
                  </button>
                </div>
              </div>
            )}

            {/* Members List */}
            <div className="space-y-1.5">
              {sortedMembers.map((m) => {
                const isMe = m.userId === meId;
                const canRemove =
                  isGroup &&
                  !isMe &&
                  ((isOwner && (m.role !== "OWNER" || ownerCount > 1)) ||
                    (isAdminOrOwner && !isOwner && m.role === "MEMBER"));
                const canManageRoles = isGroup && isOwner && !isMe;
                const showMenu = canRemove || canManageRoles;
                const menuOpen = openMemberMenuId === m.userId;

                return (
                  <div
                    key={m.id}
                    className="relative flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 dark:bg-[#15191F] border border-slate-200/70 dark:border-[#2A313B]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <PresenceAvatar
                        name={m.user.name}
                        online={isUserOnline(m.userId)}
                        image={m.user.image}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-800 dark:text-[#F3F5F7] truncate">
                          {m.user.name} {isMe ? "(You)" : ""}
                        </p>
                        <p className="text-[10px] text-slate-400 truncate">
                          {isUserOnline(m.userId) ? (
                            <span className="text-[#35C98A] font-medium">Active now</span>
                          ) : (
                            m.user.email
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wide ${m.role === "OWNER"
                            ? "bg-[#8B7CFF]/15 text-[#8B7CFF]"
                            : m.role === "ADMIN"
                              ? "bg-[#8EAAC4]/20 text-[#6D8196] dark:text-[#8EAAC4]"
                              : "bg-slate-200 dark:bg-[#1C222B] text-slate-600 dark:text-[#A3ACB8]"
                          }`}
                      >
                        {m.role}
                      </span>

                      {showMenu && (
                        <button
                          type="button"
                          onClick={() => setOpenMemberMenuId(menuOpen ? null : m.userId)}
                          className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-[#F3F5F7] hover:bg-slate-200/70 dark:hover:bg-[#1C222B] cursor-pointer"
                          aria-label={`Manage ${m.user.name}`}
                        >
                          <MoreVertical className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {showMenu && menuOpen && (
                      <div className="absolute right-2 top-11 z-30 w-48 rounded-xl bg-white dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] shadow-2xl p-1 text-[11px]">
                        {canManageRoles && m.role === "MEMBER" && (
                          <button
                            type="button"
                            disabled={busyKey === `role-${m.userId}`}
                            onClick={() => {
                              setOpenMemberMenuId(null);
                              callGroupAction(
                                { action: "SET_ROLE", userId: m.userId, role: "ADMIN" },
                                `${m.user.name} is now an admin`,
                                `role-${m.userId}`
                              );
                            }}
                            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#1C222B] text-slate-700 dark:text-[#F3F5F7] cursor-pointer"
                          >
                            <Shield className="w-3.5 h-3.5 text-[#8EAAC4]" />
                            <span>Make admin</span>
                          </button>
                        )}
                        {canManageRoles && m.role === "ADMIN" && (
                          <button
                            type="button"
                            disabled={busyKey === `role-${m.userId}`}
                            onClick={() => {
                              setOpenMemberMenuId(null);
                              callGroupAction(
                                { action: "SET_ROLE", userId: m.userId, role: "MEMBER" },
                                `${m.user.name} is now a member`,
                                `role-${m.userId}`
                              );
                            }}
                            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#1C222B] text-slate-700 dark:text-[#F3F5F7] cursor-pointer"
                          >
                            <Shield className="w-3.5 h-3.5 text-slate-400" />
                            <span>Remove admin role</span>
                          </button>
                        )}
                        {canManageRoles && m.role !== "OWNER" && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMemberMenuId(null);
                              setConfirmAction({ type: "transfer", userId: m.userId, name: m.user.name });
                            }}
                            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#1C222B] text-slate-700 dark:text-[#F3F5F7] cursor-pointer"
                          >
                            <Crown className="w-3.5 h-3.5 text-[#F4B740]" />
                            <span>Transfer ownership</span>
                          </button>
                        )}
                        {canRemove && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMemberMenuId(null);
                              setConfirmAction({ type: "remove", userId: m.userId, name: m.user.name });
                            }}
                            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-rose-500/10 text-rose-600 dark:text-[#F06A78] cursor-pointer"
                          >
                            <UserMinus className="w-3.5 h-3.5" />
                            <span>Remove from group</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Leave Group Footer */}
            {isGroup && (
              <div className="pt-2 border-t border-slate-200 dark:border-[#2A313B] space-y-1.5">
                {isLastOwner && (
                  <p className="text-[10.5px] text-amber-600 dark:text-[#F4B740] text-center">
                    Transfer ownership before leaving as the last owner.
                  </p>
                )}
                <button
                  type="button"
                  disabled={isLastOwner}
                  onClick={() => setConfirmAction({ type: "leave" })}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-rose-500/30 bg-rose-500/5 hover:bg-rose-500/15 text-rose-600 dark:text-[#F06A78] text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Leave group</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function ChatPanel() {
  const pathname = usePathname();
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
    typingByConv,
    chatUsers,
    loadingChatUsers,
    refreshChatUsers,
    isUserOnline,
  } = useChat();

  const [filter, setFilter] = useState<"ALL" | "UNREAD" | "GROUPS" | "PEOPLE" | "ARCHIVED">("ALL");
  const [search, setSearch] = useState("");
  const [showNewModal, setShowNewModal] = useState<"direct" | "group" | null>(null);
  const [userOptions, setUserOptions] = useState<ChatUserOption[]>([]);
  const [userSearch, setUserSearch] = useState("");
  const [groupTitle, setGroupTitle] = useState("");
  const [groupDesc, setGroupDesc] = useState("");
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [showDetails, setShowDetails] = useState(false);
  const [detailsTab, setDetailsTab] = useState<"media" | "links" | "files" | "voice" | "pinned" | "members">("media");
  const [detailsTabSeq, setDetailsTabSeq] = useState(0);
  const [jumpRequest, setJumpRequest] = useState<{ id: string; seq: number } | null>(null);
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
      .catch(() => { });
  }, [showNewModal, userSearch, meId]);

  // Refresh teammate list whenever the compact panel opens
  useEffect(() => {
    if (isOpen && !isMinimized) {
      refreshChatUsers();
    }
  }, [isOpen, isMinimized, refreshChatUsers]);

  const sortedUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return chatUsers
      .filter((u) => {
        if (!q) return true;
        return (
          u.name.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          (u.role || "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const ao = isUserOnline(a.id) ? 1 : 0;
        const bo = isUserOnline(b.id) ? 1 : 0;
        if (ao !== bo) return bo - ao;
        return a.name.localeCompare(b.name);
      });
  }, [chatUsers, search, isUserOnline]);

  const onlineTeammatesCount = useMemo(
    () => chatUsers.filter((u) => isUserOnline(u.id)).length,
    [chatUsers, isUserOnline]
  );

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

  if (!session?.user?.id || pathname === "/messages") return null;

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
            {cryptoError || (connectionState === "offline" ? "Offline - messages will retry" : "Reconnecting...")}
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
                    className={`w-full flex items-center justify-between gap-2 p-2.5 rounded-xl text-left text-xs transition cursor-pointer ${isSelected
                        ? "bg-[#8B7CFF]/15 border border-[#8B7CFF]/40"
                        : "hover:bg-slate-50 dark:hover:bg-[#1C222B] border border-transparent"
                      }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PresenceAvatar
                        name={u.name}
                        online={isUserOnline(u.id)}
                        image={u.image}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-[#F3F5F7] truncate">{u.name}</p>
                        <p className="text-[10px] text-slate-400 truncate">
                          {isUserOnline(u.id) ? (
                            <span className="text-[#35C98A] font-medium">Online</span>
                          ) : (
                            "Offline"
                          )}{" "}
                          · {u.email}
                        </p>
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
          <ChatDetailsDrawer
            conversation={activeConv}
            initialTab={detailsTab}
            tabRequestSeq={detailsTabSeq}
            onClose={() => setShowDetails(false)}
            onJumpToMessage={(msgId) => {
              setShowDetails(false);
              setJumpRequest({ id: msgId, seq: Date.now() });
            }}
          />
        ) : (
          <ChatThreadView
            conversation={activeConv}
            onBack={() => setActiveConversation(null)}
            onToggleDetails={() => {
              setDetailsTab("media");
              setDetailsTabSeq((n) => n + 1);
              setShowDetails(true);
            }}
            onOpenMembers={() => {
              setDetailsTab("members");
              setDetailsTabSeq((n) => n + 1);
              setShowDetails(true);
            }}
            onOpenPinned={() => {
              setDetailsTab("pinned");
              setDetailsTabSeq((n) => n + 1);
              setShowDetails(true);
            }}
            jumpRequest={jumpRequest}
            isWallpaperVisible={isOpen && !isMinimized && !showAppearance}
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
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search conversations..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-full text-xs bg-slate-100 dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] focus:outline-none focus:ring-2 focus:ring-[#8B7CFF]/40"
                />
              </div>
              <button
                type="button"
                onClick={() => setShowNewModal("direct")}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#6D8196] dark:bg-[#8EAAC4] text-white dark:text-[#0B0D10] text-[11px] font-bold cursor-pointer shrink-0 hover:opacity-90 transition"
                title="New chat"
              >
                <Plus className="w-3 h-3" />
                <span>New</span>
              </button>
              <button
                type="button"
                onClick={() => setShowNewModal("group")}
                className="w-7 h-7 flex items-center justify-center rounded-full bg-slate-100 dark:bg-[#1C222B] text-slate-700 dark:text-[#F3F5F7] hover:bg-slate-200 dark:hover:bg-[#2A313B] cursor-pointer shrink-0 transition"
                title="New group"
                aria-label="New group"
              >
                <Users className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {(["ALL", "PEOPLE", "UNREAD", "GROUPS", "ARCHIVED"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap transition cursor-pointer inline-flex items-center gap-1 shrink-0 ${filter === f
                      ? "bg-[#6D8196] dark:bg-[#1C222B] text-white dark:text-[#F3F5F7]"
                      : "text-slate-500 dark:text-[#A3ACB8] hover:bg-slate-100 dark:hover:bg-[#1C222B]/60"
                    }`}
                >
                  <span>
                    {f === "ALL"
                      ? "All"
                      : f === "PEOPLE"
                        ? "People"
                        : f === "UNREAD"
                          ? "Unread"
                          : f === "GROUPS"
                            ? "Groups"
                            : "Archived"}
                  </span>
                  {f === "PEOPLE" && onlineTeammatesCount > 0 && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#35C98A]" />
                  )}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto">
            {filter === "PEOPLE" ? (
              <div className="divide-y divide-slate-100 dark:divide-[#2A313B]">
                <div className="px-3.5 py-2 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-[#77818E]">
                  <span>Teammates ({sortedUsers.length})</span>
                  <span className="text-[#35C98A] normal-case font-semibold">
                    {onlineTeammatesCount} online
                  </span>
                </div>
                {loadingChatUsers && sortedUsers.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-400">Loading teammates...</div>
                ) : sortedUsers.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-400">No teammates match your search.</div>
                ) : (
                  sortedUsers.map((u) => {
                    const online = isUserOnline(u.id);
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => createDirectChat(u.id)}
                        className="w-full px-3.5 py-2.5 flex items-center gap-3 text-left hover:bg-slate-50 dark:hover:bg-[#1C222B]/60 transition cursor-pointer"
                      >
                        <PresenceAvatar name={u.name} online={online} image={u.image} size="md" />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-[#F3F5F7] truncate">
                            {u.name}
                          </p>
                          <p className="text-[10px] text-slate-500 dark:text-[#77818E] truncate">
                            <span className={online ? "text-[#35C98A] font-medium" : ""}>
                              {online ? "Active now" : "Offline"}
                            </span>
                            {u.role ? ` · ${u.role.replace(/_/g, " ")}` : ""}
                          </p>
                        </div>
                        <span className="text-[10px] font-semibold px-2 py-1 rounded-full bg-slate-100 dark:bg-[#1C222B] text-slate-600 dark:text-[#A3ACB8] shrink-0">
                          Message
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            ) : (
              <>
                {/* Conversation List */}
                <div className="divide-y divide-slate-100 dark:divide-[#2A313B]">
                  {loadingConversations && conversations.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-400">Loading conversations...</div>
                  ) : filteredConversations.length === 0 && filter !== "ALL" ? (
                    <div className="p-10 text-center space-y-2">
                      <MessageSquare className="w-7 h-7 text-slate-300 dark:text-[#2A313B] mx-auto" />
                      <p className="text-xs font-semibold text-slate-600 dark:text-[#A3ACB8]">No conversations found</p>
                    </div>
                  ) : (
                    filteredConversations.map((c) => {
                      const title = getConversationTitle(c, meId);
                      const peer = c.type === "DIRECT" ? c.members.find((m) => m.userId !== meId) : null;
                      const peerIsOnline = peer ? isUserOnline(peer.userId) : false;
                      const rowTyping = typingByConv[c.id] || [];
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
                          <PresenceAvatar
                            name={title}
                            isGroup={c.type === "GROUP"}
                            online={peerIsOnline}
                            image={peer?.user?.image}
                            size="md"
                          />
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
                              {rowTyping.length > 0 ? (
                                <p className="text-[11px] text-[#8B7CFF] font-semibold truncate inline-flex items-center gap-1.5">
                                  <TypingDots size="xs" />
                                  <span className="truncate">
                                    {c.type === "GROUP" ? `${rowTyping[0].userName} typing` : "Typing..."}
                                  </span>
                                </p>
                              ) : (
                                <p className={`text-[11px] truncate ${draftText ? "text-[#8B7CFF] italic" : "text-slate-500 dark:text-[#77818E]"}`}>
                                  {preview}
                                </p>
                              )}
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

                {/* Inline Teammates List under All view to start a conversation immediately */}
                {filter === "ALL" && sortedUsers.length > 0 && (
                  <div className="border-t border-slate-100 dark:border-[#2A313B] mt-1">
                    <div className="px-3.5 py-2 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-[#77818E]">
                      <span>Start a conversation</span>
                      <span className="text-[#35C98A] normal-case font-semibold">
                        {onlineTeammatesCount} online
                      </span>
                    </div>
                    <div className="divide-y divide-slate-100/70 dark:divide-[#2A313B]/60">
                      {sortedUsers.map((u) => {
                        const online = isUserOnline(u.id);
                        return (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => createDirectChat(u.id)}
                            className="w-full px-3.5 py-2.5 flex items-center gap-3 text-left hover:bg-slate-50 dark:hover:bg-[#1C222B]/60 transition cursor-pointer"
                          >
                            <PresenceAvatar name={u.name} online={online} image={u.image} size="sm" />
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-semibold text-slate-900 dark:text-[#F3F5F7] truncate">
                                {u.name}
                              </p>
                              <p className="text-[10px] text-slate-500 dark:text-[#77818E] truncate">
                                <span className={online ? "text-[#35C98A] font-medium" : ""}>
                                  {online ? "Active now" : "Offline"}
                                </span>
                                {u.role ? ` · ${u.role.replace(/_/g, " ")}` : ""}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
