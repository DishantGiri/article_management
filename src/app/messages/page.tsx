"use client";

import React, { useEffect, useMemo, useState } from "react";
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
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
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
  } = useChat();

  const [filter, setFilter] = useState<"ALL" | "UNREAD" | "GROUPS" | "ARCHIVED">("ALL");
  const [search, setSearch] = useState("");
  const [showDetails, setShowDetails] = useState(true);
  const [showAppearance, setShowAppearance] = useState(false);
  const [showNew, setShowNew] = useState<"direct" | "group" | null>(null);
  const [users, setUsers] = useState<ChatUserOption[]>([]);
  const [userSearch, setUserSearch] = useState("");
  const [groupTitle, setGroupTitle] = useState("");
  const [groupDesc, setGroupDesc] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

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

  return (
    <div className="h-[100dvh] flex flex-col bg-[#FAF9F5] dark:bg-[#0B0D10] overflow-hidden">
      {/* Top Bar */}
      <div className="px-4 py-2.5 border-b border-slate-200 dark:border-[#2A313B] bg-white dark:bg-[#101318] flex items-center justify-between shrink-0">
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
            End-to-end encrypted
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
                  onClick={() => setShowNew("direct")}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#6D8196] dark:bg-[#8EAAC4] text-white dark:text-[#0B0D10] text-[10px] font-bold cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> New
                </button>
                <button
                  type="button"
                  onClick={() => setShowNew("group")}
                  className="p-1 rounded-lg bg-slate-100 dark:bg-[#1C222B] text-slate-700 dark:text-[#F3F5F7] cursor-pointer"
                  title="New group"
                >
                  <Users className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-[#2A313B]">
            {loadingConversations && conversations.length === 0 ? (
              <p className="p-8 text-center text-xs text-slate-400">Loading inbox...</p>
            ) : filtered.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <MessageSquare className="w-7 h-7 text-slate-300 dark:text-[#2A313B] mx-auto" />
                <p className="text-xs font-semibold text-slate-600 dark:text-[#A3ACB8]">No conversations</p>
              </div>
            ) : (
              filtered.map((c) => {
                const title = getTitle(c, meId);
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
                          {c.me.isPinned && <Pin className="w-3 h-3 text-[#8B7CFF]" />}
                          <span className="truncate">{title}</span>
                          {c.me.isMuted && <VolumeX className="w-3 h-3 text-slate-400" />}
                        </span>
                        <span className="text-[10px] text-slate-400 shrink-0">{formatTime(c.lastMessageAt)}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <p className={`text-[11px] truncate ${draft ? "text-[#8B7CFF] italic" : "text-slate-500 dark:text-[#77818E]"}`}>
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
        </section>

        {/* Center Fluid Thread */}
        <section className={`${activeConv ? "flex" : "hidden md:flex"} flex-1 flex-col min-w-0`}>
          {activeConv ? (
            <ChatThreadView
              conversation={activeConv}
              showBack={true}
              onBack={() => setActiveConversation(null)}
              onToggleDetails={() => {
                setShowAppearance(false);
                setShowDetails((v) => !v);
              }}
              onOpenAppearance={() => {
                setShowAppearance(true);
              }}
            />
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] flex items-center justify-center">
                <Lock className="w-5 h-5 text-[#35C98A]" />
              </div>
              <h2 className="text-sm font-bold text-slate-800 dark:text-[#F3F5F7]">
                Select a conversation
              </h2>
              <p className="text-xs text-slate-400 max-w-xs">
                Messages, voice notes, images, videos, and shared article references are encrypted end-to-end.
              </p>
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
          activeConv &&
          showDetails && (
            <section className="hidden xl:block w-[320px] shrink-0">
              <ChatDetailsDrawer conversation={activeConv} onClose={() => setShowDetails(false)} />
            </section>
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
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-[#F3F5F7] truncate">{u.name}</p>
                      <p className="text-[10px] text-slate-400 truncate">{u.email}</p>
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
