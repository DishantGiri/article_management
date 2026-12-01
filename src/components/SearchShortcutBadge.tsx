"use client";

import React, { useSyncExternalStore } from "react";

const emptySubscribe = () => () => {};

function getClientShortcutLabel(): string {
  if (typeof navigator === "undefined") return "Ctrl+K";
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  const platform = (
    nav.userAgentData?.platform ||
    navigator.platform ||
    navigator.userAgent ||
    ""
  ).toLowerCase();
  return /mac|iphone|ipad|ipod/.test(platform) ? "⌘K" : "Ctrl+K";
}

/**
 * Returns true if the keyboard event matches the direct-search shortcut
 * (Ctrl + K or Windows/Cmd + K) without Shift or Alt modifiers.
 */
export function matchesSearchShortcut(e: KeyboardEvent): boolean {
  return (
    (e.ctrlKey || e.metaKey) &&
    !e.altKey &&
    !e.shiftKey &&
    (e.key?.toLowerCase() === "k" || e.code === "KeyK")
  );
}

/**
 * Returns the platform-appropriate shortcut label ("⌘K" on Apple devices,
 * "Ctrl+K" on Windows/Linux) in an SSR-safe manner.
 */
export function useSearchShortcutLabel(): string {
  return useSyncExternalStore(emptySubscribe, getClientShortcutLabel, () => "Ctrl+K");
}

interface SearchShortcutBadgeProps {
  className?: string;
}

/**
 * Subtle keyboard shortcut pill displayed inside empty search inputs on sm+ screens.
 */
export function SearchShortcutBadge({ className = "" }: SearchShortcutBadgeProps) {
  const shortcutLabel = useSearchShortcutLabel();

  return (
    <kbd
      aria-hidden="true"
      className={`hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono font-semibold leading-none text-slate-400 dark:text-slate-500 bg-white/85 dark:bg-slate-900/85 border border-slate-200/80 dark:border-slate-700/80 rounded-md pointer-events-none select-none shadow-2xs ${className}`}
    >
      {shortcutLabel}
    </kbd>
  );
}
