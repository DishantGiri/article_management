"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Maximize2, MessageSquare, Pin, Plus, Search, Settings, Users, VolumeX, X, Check, ArrowLeft } from "lucide-react";
import { useChat } from "@/context/ChatContext";
import { useFloatingChatStore, type FloatingChatPreferences } from "@/lib/chat/floating-store";
import { PresenceAvatar, TypingDots } from "@/components/chat/TypingIndicator";
import FloatingChatSettings from "./FloatingChatSettings";

interface FloatingChatInboxProps {
  meId: string;
  anchorEdge: "left" | "right";
  onOpenConversation: (convId: string) => void;
  onSavePrefs: (patch: Partial<FloatingChatPreferences>) => Promise<void>;
  animateWallpapers: boolean | null;
  prefersReducedMotion: boolean;
  onSaveAnimateWallpapers: (enabled: boolean) => Promise<boolean>;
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

export default function FloatingChatInbox({
  meId,
  anchorEdge,
  onOpenConversation,
  onSavePrefs,
  animateWallpapers,
  prefersReducedMotion,
  onSaveAnimateWallpapers,
}: FloatingChatInboxProps) {
  const {
    conversations,
    loadingConversations,
    totalUnread,
    chatUsers,
    refreshChatUsers,
    isUserOnline,
    createDirectChat,
    createGroupChat,
    typingByConv,
    drafts,
  } = useChat();

  const settingsOpen = useFloatingChatStore((s) => s.settingsOpen);
  const setSettingsOpen = useFloatingChatStore((s) => s.setSettingsOpen);
  const setLauncherOpen = useFloatingChatStore((s) => s.setLauncherOpen);
  const minimizeAllWindows = useFloatingChatStore((s) => s.minimizeAllWindows);

  const [filter, setFilter] = useState<"ALL" | "PEOPLE" | "UNREAD" | "GROUPS">("ALL");
  const [search, setSearch] = useState("");
  const [newGroupOpen, setNewGroupOpen] = useState(false);
  const [groupTitle, setGroupTitle] = useState("");
  const [groupMemberIds, setGroupMemberIds] = useState<string[]>([]);

  useEffect(() => {
    refreshChatUsers();
  }, [refreshChatUsers]);

  const sortedUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return chatUsers
      .filter((u) => !q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q))
      .sort((a, b) => {
        const ao = isUserOnline(a.id) ? 1 : 0;
        const bo = isUserOnline(b.id) ? 1 : 0;
        if (ao !== bo) return bo - ao;
        return a.name.localeCompare(b.name);
      });
  }, [chatUsers, search, isUserOnline]);

  const onlineCount = useMemo(
    () => chatUsers.filter((u) => isUserOnline(u.id)).length,
    [chatUsers, isUserOnline]
  );

  const filteredConvs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return conversations.filter((c) => {
      if (c.me.isArchived) return false;
      if (filter === "UNREAD" && c.unreadCount <= 0) return false;
      if (filter === "GROUPS" && c.type !== "GROUP") return false;
      if (!q) return true;
      const title =
        c.type === "GROUP"
          ? c.title || "Group Chat"
          : c.members.find((m) => m.userId !== meId)?.user?.name || "Direct Message";
      return title.toLowerCase().includes(q);
    });
  }, [conversations, filter, search, meId]);

  const posClass =
    anchorEdge === "left"
      ? "sm:left-4 sm:right-auto"
      : "sm:right-4 sm:left-auto";

  return (
    <aside
      role="dialog"
      aria-label="Floating chat inbox"
      className={`floating-win-open fixed inset-0 sm:inset-auto sm:bottom-24 ${posClass} w-full sm:w-[376px] h-[100dvh] sm:h-[540px] sm:max-h-[calc(100dvh-116px)] sm:rounded-3xl bg-white dark:bg-[#101318] border border-slate-200 dark:border-[#2A313B] shadow-2xl z-[90] flex flex-col overflow-hidden`}
    >
      {settingsOpen ? (
        <FloatingChatSettings
          onBack={() => setSettingsOpen(false)}
          onSavePrefs={onSavePrefs}
          animateWallpapers={animateWallpapers}
          prefersReducedMotion={prefersReducedMotion}
          onSaveAnimateWallpapers={onSaveAnimateWallpapers}
        />
      ) : newGroupOpen ? (
        <div className="flex flex-col h-full">
          <div className="px-3.5 py-3 border-b border-slate-200 dark:border-[#2A313B] flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setNewGroupOpen(false)}
              className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-[#1C222B] cursor-pointer"
              aria-label="Back"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <h3 className="text-sm font-bold">New Group Chat</h3>
          </div>
          <div className="p-3 space-y-2.5 flex-1 overflow-y-auto">
            <input
              type="text"
              value={groupTitle}
              onChange={(e) => setGroupTitle(e.target.value)}
              placeholder="Group name"
              className="w-full px-3 py-2 rounded-xl text-xs bg-slate-100 dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] focus:outline-none focus:ring-2 focus:ring-[#8B7CFF]/40"
            />
            <div className="space-y-1">
              {sortedUsers.map((u) => {
                const picked = groupMemberIds.includes(u.id);
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() =>
                      setGroupMemberIds((prev) =>
                        prev.includes(u.id) ? prev.filter((x) => x !== u.id) : [...prev, u.id]
                      )
                    }
                    className={`w-full flex items-center justify-between gap-2 p-2 rounded-xl text-left text-xs cursor-pointer ${
                      picked ? "bg-[#8B7CFF]/15 border border-[#8B7CFF]/40" : "hover:bg-slate-50 dark:hover:bg-[#1C222B]"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PresenceAvatar name={u.name} online={isUserOnline(u.id)} image={u.image} size="sm" />
                      <span className="font-semibold truncate">{u.name}</span>
                    </div>
                    {picked && <Check className="w-4 h-4 text-[#8B7CFF] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="p-3 border-t border-slate-200 dark:border-[#2A313B]">
            <button
              type="button"
              disabled={!groupTitle.trim() || groupMemberIds.length === 0}
              onClick={async () => {
                const id = await createGroupChat(groupTitle.trim(), "", groupMemberIds);
                if (id) {
                  setNewGroupOpen(false);
                  setGroupTitle("");
                  setGroupMemberIds([]);
                  onOpenConversation(id);
                }
              }}
              className="w-full py-2 rounded-full bg-[#8B7CFF] text-white text-xs font-bold disabled:opacity-40 cursor-pointer"
            >
              Create Group ({groupMemberIds.length})
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Header */}
          <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-[#2A313B] flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <MessageSquare className="w-4 h-4 text-[#8B7CFF] shrink-0" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-[#F3F5F7]">Chats</h2>
              {totalUnread > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold">
                  {totalUnread}
                </span>
              )}
            </div>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-[#1C222B] text-slate-500 dark:text-[#A3ACB8] cursor-pointer"
                title="Floating chat settings"
                aria-label="Floating chat settings"
              >
                <Settings className="w-4 h-4" />
              </button>
              <Link
                href="/messages"
                onClick={() => {
                  setLauncherOpen(false);
                  minimizeAllWindows();
                }}
                className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-[#1C222B] text-slate-500 dark:text-[#A3ACB8]"
                title="Open full inbox"
                aria-label="Open full inbox"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </Link>
              <button
                type="button"
                onClick={() => setLauncherOpen(false)}
                className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-[#1C222B] text-slate-500 dark:text-[#A3ACB8] cursor-pointer"
                aria-label="Close chat inbox"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Search + Actions + Tabs */}
          <div className="p-3 space-y-2 border-b border-slate-100 dark:border-[#2A313B] shrink-0">
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search chats or people..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-full text-xs bg-slate-100 dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] focus:outline-none focus:ring-2 focus:ring-[#8B7CFF]/40"
                />
              </div>
              <button
                type="button"
                onClick={() => setNewGroupOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-slate-100 dark:bg-[#1C222B] text-slate-700 dark:text-[#F3F5F7] text-[10.5px] font-bold cursor-pointer shrink-0 hover:bg-slate-200 dark:hover:bg-[#2A313B]"
                title="New group"
              >
                <Plus className="w-3 h-3" />
                <span>Group</span>
              </button>
            </div>

            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {(["ALL", "PEOPLE", "UNREAD", "GROUPS"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap transition cursor-pointer inline-flex items-center gap-1 shrink-0 ${
                    filter === f
                      ? "bg-[#8B7CFF] text-white"
                      : "text-slate-500 dark:text-[#A3ACB8] hover:bg-slate-100 dark:hover:bg-[#1C222B]/60"
                  }`}
                >
                  <span>{f === "ALL" ? "All" : f === "PEOPLE" ? "People" : f === "UNREAD" ? "Unread" : "Groups"}</span>
                  {f === "PEOPLE" && onlineCount > 0 && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#35C98A]" />
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Scrollable List */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-[#2A313B]">
            {filter === "PEOPLE" ? (
              sortedUsers.map((u) => {
                const online = isUserOnline(u.id);
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={async () => {
                      const id = await createDirectChat(u.id);
                      if (id) onOpenConversation(id);
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center gap-3 text-left hover:bg-slate-50 dark:hover:bg-[#1C222B]/60 transition cursor-pointer"
                  >
                    <PresenceAvatar name={u.name} online={online} image={u.image} size="md" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold truncate">{u.name}</p>
                      <p className={`text-[10.5px] ${online ? "text-[#35C98A] font-medium" : "text-slate-400"}`}>
                        {online ? "Active now" : "Offline"}
                      </p>
                    </div>
                  </button>
                );
              })
            ) : loadingConversations && conversations.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">Loading conversations...</div>
            ) : filteredConvs.length === 0 ? (
              <div className="p-6 text-center space-y-2">
                <Users className="w-6 h-6 text-slate-400 mx-auto opacity-60" />
                <p className="text-xs font-semibold text-slate-500">No conversations</p>
                <button
                  type="button"
                  onClick={() => setFilter("PEOPLE")}
                  className="px-3 py-1 rounded-full bg-[#8B7CFF] text-white text-[11px] font-bold cursor-pointer"
                >
                  Start a chat
                </button>
              </div>
            ) : (
              filteredConvs.map((c) => {
                const peer = c.type === "DIRECT" ? c.members.find((m) => m.userId !== meId) : null;
                const title = c.type === "GROUP" ? c.title || "Group Chat" : peer?.user?.name || "Direct Message";
                const online = peer ? isUserOnline(peer.userId) : false;
                const typing = typingByConv[c.id] || [];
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
                    onClick={() => onOpenConversation(c.id)}
                    className="w-full px-3.5 py-2.5 flex items-center gap-3 text-left hover:bg-slate-50 dark:hover:bg-[#1C222B]/60 transition cursor-pointer"
                  >
                    <PresenceAvatar name={title} isGroup={c.type === "GROUP"} online={online} image={peer?.user?.image} size="md" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold truncate flex items-center gap-1">
                          {c.me.isPinned && <Pin className="w-3 h-3 text-[#8B7CFF] shrink-0" />}
                          <span className="truncate">{title}</span>
                          {c.me.isMuted && <VolumeX className="w-3 h-3 text-slate-400 shrink-0" />}
                        </span>
                        <span className="text-[10px] text-slate-400 shrink-0">{formatShortTime(c.lastMessageAt)}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        {typing.length > 0 ? (
                          <span className="text-[11px] text-[#8B7CFF] font-semibold inline-flex items-center gap-1">
                            <TypingDots size="xs" /> Typing...
                          </span>
                        ) : (
                          <p className={`text-[11px] truncate ${draft ? "text-[#8B7CFF] italic" : "text-slate-500 dark:text-[#77818E]"}`}>
                            {preview}
                          </p>
                        )}
                        {c.unreadCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold shrink-0">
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
        </>
      )}
    </aside>
  );
}
