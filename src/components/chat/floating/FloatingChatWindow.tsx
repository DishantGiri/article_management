"use client";

import React, { useMemo, useState } from "react";
import { useChat } from "@/context/ChatContext";
import { getChatThemeStyleVars } from "@/lib/chat/theme";
import { useFloatingChatStore } from "@/lib/chat/floating-store";
import { getFloatingWindowOffsetRight } from "@/hooks/chat/useChatPosition";
import { ChatThreadView, ChatDetailsDrawer } from "@/components/chat/ChatPanel";
import ChatAppearancePanel from "@/components/chat/ChatAppearancePanel";
import FloatingChatHeader from "./FloatingChatHeader";

interface FloatingChatWindowProps {
  conversationId: string;
  slotIndex: number;
  meId: string;
  isMobile: boolean;
  anchorEdge: "left" | "right";
  launcherSize: number;
  onMinimize: (convId: string) => void;
  onClose: (convId: string) => void;
  onExpandFull: (convId: string) => void;
}

/**
 * Floating rounded-3xl conversation window (380-420px wide on desktop, full-screen on mobile).
 * Reuses the existing ChatThreadView, ChatAppearancePanel, and ChatDetailsDrawer directly
 * so themes, animated SVG wallpapers, custom uploads, emoji/GIF/sticker/meme picker,
 * voice notes, drag-and-drop, @mentions, search, and E2EE all work identically.
 */
const FloatingChatWindow = React.memo(function FloatingChatWindow({
  conversationId,
  slotIndex,
  meId,
  isMobile,
  anchorEdge,
  launcherSize,
  onMinimize,
  onClose,
  onExpandFull,
}: FloatingChatWindowProps) {
  const { conversations, isUserOnline, typingByConv, getResolvedAppearance, systemDark } = useChat();
  const touchWindow = useFloatingChatStore((s) => s.touchWindow);

  const [mode, setMode] = useState<"thread" | "appearance" | "details">("thread");
  const [detailsTab, setDetailsTab] = useState<"media" | "links" | "files" | "voice" | "pinned" | "members">("media");
  const [detailsSeq, setDetailsSeq] = useState(0);
  const [jumpRequest, setJumpRequest] = useState<{ id: string; seq: number } | null>(null);

  const conversation = useMemo(
    () => conversations.find((c) => c.id === conversationId) || null,
    [conversations, conversationId]
  );

  const appearanceConfig = getResolvedAppearance(conversationId);
  const { style: themeVars, resolved: themeResolved } = useMemo(
    () => getChatThemeStyleVars(appearanceConfig, systemDark),
    [appearanceConfig, systemDark]
  );

  if (!conversation) return null;

  const peer = conversation.type === "DIRECT" ? conversation.members.find((m) => m.userId !== meId) : null;
  const online = peer ? isUserOnline(peer.userId) : false;
  const title = conversation.type === "GROUP" ? conversation.title || "Group Chat" : peer?.user?.name || "Chat";
  const typingUsers = typingByConv[conversationId] || [];

  const windowWidth = 392;
  const { side, offsetPx } = getFloatingWindowOffsetRight(slotIndex, windowWidth, launcherSize, anchorEdge);

  const desktopStyle: React.CSSProperties = isMobile
    ? {}
    : {
        width: windowWidth,
        height: "min(560px, calc(100dvh - 100px))",
        bottom: 16,
        [side]: offsetPx,
      };

  return (
    <section
      aria-label={`Floating chat with ${title}`}
      onPointerDown={() => touchWindow(conversationId)}
      style={{
        ...themeVars,
        ...desktopStyle,
        zIndex: 89,
      }}
      data-chat-mode={themeResolved.dark ? "dark" : "light"}
      className={`chat-root floating-win-open fixed flex flex-col overflow-hidden border shadow-[0_20px_50px_rgba(15,23,42,0.35)] ${
        isMobile
          ? "inset-0 w-full h-[100dvh] rounded-none"
          : "rounded-[24px] border-slate-200/80 dark:border-[#2A313B]"
      }`}
    >
      {/* Window chrome bar (minimize / expand / close / swipe-down on mobile) */}
      <FloatingChatHeader
        conversation={conversation}
        meId={meId}
        online={online}
        typingUsers={typingUsers}
        onOpenAppearance={() => setMode((m) => (m === "appearance" ? "thread" : "appearance"))}
        onOpenMembers={() => {
          setDetailsTab("members");
          setDetailsSeq((n) => n + 1);
          setMode((m) => (m === "details" && detailsTab === "members" ? "thread" : "details"));
        }}
        onMinimize={() => onMinimize(conversationId)}
        onClose={() => onClose(conversationId)}
        onExpandFull={() => onExpandFull(conversationId)}
      />

      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {mode === "appearance" ? (
          <ChatAppearancePanel
            conversationId={conversationId}
            conversationTitle={title}
            compact={true}
            onClose={() => setMode("thread")}
          />
        ) : mode === "details" ? (
          <ChatDetailsDrawer
            conversation={conversation}
            initialTab={detailsTab}
            tabRequestSeq={detailsSeq}
            onClose={() => setMode("thread")}
            onJumpToMessage={(msgId) => {
              setMode("thread");
              setJumpRequest({ id: msgId, seq: Date.now() });
            }}
          />
        ) : (
          <ChatThreadView
            conversation={conversation}
            showBack={false}
            hideHeader={true}
            isWallpaperVisible={mode === "thread"}
            jumpRequest={jumpRequest}
            onToggleDetails={() => {
              setDetailsTab("media");
              setDetailsSeq((n) => n + 1);
              setMode("details");
            }}
            onOpenPinned={() => {
              setDetailsTab("pinned");
              setDetailsSeq((n) => n + 1);
              setMode("details");
            }}
            onOpenMembers={() => {
              setDetailsTab("members");
              setDetailsSeq((n) => n + 1);
              setMode("details");
            }}
            onOpenAppearance={() => setMode("appearance")}
          />
        )}
      </div>
    </section>
  );
});

export default FloatingChatWindow;
