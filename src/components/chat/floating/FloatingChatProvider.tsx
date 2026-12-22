"use client";

import React, { useMemo } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { useChat } from "@/context/ChatContext";
import { BUBBLE_SIZE_PX, useFloatingChatStore } from "@/lib/chat/floating-store";
import { useFloatingChat } from "@/hooks/chat/useFloatingChat";
import { getDefaultLauncherCoords } from "@/hooks/chat/useChatPosition";
import FloatingChatLauncher from "./FloatingChatLauncher";
import FloatingChatStack from "./FloatingChatStack";
import FloatingChatDropZone from "./FloatingChatDropZone";
import FloatingChatInbox from "./FloatingChatInbox";
import FloatingChatNotification from "./FloatingChatNotification";

// Dynamically import floating conversation windows only when a conversation is actually opened
const FloatingChatWindow = dynamic(() => import("./FloatingChatWindow"), {
  ssr: false,
});

/**
 * Mounted ONCE inside Providers.tsx.
 * Renders the global floating chat bubble, Messenger-style chat heads, magnetic drop zone,
 * smart notifications, floating inbox, and up to 3 multi-chat windows across all authenticated pages.
 * Automatically hides on /auth/* and /messages (full inbox). Never resets article editors or routes.
 */
export default function FloatingChatProvider() {
  const pathname = usePathname();
  const { data: session } = useSession();
  const meId = session?.user?.id ? String(session.user.id) : "";
  const { setActiveConversation } = useChat();

  const {
    prefs,
    saveFloatingPrefs,
    animateWallpapers,
    saveAnimateWallpapers,
    prefersReducedMotion,
    visibility,
    openConversationFloating,
  } = useFloatingChat();

  const launcherOpen = useFloatingChatStore((s) => s.launcherOpen);
  const launcherPos = useFloatingChatStore((s) => s.launcherPos);
  const openWindows = useFloatingChatStore((s) => s.openWindows);
  const minimizeWindow = useFloatingChatStore((s) => s.minimizeWindow);
  const closeWindow = useFloatingChatStore((s) => s.closeWindow);
  const minimizeAllWindows = useFloatingChatStore((s) => s.minimizeAllWindows);

  const launcherSize = BUBBLE_SIZE_PX[prefs.bubbleSize] || 56;
  const anchorCoords = useMemo(
    () =>
      getDefaultLauncherCoords(
        prefs.positionPreset,
        launcherPos,
        launcherSize,
        visibility.viewportWidth,
        visibility.viewportHeight,
        prefs.edgeSnapping
      ),
    [
      prefs.positionPreset,
      launcherPos,
      launcherSize,
      visibility.viewportWidth,
      visibility.viewportHeight,
      prefs.edgeSnapping,
    ]
  );

  const isAuthRoute = Boolean(pathname?.startsWith("/auth/"));
  const isMessagesRoute = pathname === "/messages" || Boolean(pathname?.startsWith("/messages/"));
  const isApproved = session?.user?.approved !== false;

  if (!meId || !isApproved || isAuthRoute || isMessagesRoute || !prefs.enabled || !visibility.isReady) {
    return null;
  }

  return (
    <>
      {/* Global draggable launcher bubble */}
      <FloatingChatLauncher
        viewportWidth={visibility.viewportWidth}
        viewportHeight={visibility.viewportHeight}
      />

      {/* Messenger-style minimized chat heads stack + overflow +N bubble */}
      <FloatingChatStack
        meId={meId}
        viewportWidth={visibility.viewportWidth}
        viewportHeight={visibility.viewportHeight}
        maxHeads={visibility.maxHeads}
        onOpenConversation={openConversationFloating}
      />

      {/* Magnetic bottom-center close target shown while dragging a chat head */}
      <FloatingChatDropZone />

      {/* Smart privacy-first notification pills */}
      <FloatingChatNotification onOpenConversation={openConversationFloating} />

      {/* Floating conversation list / People / Settings popover */}
      {launcherOpen && (
        <FloatingChatInbox
          meId={meId}
          anchorEdge={anchorCoords.edge}
          onOpenConversation={openConversationFloating}
          onSavePrefs={saveFloatingPrefs}
          animateWallpapers={animateWallpapers}
          prefersReducedMotion={prefersReducedMotion}
          onSaveAnimateWallpapers={saveAnimateWallpapers}
        />
      )}

      {/* Multi-window floating conversations (up to 3 desktop, 1 mobile) */}
      {openWindows.slice(0, visibility.maxWindows).map((convId, slotIndex) => (
        <FloatingChatWindow
          key={convId}
          conversationId={convId}
          slotIndex={slotIndex}
          meId={meId}
          isMobile={visibility.isMobile}
          anchorEdge={anchorCoords.edge}
          launcherSize={launcherSize}
          onMinimize={minimizeWindow}
          onClose={closeWindow}
          onExpandFull={(id) => {
            setActiveConversation(id);
            minimizeAllWindows();
          }}
        />
      ))}
    </>
  );
}
