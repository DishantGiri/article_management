"use client";

import React from "react";
import { Users } from "lucide-react";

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
 * Three animated Messenger-style bouncing typing dots.
 */
export function TypingDots({ size = "md", className = "" }: { size?: "xs" | "sm" | "md"; className?: string }) {
  const dotClass =
    size === "xs"
      ? "w-1 h-1"
      : size === "sm"
      ? "w-1.5 h-1.5"
      : "w-2 h-2";
  return (
    <span className={`inline-flex items-center gap-1 leading-none ${className}`} aria-hidden="true">
      <span className={`chat-typing-dot ${dotClass}`} />
      <span className={`chat-typing-dot ${dotClass}`} />
      <span className={`chat-typing-dot ${dotClass}`} />
    </span>
  );
}

/**
 * Messenger-style incoming typing bubble rendered inside the chat timeline.
 */
export function TypingBubble({
  typingUsers,
  isGroup = false,
}: {
  typingUsers: Array<{ userId: string; userName: string }>;
  isGroup?: boolean;
}) {
  if (!typingUsers.length) return null;
  const primary = typingUsers[0];
  const label =
    typingUsers.length === 1
      ? `${primary.userName} is typing`
      : typingUsers.length === 2
      ? `${typingUsers[0].userName} and ${typingUsers[1].userName} are typing`
      : `${primary.userName} and ${typingUsers.length - 1} others are typing`;

  return (
    <div
      className="flex flex-col items-start mt-2 animate-fadeIn"
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      {isGroup && (
        <span className="text-[10px] font-semibold text-slate-500 dark:text-[#A3ACB8] mb-0.5 ml-9">
          {typingUsers.length === 1 ? primary.userName : `${typingUsers.length} people`}
        </span>
      )}
      <div className="flex items-end gap-2">
        <div className="w-7 h-7 rounded-full bg-slate-200 dark:bg-[#1C222B] border border-slate-200 dark:border-[#2A313B] flex items-center justify-center text-[10px] font-bold text-slate-700 dark:text-[#F3F5F7] shrink-0">
          {getInitials(primary.userName)}
        </div>
        <div className="chat-message inline-flex items-center gap-2 py-2.5 px-3.5 min-h-[36px]">
          <TypingDots size="md" className="opacity-80" />
          <span className="sr-only">{label}</span>
        </div>
      </div>
    </div>
  );
}

/**
 * Avatar circle with live Messenger-style online/offline presence indicator dot.
 */
export function PresenceAvatar({
  name,
  isGroup = false,
  online,
  showOfflineDot = true,
  size = "md",
  image,
}: {
  name: string;
  isGroup?: boolean;
  online?: boolean;
  showOfflineDot?: boolean;
  size?: "sm" | "md" | "lg";
  image?: string | null;
}) {
  const sizeClass =
    size === "sm"
      ? "w-8 h-8 text-[10px]"
      : size === "lg"
      ? "w-11 h-11 text-xs"
      : "w-10 h-10 text-xs";
  const dotClass =
    size === "sm"
      ? "w-2.5 h-2.5"
      : "w-3 h-3";

  const showDot = !isGroup && (online || showOfflineDot);

  return (
    <div className={`relative shrink-0 ${sizeClass}`}>
      <div
        className={`${sizeClass} rounded-full bg-slate-100 dark:bg-[#1C222B] border border-slate-200 dark:border-[#2A313B] flex items-center justify-center font-bold text-slate-700 dark:text-[#F3F5F7] overflow-hidden`}
      >
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt={name} className="w-full h-full object-cover" />
        ) : isGroup ? (
          <Users className="w-4 h-4 text-[#6D8196] dark:text-[#8EAAC4]" />
        ) : (
          getInitials(name)
        )}
      </div>
      {showDot && (
        <span
          className={`absolute -bottom-0.5 -right-0.5 ${dotClass} rounded-full border-2 border-white dark:border-[#101318] ${
            online ? "bg-[#35C98A]" : "bg-slate-300 dark:bg-[#4B5563]"
          }`}
          title={online ? "Online" : "Offline"}
          aria-label={online ? "Online" : "Offline"}
        />
      )}
    </div>
  );
}
