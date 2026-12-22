"use client";

import React, { useMemo } from "react";
import { X } from "lucide-react";
import { useChat } from "@/context/ChatContext";
import { BUBBLE_SIZE_PX, useFloatingChatStore } from "@/lib/chat/floating-store";
import { resolveChatTheme } from "@/lib/chat/theme";
import { useChatDrag } from "@/hooks/chat/useChatDrag";
import { getDefaultLauncherCoords } from "@/hooks/chat/useChatPosition";

interface FloatingChatLauncherProps {
  viewportWidth: number;
  viewportHeight: number;
}

/**
 * Global circular draggable floating chat launcher bubble with animated SVG message icon,
 * unread message badge, active chat theme accent color, edge snapping, and persisted position.
 */
export default function FloatingChatLauncher({
  viewportWidth,
  viewportHeight,
}: FloatingChatLauncherProps) {
  const { totalUnread, defaultAppearance, systemDark } = useChat();
  const prefs = useFloatingChatStore((s) => s.prefs);
  const launcherOpen = useFloatingChatStore((s) => s.launcherOpen);
  const launcherPos = useFloatingChatStore((s) => s.launcherPos);
  const toggleLauncher = useFloatingChatStore((s) => s.toggleLauncher);
  const setLauncherPos = useFloatingChatStore((s) => s.setLauncherPos);
  const updatePrefs = useFloatingChatStore((s) => s.updatePrefs);
  const setDragging = useFloatingChatStore((s) => s.setDragging);

  const size = BUBBLE_SIZE_PX[prefs.bubbleSize] || 56;
  const resolved = useMemo(
    () => resolveChatTheme(defaultAppearance, systemDark),
    [defaultAppearance, systemDark]
  );

  const pos = useMemo(
    () =>
      getDefaultLauncherCoords(
        prefs.positionPreset,
        launcherPos,
        size,
        viewportWidth,
        viewportHeight,
        prefs.edgeSnapping
      ),
    [prefs.positionPreset, launcherPos, size, viewportWidth, viewportHeight, prefs.edgeSnapping]
  );

  const { elRef, handlers } = useChatDrag({
    targetId: "launcher",
    size,
    position: pos,
    edgeSnapping: prefs.edgeSnapping,
    allowDropZone: false,
    onDragStart: () => setDragging("launcher"),
    onDragEnd: (_id, finalPos) => {
      setDragging(null);
      setLauncherPos(finalPos);
      if (prefs.positionPreset !== "custom") {
        updatePrefs({ positionPreset: "custom" });
      }
    },
    onClick: () => toggleLauncher(),
  });

  if (!prefs.enabled) return null;

  return (
    <div
      ref={elRef}
      style={{
        position: "fixed",
        left: 0,
        top: 0,
        width: size,
        height: size,
        transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
        zIndex: 88,
        touchAction: "none",
      }}
      className="select-none"
      {...handlers}
    >
      <button
        type="button"
        aria-label={launcherOpen ? "Minimize chat inbox" : `Open chat${totalUnread > 0 ? ` (${totalUnread} unread)` : ""}`}
        title={launcherOpen ? "Minimize chat" : "Messages"}
        style={{
          width: size,
          height: size,
          backgroundColor: resolved.accent,
          color: resolved.vars["--chat-on-accent"],
        }}
        className="relative w-full h-full rounded-full shadow-[0_8px_24px_rgba(15,23,42,0.28)] border border-white/25 flex items-center justify-center cursor-grab active:cursor-grabbing hover:scale-105 active:scale-95 transition-transform duration-150 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#8B7CFF]"
      >
        {launcherOpen ? (
          <X className="w-6 h-6" />
        ) : (
          /* Lightweight animated SVG message icon */
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`w-6 h-6 ${prefs.incomingAnimations ? "floating-launcher-icon" : ""}`}
            aria-hidden="true"
          >
            <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
            <circle cx="8.5" cy="12" r="0.9" fill="currentColor" stroke="none" />
            <circle cx="12" cy="12" r="0.9" fill="currentColor" stroke="none" />
            <circle cx="15.5" cy="12" r="0.9" fill="currentColor" stroke="none" />
          </svg>
        )}

        {totalUnread > 0 && !launcherOpen && (
          <span
            className={`absolute -top-1 -right-1 min-w-[20px] h-5 px-1.5 rounded-full bg-rose-500 text-white text-[10px] font-extrabold border-2 border-white dark:border-[#0B0D10] flex items-center justify-center shadow ${
              prefs.incomingAnimations ? "floating-badge-pop" : ""
            }`}
          >
            {totalUnread > 99 ? "99+" : totalUnread}
          </span>
        )}
      </button>
    </div>
  );
}
