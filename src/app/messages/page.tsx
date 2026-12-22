"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  ArrowLeft,
  MessageSquare,
  Plus,
  Search,
  Users,
  Pin,
  Settings,
  VolumeX,
  Lock,
  Check,
} from "lucide-react";
import { useChat } from "@/context/ChatContext";
import { ChatThreadView, ChatDetailsDrawer } from "@/components/chat/ChatPanel";
import ChatAppearancePanel from "@/components/chat/ChatAppearancePanel";
import { PresenceAvatar, TypingDots } from "@/components/chat/TypingIndicator";
import { useVisualViewport } from "@/hooks/chat/useVisualViewport";
import type { ChatConversationSummary } from "@/lib/chat/types";

interface ChatUserOption {
  id: string;
  name: string;
  email: string;
  role: string | null;
}

function getTitle(conv: ChatConversationSummary, meId: string): string {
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

function formatTime(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
  }
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export default function MessagesPage() {
  const { data: session } = useSession();
  const meId = String(session?.user?.id || "");
  const {
    conversations,
    activeConversationId,
    setActiveConversation,
    loadingConversations,
    totalUnread,
    createDirectChat,
    createGroupChat,
    drafts,
    typingByConv,
    chatUsers,
    loadingChatUsers,
    refreshChatUsers,
    isUserOnline,
  } = useChat();

  const [filter, setFilter] = useState<"ALL" | "PEOPLE" | "UNREAD" | "GROUPS" | "ARCHIVED">("ALL");
  const [search, setSearch] = useState("");
  const [showDetails, setShowDetails] = useState(true);
  const [mobileDetailsOpen, setMobileDetailsOpen] = useState(false);
  const [detailsTab, setDetailsTab] = useState<"media" | "links" | "files" | "voice" | "pinned" | "members">("media");
  const [detailsTabSeq, setDetailsTabSeq] = useState(0);
  const [jumpRequest, setJumpRequest] = useState<{ id: string; seq: number } | null>(null);
  const [showAppearance, setShowAppearance] = useState(false);
  const [showNew, setShowNew] = useState<"direct" | "group" | null>(null);
  const [users, setUsers] = useState<ChatUserOption[]>([]);
  const [userSearch, setUserSearch] = useState("");
  const [groupTitle, setGroupTitle] = useState("");
  const [groupDesc, setGroupDesc] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showAllEmptyUsers, setShowAllEmptyUsers] = useState(false);
  const didAutoSelectRef = useRef(false);

  // Auto-open the most recent non-archived conversation on desktop when /messages loads
  useEffect(() => {
    if (didAutoSelectRef.current) return;
    if (loadingConversations || conversations.length === 0) return;
    if (activeConversationId) {
      didAutoSelectRef.current = true;
      return;
    }
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      didAutoSelectRef.current = true;
      return;
    }
    const recent =
      conversations.find((c) => !c.me.isArchived) || conversations[0];
    if (recent) {
      setActiveConversation(recent.id);
      didAutoSelectRef.current = true;
    }
  }, [conversations, loadingConversations, activeConversationId, setActiveConversation]);

  useEffect(() => {
    if (!showNew) return;
    fetch(`/api/chat/users?q=${encodeURIComponent(userSearch.trim())}`)
      .then((res) => (res.ok ? res.json() : { users: [] }))
      .then((data) => {
        const list: ChatUserOption[] = Array.isArray(data?.users) ? data.users : [];
        setUsers(list.filter((u) => u.id !== meId));
      })
      .catch(() => {});
  }, [showNew, userSearch, meId]);

  useEffect(() => {
    refreshChatUsers();
  }, [refreshChatUsers]);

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

  const onlineUsers = useMemo(
    () => sortedUsers.filter((u) => isUserOnline(u.id)),
    [sortedUsers, isUserOnline]
  );

  const onlineCount = useMemo(
    () => chatUsers.filter((u) => isUserOnline(u.id)).length,
    [chatUsers, isUserOnline]
  );

  const filtered = useMemo(() => {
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
      return getTitle(c, meId).toLowerCase().includes(q);
    });
  }, [conversations, filter, search, meId]);

  const activeConv = conversations.find((c) => c.id === activeConversationId) || null;
  const vv = useVisualViewport(true);
  const [isMobileScreen, setIsMobileScreen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 767px)");
    const update = () => setIsMobileScreen(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const mobileFullScreenActive = isMobileScreen && Boolean(activeConv);

  return (
    <div
      className={`flex flex-col bg-[#FAF9F5] dark:bg-[#0B0D10] overflow-hidden ${
        mobileFullScreenActive
          ? "fixed inset-x-0 z-40"
          : "h-[calc(var(--chat-vv-height,100dvh)-4rem)] lg:h-[100dvh]"
      }`}
      style={
        mobileFullScreenActive
          ? {
              top: `${vv.offsetTop}px`,
              height: `${vv.height}px`,
            }
          : undefined
      }
    >
      {/* Top Bar (hidden on mobile when a conversation is open to prevent stacked headers) */}
      <div
        className={`${
          activeConv ? "hidden md:flex" : "flex"
        } px-4 py-2.5 border-b border-slate-200 dark:border-[#2A313B] bg-white dark:bg-[#101318] items-center justify-between shrink-0`}
      >
        <div className="flex items-center gap-3">
          <Link
            href="/articles"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A313B] text-xs font-semibold text-slate-600 dark:text-[#A3ACB8] hover:bg-slate-100 dark:hover:bg-[#1C222B]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Return to articles</span>
          </Link>
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#6D8196] dark:text-[#8EAAC4]" />
            <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-[#F3F5F7]">
              Messages
            </h1>
            {totalUnread > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[#8B7CFF] text-white text-[10px] font-bold">
                {totalUnread}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-[#77818E]">
            <Lock className="w-3 h-3 text-[#35C98A]" />
            Private chat
          </span>
          <button
            type="button"
            onClick={() => setShowAppearance((v) => !v)}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-[#1C222B] text-slate-500 dark:text-[#A3ACB8] cursor-pointer transition"
            title="Chat appearance"
            aria-label="Chat appearance"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Adaptive 3-Pane Layout */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Conversation List (~320px) */}
        <section
          className={`${
            activeConv ? "hidden md:flex" : "flex"
          } w-full md:w-[320px] flex-col border-r border-slate-200 dark:border-[#2A313B] bg-white dark:bg-[#101318] shrink-0`}
        >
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
                onClick={() => setShowNew("direct")}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#6D8196] dark:bg-[#8EAAC4] text-white dark:text-[#0B0D10] text-[11px] font-bold cursor-pointer shrink-0 hover:opacity-90 transition"
                title="New direct chat"
              >
                <Plus className="w-3 h-3" />
                <span>New</span>
              </button>
              <button
                type="button"
                onClick={() => setShowNew("group")}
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
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap transition cursor-pointer inline-flex items-center gap-1 shrink-0 ${
                    filter === f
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
                  {f === "PEOPLE" && onlineCount > 0 && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#35C98A]" />
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Messenger-style Active Now horizontal strip */}
          {onlineUsers.length > 0 && filter !== "ARCHIVED" && (
            <div className="px-3 py-2.5 border-b border-slate-100 dark:border-[#2A313B] shrink-0">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-[#77818E]">
                  Active now ({onlineUsers.length})
                </span>
              </div>
              <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-0.5">
                {onlineUsers.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => createDirectChat(u.id)}
                    className="flex flex-col items-center gap-1 w-12 shrink-0 cursor-pointer group"
                    title={`Chat with ${u.name}`}
                  >
                    <PresenceAvatar name={u.name} online={true} image={u.image} size="md" />
                    <span className="text-[10px] text-slate-600 dark:text-[#A3ACB8] group-hover:text-slate-900 dark:group-hover:text-[#F3F5F7] truncate w-full text-center">
                      {u.name.split(" ")[0]}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex-1 overflow-y-auto">
            {filter === "PEOPLE" ? (
              <div className="divide-y divide-slate-100 dark:divide-[#2A313B]">
                <div className="px-3.5 py-2 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-[#77818E]">
                  <span>Teammates ({sortedUsers.length})</span>
                  <span className="text-[#35C98A] normal-case font-semibold">
                    {onlineCount} online
                  </span>
                </div>
                {loadingChatUsers && sortedUsers.length === 0 ? (
                  <p className="p-8 text-center text-xs text-slate-400">Loading teammates...</p>
                ) : sortedUsers.length === 0 ? (
                  <p className="p-8 text-center text-xs text-slate-400">No teammates found.</p>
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
                          Chat
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            ) : (
              <>
                <div className="divide-y divide-slate-100 dark:divide-[#2A313B]">
                  {loadingConversations && conversations.length === 0 ? (
                    <p className="p-6 text-center text-xs text-slate-400">Loading inbox...</p>
                  ) : filtered.length === 0 && filter !== "ALL" ? (
                    <div className="p-10 text-center space-y-2">
                      <MessageSquare className="w-7 h-7 text-slate-300 dark:text-[#2A313B] mx-auto" />
                      <p className="text-xs font-semibold text-slate-600 dark:text-[#A3ACB8]">No conversations</p>
                    </div>
                  ) : (
                    filtered.map((c) => {
                      const title = getTitle(c, meId);
                      const peer = c.type === "DIRECT" ? c.members.find((m) => m.userId !== meId) : null;
                      const peerOnline = peer ? isUserOnline(peer.userId) : false;
                      const rowTyping = typingByConv[c.id] || [];
                      const selected = c.id === activeConversationId;
                      const draft = drafts[c.id];
                      const preview = draft
                        ? `Draft: ${draft}`
                        : c.latestMessage?.unsentAt
                        ? "Message unsent"
                        : c.latestMessage?.decrypted?.text ||
                          c.latestMessage?.decrypted?.caption ||
                          (c.latestMessage ? "Encrypted message" : "No messages yet");
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setActiveConversation(c.id)}
                          className={`w-full px-3.5 py-3 flex items-center gap-3 text-left transition cursor-pointer ${
                            selected
                              ? "bg-[#6D8196]/10 dark:bg-[#1C222B]"
                              : "hover:bg-slate-50 dark:hover:bg-[#1C222B]/50"
                          }`}
                        >
                          <PresenceAvatar
                            name={title}
                            isGroup={c.type === "GROUP"}
                            online={peerOnline}
                            image={peer?.user?.image}
                            size="md"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-slate-900 dark:text-[#F3F5F7] truncate flex items-center gap-1">
                                {c.me.isPinned && <Pin className="w-3 h-3 text-[#8B7CFF]" />}
                                <span className="truncate">{title}</span>
                                {c.me.isMuted && <VolumeX className="w-3 h-3 text-slate-400" />}
                              </span>
                              <span className="text-[10px] text-slate-400 shrink-0">{formatTime(c.lastMessageAt)}</span>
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
                                <p className={`text-[11px] truncate ${draft ? "text-[#8B7CFF] italic" : "text-slate-500 dark:text-[#77818E]"}`}>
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

                {/* Inline Teammates List below conversations */}
                {filter === "ALL" && sortedUsers.length > 0 && (
                  <div className="border-t border-slate-100 dark:border-[#2A313B] mt-1">
                    <div className="px-3.5 py-2 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-[#77818E]">
                      <span>Start a conversation</span>
                      <span className="text-[#35C98A] normal-case font-semibold">
                        {onlineCount} online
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
        </section>

        {/* Center Fluid Thread */}
        <section className={`${activeConv ? "flex" : "hidden md:flex"} flex-1 flex-col min-w-0 min-h-0 h-full overflow-hidden`}>
          {activeConv ? (
            <ChatThreadView
              conversation={activeConv}
              showBack={true}
              isWallpaperVisible={!showAppearance}
              jumpRequest={jumpRequest}
              keyboardOpen={vv.keyboardOpen}
              onBack={() => setActiveConversation(null)}
              onToggleDetails={() => {
                setShowAppearance(false);
                setDetailsTab("media");
                setDetailsTabSeq((n) => n + 1);
                if (typeof window !== "undefined" && window.innerWidth < 1024) {
                  setMobileDetailsOpen(true);
                } else {
                  setShowDetails((v) => !v);
                }
              }}
              onOpenPinned={() => {
                setShowAppearance(false);
                setDetailsTab("pinned");
                setDetailsTabSeq((n) => n + 1);
                if (typeof window !== "undefined" && window.innerWidth < 1024) {
                  setMobileDetailsOpen(true);
                } else {
                  setShowDetails(true);
                }
              }}
              onOpenMembers={() => {
                setShowAppearance(false);
                setDetailsTab("members");
                setDetailsTabSeq((n) => n + 1);
                if (typeof window !== "undefined" && window.innerWidth < 1024) {
                  setMobileDetailsOpen(true);
                } else {
                  setShowDetails(true);
                }
              }}
              onOpenAppearance={() => {
                setShowAppearance(true);
              }}
            />
          ) : (
            <div className="flex-1 overflow-y-auto px-6 py-8 sm:px-10">
              <div className="w-full max-w-2xl mx-auto my-auto space-y-6">
                <div className="text-center space-y-2">
                  <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] flex items-center justify-center mx-auto">
                    <Lock className="w-5 h-5 text-[#35C98A]" />
                  </div>
                  <h2 className="text-base font-bold text-slate-800 dark:text-[#F3F5F7]">
                    Start a conversation
                  </h2>
                  <p className="text-xs text-slate-400 max-w-md mx-auto">
                    Pick a teammate below to start an end-to-end encrypted chat.{" "}
                    <span className="text-[#35C98A] font-semibold">{onlineCount} online now</span>
                  </p>
                </div>

                {sortedUsers.length > 0 && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {(showAllEmptyUsers ? sortedUsers : sortedUsers.slice(0, 12)).map((u) => {
                        const online = isUserOnline(u.id);
                        return (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => createDirectChat(u.id)}
                            className="p-3 rounded-2xl bg-white dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] hover:border-[#8B7CFF]/60 hover:shadow-sm flex items-center gap-3 text-left transition cursor-pointer"
                          >
                            <PresenceAvatar name={u.name} online={online} image={u.image} size="md" />
                            <div className="min-w-0 flex-1">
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
                          </button>
                        );
                      })}
                    </div>
                    {sortedUsers.length > 12 && (
                      <div className="text-center pt-1">
                        <button
                          type="button"
                          onClick={() => setShowAllEmptyUsers((v) => !v)}
                          className="px-4 py-1.5 rounded-full border border-slate-200 dark:border-[#2A313B] bg-white dark:bg-[#15191F] text-xs font-semibold text-slate-600 dark:text-[#A3ACB8] hover:text-slate-900 dark:hover:text-[#F3F5F7] cursor-pointer transition"
                        >
                          {showAllEmptyUsers
                            ? "Show fewer"
                            : `Show all ${sortedUsers.length} teammates`}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Right Appearance Panel or Details Drawer */}
        {showAppearance ? (
          <>
            {/* Desktop side panel (380px) */}
            <section className="hidden lg:block w-[380px] shrink-0 h-full">
              <ChatAppearancePanel
                conversationId={activeConv?.id || null}
                conversationTitle={activeConv ? getTitle(activeConv, meId) : undefined}
                onClose={() => setShowAppearance(false)}
              />
            </section>
            {/* Mobile bottom sheet */}
            <div className="lg:hidden fixed inset-0 z-[80] bg-black/50 backdrop-blur-xs flex items-end">
              <div className="w-full h-[88dvh] rounded-t-3xl overflow-hidden shadow-2xl">
                <ChatAppearancePanel
                  conversationId={activeConv?.id || null}
                  conversationTitle={activeConv ? getTitle(activeConv, meId) : undefined}
                  compact={true}
                  onClose={() => setShowAppearance(false)}
                />
              </div>
            </div>
          </>
        ) : (
          activeConv && (
            <>
              {showDetails && (
                <section className="hidden lg:block w-[320px] shrink-0">
                  <ChatDetailsDrawer
                    conversation={activeConv}
                    initialTab={detailsTab}
                    tabRequestSeq={detailsTabSeq}
                    onClose={() => setShowDetails(false)}
                    onJumpToMessage={(msgId) => {
                      setJumpRequest({ id: msgId, seq: Date.now() });
                    }}
                  />
                </section>
              )}
              {mobileDetailsOpen && (
                <div className="lg:hidden fixed inset-0 z-[80] bg-black/50 backdrop-blur-xs flex items-end">
                  <div className="w-full h-[80dvh] rounded-t-3xl overflow-hidden shadow-2xl">
                    <ChatDetailsDrawer
                      conversation={activeConv}
                      initialTab={detailsTab}
                      tabRequestSeq={detailsTabSeq}
                      onClose={() => setMobileDetailsOpen(false)}
                      onJumpToMessage={(msgId) => {
                        setMobileDetailsOpen(false);
                        setJumpRequest({ id: msgId, seq: Date.now() });
                      }}
                    />
                  </div>
                </div>
              )}
            </>
          )
        )}
      </div>

      {/* New Chat / Group Modal */}
      {showNew && (
        <div className="fixed inset-0 z-[80] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] shadow-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-[#F3F5F7]">
              {showNew === "group" ? "New Group Chat" : "Start Direct Chat"}
            </h3>
            {showNew === "group" && (
              <>
                <input
                  type="text"
                  value={groupTitle}
                  onChange={(e) => setGroupTitle(e.target.value)}
                  placeholder="Group name"
                  className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-[#101318] border border-slate-200 dark:border-[#2A313B]"
                />
                <input
                  type="text"
                  value={groupDesc}
                  onChange={(e) => setGroupDesc(e.target.value)}
                  placeholder="Description (optional)"
                  className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-[#101318] border border-slate-200 dark:border-[#2A313B]"
                />
              </>
            )}
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search teammates..."
              className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-[#101318] border border-slate-200 dark:border-[#2A313B]"
            />
            <div className="max-h-60 overflow-y-auto space-y-1">
              {users.map((u) => {
                const picked = selectedIds.includes(u.id);
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={async () => {
                      if (showNew === "direct") {
                        setShowNew(null);
                        await createDirectChat(u.id);
                      } else {
                        setSelectedIds((prev) =>
                          prev.includes(u.id) ? prev.filter((x) => x !== u.id) : [...prev, u.id]
                        );
                      }
                    }}
                    className={`w-full flex items-center justify-between p-2 rounded-xl text-left text-xs cursor-pointer ${
                      picked ? "bg-[#8B7CFF]/15 border border-[#8B7CFF]/40" : "hover:bg-slate-50 dark:hover:bg-[#1C222B]"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PresenceAvatar name={u.name} online={isUserOnline(u.id)} size="sm" />
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-[#F3F5F7] truncate">{u.name}</p>
                        <p className="text-[10px] text-slate-400 truncate">
                          <span className={isUserOnline(u.id) ? "text-[#35C98A] font-medium" : ""}>
                            {isUserOnline(u.id) ? "Active now" : "Offline"}
                          </span>{" "}
                          · {u.email}
                        </p>
                      </div>
                    </div>
                    {picked && <Check className="w-4 h-4 text-[#8B7CFF]" />}
                  </button>
                );
              })}
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-[#2A313B]">
              <button
                type="button"
                onClick={() => {
                  setShowNew(null);
                  setSelectedIds([]);
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A313B] text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              {showNew === "group" && (
                <button
                  type="button"
                  disabled={!groupTitle.trim() || selectedIds.length === 0}
                  onClick={async () => {
                    const id = await createGroupChat(groupTitle.trim(), groupDesc.trim(), selectedIds);
                    if (id) {
                      setShowNew(null);
                      setGroupTitle("");
                      setGroupDesc("");
                      setSelectedIds([]);
                    }
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-[#6D8196] dark:bg-[#8EAAC4] text-white dark:text-[#0B0D10] text-xs font-bold disabled:opacity-40 cursor-pointer"
                >
                  Create Group
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
