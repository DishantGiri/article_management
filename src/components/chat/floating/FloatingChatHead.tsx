"use client";

import React, { useEffect } from "react";
import { Users, X } from "lucide-react";
import type { ChatConversationSummary } from "@/lib/chat/types";
import { useFloatingChatStore, type BubbleCoordinates } from "@/lib/chat/floating-store";
import { useChatDrag } from "@/hooks/chat/useChatDrag";

interface FloatingChatHeadProps {
  conversation: ChatConversationSummary;
  meId: string;
  online: boolean;
  position: BubbleCoordinates;
  size: number;
  onOpen: (convId: string) => void;
  onClose: (convId: string) => void;
}

function getTitle(conv: ChatConversationSummary, meId: string): string {
  if (conv.type === "GROUP") return conv.title || "Group Chat";
  const peer = conv.members.find((m) => m.userId !== meId);
  return peer?.user?.name || "Direct Message";
}

function getInitials(name: string): string {
  return (
    name
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((n) => n[0])
      .join("")
      .toUpperCase() || "U"
  );
}

/**
 * Messenger-style circular floating chat head for minimized conversations.
 * Supports dragging with magnetic bottom-center drop-to-close, online indicator,
 * unread badge, brief incoming pulse, hover tooltip, and privacy-aware preview.
 */
const FloatingChatHead = React.memo(function FloatingChatHead({
  conversation,
  meId,
  online,
  position,
  size,
  onOpen,
  onClose,
}: FloatingChatHeadProps) {
  const prefs = useFloatingChatStore((s) => s.prefs);
  const pulseTs = useFloatingChatStore((s) => s.pulsingIds[conversation.id]);
  const clearPulse = useFloatingChatStore((s) => s.clearPulse);
  const setDragging = useFloatingChatStore((s) => s.setDragging);
  const setOverDropZone = useFloatingChatStore((s) => s.setOverDropZone);
  const setHeadPos = useFloatingChatStore((s) => s.setHeadPos);

  const title = getTitle(conversation, meId);
  const peer = conversation.type === "DIRECT" ? conversation.members.find((m) => m.userId !== meId) : null;
  const preview = prefs.previewsEnabled
    ? conversation.latestMessage?.decrypted?.text ||
      conversation.latestMessage?.decrypted?.caption ||
      "Encrypted message"
    : conversation.unreadCount > 0
    ? `${conversation.unreadCount} unread message${conversation.unreadCount > 1 ? "s" : ""}`
    : online
    ? "Active now"
    : "Click to open";

  // Clear pulse animation class shortly after it finishes
  useEffect(() => {
    if (!pulseTs) return;
    const t = setTimeout(() => clearPulse(conversation.id), 2400);
    return () => clearTimeout(t);
  }, [pulseTs, clearPulse, conversation.id]);

  const { elRef, handlers } = useChatDrag({
    targetId: conversation.id,
    size,
    position,
    edgeSnapping: prefs.edgeSnapping,
    allowDropZone: true,
    onDragStart: (id) => setDragging(id),
    onDropZoneChange: (over) => setOverDropZone(over),
    onDropClose: (id) => {
      setDragging(null);
      onClose(id);
    },
    onDragEnd: (id, finalPos) => {
      setDragging(null);
      setHeadPos(id, finalPos);
    },
    onClick: () => onOpen(conversation.id),
  });

  return (
    <div
      ref={elRef}
      style={{
        position: "fixed",
        left: 0,
        top: 0,
        width: size,
        height: size,
        transform: `translate3d(${position.x}px, ${position.y}px, 0)`,
        zIndex: 87,
        touchAction: "none",
      }}
      className="group select-none"
      {...handlers}
    >
      {/* Avatar Bubble */}
      <div
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onOpen(conversation.id);
          }
        }}
        aria-label={`Open chat with ${title}`}
        className={`relative w-full h-full rounded-full border-2 border-white dark:border-[#2A313B] bg-slate-100 dark:bg-[#1C222B] shadow-[0_6px_20px_rgba(15,23,42,0.28)] flex items-center justify-center font-bold text-xs text-slate-800 dark:text-[#F3F5F7] cursor-grab active:cursor-grabbing hover:scale-105 transition-transform duration-150 ${
          pulseTs && prefs.incomingAnimations ? "floating-head-pulse" : ""
        }`}
      >
        <div className="w-full h-full rounded-full overflow-hidden flex items-center justify-center">
          {peer?.user?.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={peer.user.image} alt={title} className="w-full h-full object-cover pointer-events-none" />
          ) : conversation.type === "GROUP" ? (
            <Users className="w-5 h-5 text-[#6D8196] dark:text-[#8EAAC4]" />
          ) : (
            getInitials(title)
          )}
        </div>

        {/* Live online status indicator */}
        {conversation.type === "DIRECT" && (
          <span
            className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-white dark:border-[#0B0D10] ${
              online ? "bg-[#35C98A]" : "bg-slate-400"
            }`}
            aria-label={online ? "Online" : "Offline"}
          />
        )}

        {/* Unread count badge */}
        {conversation.unreadCount > 0 && (
          <span
            className={`absolute -top-1 -left-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[9.5px] font-extrabold border-2 border-white dark:border-[#0B0D10] flex items-center justify-center shadow ${
              prefs.incomingAnimations ? "floating-badge-pop" : ""
            }`}
          >
            {conversation.unreadCount > 99 ? "99+" : conversation.unreadCount}
          </span>
        )}
      </div>

      {/* Individual close button (visible on hover / focus) */}
      <button
        type="button"
        data-no-drag="true"
        onClick={(e) => {
          e.stopPropagation();
          onClose(conversation.id);
        }}
        className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-slate-900/90 hover:bg-rose-500 text-white border border-white/60 flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition cursor-pointer shadow"
        aria-label={`Close ${title} chat head`}
        title="Close bubble"
      >
        <X className="w-3 h-3" />
      </button>

      {/* Hover tooltip with name & optional privacy-aware preview */}
      <div
        className={`pointer-events-none hidden sm:block absolute top-1/2 -translate-y-1/2 ${
          position.edge === "left" ? "left-full ml-2.5" : "right-full mr-2.5"
        } max-w-[190px] px-2.5 py-1.5 rounded-xl bg-slate-900/95 text-white shadow-xl border border-white/10 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap`}
      >
        <p className="text-[11px] font-bold truncate">{title}</p>
        <p className="text-[10px] opacity-75 truncate">{preview}</p>
      </div>
    </div>
  );
});

export default FloatingChatHead;
