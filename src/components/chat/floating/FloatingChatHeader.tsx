"use client";

import React, { useRef } from "react";
import Link from "next/link";
import { Lock, Maximize2, Minus, Settings, Users, X } from "lucide-react";
import type { ChatConversationSummary } from "@/lib/chat/types";
import { PresenceAvatar, TypingDots } from "@/components/chat/TypingIndicator";

interface FloatingChatHeaderProps {
  conversation: ChatConversationSummary;
  meId: string;
  online: boolean;
  typingUsers: Array<{ userId: string; userName: string }>;
  onOpenAppearance: () => void;
  onOpenMembers?: () => void;
  onMinimize: () => void;
  onClose: () => void;
  onExpandFull: () => void;
}

/**
 * Floating conversation header supporting swipe-down-to-minimize gesture on touch screens.
 */
export default function FloatingChatHeader({
  conversation,
  meId,
  online,
  typingUsers,
  onOpenAppearance,
  onOpenMembers,
  onMinimize,
  onClose,
  onExpandFull,
}: FloatingChatHeaderProps) {
  const swipeStartY = useRef<number | null>(null);
  const peer = conversation.type === "DIRECT" ? conversation.members.find((m) => m.userId !== meId) : null;
  const title = conversation.type === "GROUP" ? conversation.title || "Group Chat" : peer?.user?.name || "Chat";

  return (
    <div
      onTouchStart={(e) => {
        swipeStartY.current = e.touches[0]?.clientY ?? null;
      }}
      onTouchEnd={(e) => {
        if (swipeStartY.current === null) return;
        const endY = e.changedTouches[0]?.clientY ?? swipeStartY.current;
        if (endY - swipeStartY.current > 65) {
          onMinimize();
        }
        swipeStartY.current = null;
      }}
      className="px-3 py-2 flex items-center justify-between gap-1.5 border-b shrink-0 select-none"
      style={{
        backgroundColor: "var(--chat-panel)",
        borderColor: "var(--chat-line)",
        color: "var(--chat-text)",
      }}
    >
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <PresenceAvatar name={title} isGroup={conversation.type === "GROUP"} online={online} image={peer?.user?.image} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-bold truncate leading-tight">{title}</p>
          <p className="text-[10px] truncate flex items-center gap-1" style={{ color: "var(--chat-muted)" }}>
            {typingUsers.length > 0 ? (
              <span className="inline-flex items-center gap-1 font-semibold" style={{ color: "var(--chat-accent)" }}>
                <TypingDots size="xs" /> Typing...
              </span>
            ) : conversation.type === "GROUP" ? (
              <>
                <Lock className="w-2.5 h-2.5 text-[#35C98A]" />
                <span>{conversation.members.length} members</span>
              </>
            ) : (
              <span className={online ? "text-[#35C98A] font-medium" : ""}>
                {online ? "Active now" : "Offline"}
              </span>
            )}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-0.5 shrink-0">
        {conversation.type === "GROUP" && onOpenMembers && (
          <button
            type="button"
            onClick={onOpenMembers}
            className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
            style={{ color: "var(--chat-muted)" }}
            title="Manage members"
            aria-label="Manage group members"
          >
            <Users className="w-3.5 h-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={onOpenAppearance}
          className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
          style={{ color: "var(--chat-muted)" }}
          title="Chat appearance"
          aria-label="Chat appearance"
        >
          <Settings className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onMinimize}
          className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
          style={{ color: "var(--chat-muted)" }}
          title="Minimize to chat head"
          aria-label="Minimize conversation"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <Link
          href="/messages"
          onClick={onExpandFull}
          className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10"
          style={{ color: "var(--chat-muted)" }}
          title="Open full screen"
          aria-label="Expand to full inbox"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </Link>
        <button
          type="button"
          onClick={onClose}
          className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-rose-500/15 hover:text-rose-500 cursor-pointer"
          style={{ color: "var(--chat-muted)" }}
          title="Close window"
          aria-label="Close conversation window"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
