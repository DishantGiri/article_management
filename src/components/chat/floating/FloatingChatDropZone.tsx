"use client";

import React from "react";
import { X } from "lucide-react";
import { useFloatingChatStore } from "@/lib/chat/floating-store";

/**
 * Magnetic bottom-center close target revealed while dragging a floating chat head or launcher.
 * Dropping a chat head onto it closes that floating bubble without deleting message history.
 */
export default function FloatingChatDropZone() {
  const draggingTarget = useFloatingChatStore((s) => s.draggingTarget);
  const isOverDropZone = useFloatingChatStore((s) => s.isOverDropZone);

  // Show close target only when dragging an individual conversation chat head
  const show = Boolean(draggingTarget && draggingTarget !== "launcher");
  if (!show) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[110] flex flex-col items-center gap-1.5 pointer-events-none select-none transition-transform duration-150"
      style={{
        transform: `translate(-50%, 0) scale(${isOverDropZone ? 1.15 : 1})`,
      }}
    >
      <div
        className={`w-14 h-14 rounded-full flex items-center justify-center border-2 shadow-2xl transition-colors duration-150 ${
          isOverDropZone
            ? "bg-rose-500 border-white text-white"
            : "bg-slate-900/85 border-white/50 text-white"
        }`}
      >
        <X className="w-6 h-6" />
      </div>
      <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-900/85 text-white shadow">
        {isOverDropZone ? "Release to close" : "Drag here to close"}
      </span>
    </div>
  );
}
