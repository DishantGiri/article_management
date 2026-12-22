"use client";

import React, { useMemo } from "react";
import { X } from "lucide-react";
import { useChat } from "@/context/ChatContext";
import { BUBBLE_SIZE_PX, useFloatingChatStore } from "@/lib/chat/floating-store";
import { getDefaultLauncherCoords, clampBubblePosition } from "@/hooks/chat/useChatPosition";
import FloatingChatHead from "./FloatingChatHead";

interface FloatingChatStackProps {
  meId: string;
  viewportWidth: number;
  viewportHeight: number;
  maxHeads: number;
  onOpenConversation: (convId: string) => void;
}

/**
 * Displays up to 4 circular chat heads on desktop (3 on mobile) stacked neatly above the
 * floating launcher bubble, grouping any extra conversations into a `+N` overflow bubble.
 */
export default function FloatingChatStack({
  meId,
  viewportWidth,
  viewportHeight,
  maxHeads,
  onOpenConversation,
}: FloatingChatStackProps) {
  const { conversations, isUserOnline } = useChat();
  const prefs = useFloatingChatStore((s) => s.prefs);
  const minimizedHeads = useFloatingChatStore((s) => s.minimizedHeads);
  const launcherPos = useFloatingChatStore((s) => s.launcherPos);
  const headPositions = useFloatingChatStore((s) => s.headPositions);
  const overflowOpen = useFloatingChatStore((s) => s.overflowOpen);
  const setOverflowOpen = useFloatingChatStore((s) => s.setOverflowOpen);
  const closeHead = useFloatingChatStore((s) => s.closeHead);

  const launcherSize = BUBBLE_SIZE_PX[prefs.bubbleSize] || 56;
  const headSize = Math.max(44, launcherSize - 6);
  const launcherCoords = useMemo(
    () =>
      getDefaultLauncherCoords(
        prefs.positionPreset,
        launcherPos,
        launcherSize,
        viewportWidth,
        viewportHeight,
        prefs.edgeSnapping
      ),
    [prefs.positionPreset, launcherPos, launcherSize, viewportWidth, viewportHeight, prefs.edgeSnapping]
  );

  const convMap = useMemo(() => new Map(conversations.map((c) => [c.id, c])), [conversations]);
  const validIds = useMemo(
    () => minimizedHeads.filter((id) => convMap.has(id)),
    [minimizedHeads, convMap]
  );

  if (!prefs.enabled || !prefs.chatHeadsEnabled || validIds.length === 0) return null;

  const visibleIds = validIds.slice(0, maxHeads);
  const overflowIds = validIds.slice(maxHeads);
  const gap = 10;

  const overflowY = Math.max(72, launcherCoords.y - (visibleIds.length + 1) * (headSize + gap) - 4);
  const overflowX =
    launcherCoords.edge === "left"
      ? launcherCoords.x + (launcherSize - headSize) / 2
      : launcherCoords.x + (launcherSize - headSize) / 2;

  return (
    <>
      {visibleIds.map((id, idx) => {
        const conv = convMap.get(id)!;
        const peer = conv.type === "DIRECT" ? conv.members.find((m) => m.userId !== meId) : null;
        const online = peer ? isUserOnline(peer.userId) : false;

        const custom = headPositions[id];
        const stackY = launcherCoords.y - (idx + 1) * (headSize + gap) - 4;
        const stackX = launcherCoords.x + (launcherSize - headSize) / 2;
        const pos = custom
          ? clampBubblePosition(custom.x, custom.y, headSize, viewportWidth, viewportHeight)
          : clampBubblePosition(stackX, stackY, headSize, viewportWidth, viewportHeight);

        return (
          <FloatingChatHead
            key={id}
            conversation={conv}
            meId={meId}
            online={online}
            position={pos}
            size={headSize}
            onOpen={onOpenConversation}
            onClose={closeHead}
          />
        );
      })}

      {/* +N Overflow Bubble */}
      {overflowIds.length > 0 && (
        <div
          style={{
            position: "fixed",
            left: 0,
            top: 0,
            transform: `translate3d(${Math.round(overflowX)}px, ${Math.round(overflowY)}px, 0)`,
            zIndex: 87,
          }}
        >
          <button
            type="button"
            onClick={() => setOverflowOpen(!overflowOpen)}
            style={{ width: headSize, height: headSize }}
            className="rounded-full bg-[#1C222B] text-[#F3F5F7] border-2 border-white dark:border-[#2A313B] shadow-xl text-xs font-extrabold flex items-center justify-center hover:scale-105 transition cursor-pointer"
            aria-label={`${overflowIds.length} more minimized conversations`}
          >
            +{overflowIds.length}
          </button>

          {overflowOpen && (
            <div
              className={`absolute bottom-0 ${
                launcherCoords.edge === "left" ? "left-full ml-2.5" : "right-full mr-2.5"
              } w-60 rounded-2xl bg-white dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] shadow-2xl p-2 space-y-1`}
            >
              <div className="px-2 py-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <span>More chats</span>
                <button
                  type="button"
                  onClick={() => setOverflowOpen(false)}
                  className="p-0.5 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
              {overflowIds.map((id) => {
                const c = convMap.get(id)!;
                const title =
                  c.type === "GROUP"
                    ? c.title || "Group Chat"
                    : c.members.find((m) => m.userId !== meId)?.user?.name || "Chat";
                return (
                  <div
                    key={id}
                    className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-[#1C222B] text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenConversation(id)}
                      className="flex-1 text-left truncate font-semibold text-slate-900 dark:text-[#F3F5F7] cursor-pointer"
                    >
                      {title}
                    </button>
                    {c.unreadCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[9.5px] font-bold">
                        {c.unreadCount}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => closeHead(id)}
                      className="p-0.5 text-slate-400 hover:text-rose-500 cursor-pointer"
                      aria-label={`Close ${title}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </>
  );
}
