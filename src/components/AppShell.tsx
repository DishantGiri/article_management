"use client";

import React, { useCallback, useState, useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import { usePathname } from "next/navigation";
import Sidebar from "@/components/Sidebar";
import GlobalSearchShortcut from "@/components/GlobalSearchShortcut";
import { useChat } from "@/context/ChatContext";
import type { Session } from "next-auth";

interface AppShellProps {
  children: React.ReactNode;
  initialSession?: Session | null;
}

export default function AppShell({ children, initialSession }: AppShellProps) {
  const { data: session, status } = useSession();
  const pathname = usePathname();
  const { isOpen: isChatOpen, isMinimized: isChatMinimized, activeConversationId } = useChat();
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const manualCollapsedRef = useRef<boolean>(false);
  const isMessagesRoute = Boolean(pathname?.startsWith("/messages"));
  const isChatViewActive = isMessagesRoute || (isChatOpen && !isChatMinimized);
  const isMobileFullScreenChat = isMessagesRoute && Boolean(activeConversationId);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("sidebar_collapsed") === "true";
      manualCollapsedRef.current = saved;
      setIsSidebarCollapsed(saved);
    } catch {
      // ignore storage access issues
    }
  }, []);

  // Auto-minimize sidebar when chat (/messages or chat panel) is open; restore when switching to another tab
  useEffect(() => {
    if (isChatViewActive) {
      setIsSidebarCollapsed(true);
    } else {
      setIsSidebarCollapsed(manualCollapsedRef.current);
    }
  }, [isChatViewActive]);

  const handleToggleSidebarCollapsed = useCallback(() => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      if (!isChatViewActive) {
        manualCollapsedRef.current = next;
        try {
          localStorage.setItem("sidebar_collapsed", String(next));
        } catch {
          // ignore storage access issues
        }
      }
      return next;
    });
  }, [isChatViewActive]);

  // Active session preferring client state, falling back to initial SSR session
  const currentSession = session || initialSession;

  // Never display the sidebar on authentication pages
  const isAuthRoute =
    pathname?.startsWith("/auth/") ||
    pathname === "/auth/signin" ||
    pathname === "/auth/pending";

  // Display sidebar on all application pages when authenticated or loading with existing session
  const isApprovedUser = currentSession?.user?.approved !== false;
  const showSidebar =
    !isAuthRoute &&
    (status === "authenticated" ||
      (status === "loading" && isApprovedUser) ||
      Boolean(currentSession?.user));

  return (
    <div
      className={isAuthRoute ? "min-h-screen" : "flex h-full min-h-screen"}
      suppressHydrationWarning
    >
      {showSidebar && <GlobalSearchShortcut />}
      {showSidebar && (
        <Sidebar
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={handleToggleSidebarCollapsed}
        />
      )}
      <main
        className={`flex-1 min-w-0 transition-[margin-left] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isAuthRoute
            ? "min-h-screen"
            : isMessagesRoute
            ? "h-[var(--chat-vv-height,100dvh)] overflow-hidden"
            : "min-h-screen overflow-y-auto overflow-x-clip"
        } ${
          showSidebar
            ? isSidebarCollapsed
              ? `${isMobileFullScreenChat ? "pt-0" : "pt-16"} lg:pt-0 ml-0 lg:ml-20`
              : `${isMobileFullScreenChat ? "pt-0" : "pt-16"} lg:pt-0 ml-0 lg:ml-64`
            : ""
        }`}
        suppressHydrationWarning
      >
        {children}
      </main>
    </div>
  );
}
