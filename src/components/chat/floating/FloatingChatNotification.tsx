"use client";

import React, { useEffect } from "react";
import { X } from "lucide-react";
import { useFloatingChatStore } from "@/lib/chat/floating-store";
import { PresenceAvatar } from "@/components/chat/TypingIndicator";

interface FloatingChatNotificationProps {
  onOpenConversation: (convId: string) => void;
}

/**
 * Temporary non-focus-stealing notification card honoring privacy-first message preview settings
 * and Do Not Disturb mode. Auto-dismisses after 5 seconds.
 */
export default function FloatingChatNotification({ onOpenConversation }: FloatingChatNotificationProps) {
  const toasts = useFloatingChatStore((s) => s.previewToasts);
  const dismiss = useFloatingChatStore((s) => s.dismissPreviewToast);

  useEffect(() => {
    if (toasts.length === 0) return;
    const timers = toasts.map((t) =>
      setTimeout(() => {
        dismiss(t.id);
      }, 5000)
    );
    return () => timers.forEach(clearTimeout);
  }, [toasts, dismiss]);

  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-24 right-4 sm:right-24 z-[92] flex flex-col gap-2 max-w-[290px] w-[calc(100vw-2rem)] sm:w-auto pointer-events-none"
      aria-live="polite"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className="floating-win-open pointer-events-auto flex items-center gap-2.5 px-3 py-2.5 rounded-2xl bg-white dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] shadow-2xl cursor-pointer hover:border-[#8B7CFF]/60 transition"
          onClick={() => {
            dismiss(t.id);
            onOpenConversation(t.conversationId);
          }}
        >
          <div className="relative shrink-0">
            <PresenceAvatar name={t.title} isGroup={t.isGroup} online={true} image={t.image} size="sm" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icon-192.png"
              alt="Article Flow"
              className="w-3.5 h-3.5 rounded-full object-cover ring-1 ring-white dark:ring-[#15191F] absolute -bottom-0.5 -right-0.5 bg-black"
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-slate-900 dark:text-[#F3F5F7] truncate">{t.title}</p>
            <p className="text-[11px] text-slate-500 dark:text-[#A3ACB8] truncate">{t.text}</p>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              dismiss(t.id);
            }}
            className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-[#1C222B] text-slate-400 cursor-pointer shrink-0"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
