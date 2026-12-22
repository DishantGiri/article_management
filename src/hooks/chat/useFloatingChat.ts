"use client";

import { useCallback, useEffect, useRef } from "react";
import { toast } from "react-hot-toast";
import { useSession } from "next-auth/react";
import { useChat } from "@/context/ChatContext";
import {
  DEFAULT_FLOATING_PREFS,
  useFloatingChatStore,
  type FloatingChatPreferences,
} from "@/lib/chat/floating-store";
import { useChatVisibility } from "./useChatVisibility";
import { useChatNotifications } from "./useChatNotifications";

/**
 * Coordinates the isolated Zustand floating chat store with the single shared
 * ChatContext / WebSocket connection — zero duplicate sockets, zero full-app rerenders.
 */
export function useFloatingChat() {
  const { data: session, status } = useSession();
  const userId = session?.user?.id ? String(session.user.id) : null;
  const { conversations, messagesByConv, totalUnread, saveAnimateWallpapers, animateWallpapers, prefersReducedMotion } =
    useChat();
  const visibility = useChatVisibility();
  const { notifyIncoming } = useChatNotifications();

  const hydratePrefs = useFloatingChatStore((s) => s.hydratePrefs);
  const updatePrefsStore = useFloatingChatStore((s) => s.updatePrefs);
  const hydratePositions = useFloatingChatStore((s) => s.hydratePositions);
  const resetOnLogout = useFloatingChatStore((s) => s.resetOnLogout);
  const openWindowStore = useFloatingChatStore((s) => s.openWindow);
  const prefs = useFloatingChatStore((s) => s.prefs);

  const prevUserRef = useRef<string | null>(null);
  const seenMsgIdsRef = useRef<Set<string>>(new Set());
  const initializedMsgsRef = useRef(false);

  // Hydrate device-specific positions once
  useEffect(() => {
    hydratePositions();
  }, [hydratePositions]);

  // Clear floating UI on account switch / sign-out
  useEffect(() => {
    if (prevUserRef.current && prevUserRef.current !== userId) {
      resetOnLogout();
      seenMsgIdsRef.current.clear();
      initializedMsgsRef.current = false;
    }
    prevUserRef.current = userId;
  }, [userId, resetOnLogout]);

  // Fetch personal floating chat preferences from DB via existing /api/chat/appearance
  useEffect(() => {
    if (status !== "authenticated" || !userId) return;
    let cancelled = false;
    fetch("/api/chat/appearance")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.floatingPrefs) {
          hydratePrefs(data.floatingPrefs);
        } else if (!cancelled) {
          hydratePrefs(DEFAULT_FLOATING_PREFS);
        }
      })
      .catch(() => {
        if (!cancelled) hydratePrefs(DEFAULT_FLOATING_PREFS);
      });
    return () => {
      cancelled = true;
    };
  }, [status, userId, hydratePrefs]);

  // Save floating chat preference changes back to DB
  const saveFloatingPrefs = useCallback(
    async (patch: Partial<FloatingChatPreferences>) => {
      const prev = useFloatingChatStore.getState().prefs;
      const merged = { ...prev, ...patch };
      updatePrefsStore(patch);
      // Mirror sounds preference to existing localStorage key used by ChatContext
      if (patch.soundsEnabled !== undefined && typeof window !== "undefined") {
        localStorage.setItem("notif_sound_enabled", patch.soundsEnabled ? "true" : "false");
      }
      try {
        const res = await fetch("/api/chat/appearance", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ scope: "floating", floatingPrefs: merged }),
        });
        if (!res.ok) throw new Error("Save failed");
      } catch {
        updatePrefsStore(prev);
        toast.error("Could not save floating chat setting");
      }
    },
    [updatePrefsStore]
  );

  // Watch newly arriving latest messages across conversations (reuses single ChatContext socket!)
  useEffect(() => {
    if (!userId || conversations.length === 0) return;

    // Seed existing latest messages on initial load so we never fire false notifications
    if (!initializedMsgsRef.current) {
      for (const c of conversations) {
        if (c.latestMessage?.id) seenMsgIdsRef.current.add(c.latestMessage.id);
      }
      initializedMsgsRef.current = true;
      return;
    }

    const { openWindows } = useFloatingChatStore.getState();

    for (const c of conversations) {
      const latest = c.latestMessage;
      if (!latest?.id || latest.unsentAt) continue;
      if (latest.decrypted?.systemEvent) continue;
      if (seenMsgIdsRef.current.has(latest.id)) continue;
      seenMsgIdsRef.current.add(latest.id);
      if (latest.senderId === userId) continue;

      const peer = c.type === "DIRECT" ? c.members.find((m) => m.userId !== userId) : null;
      const title = c.type === "GROUP" ? c.title || "Group Chat" : peer?.user?.name || "Direct Message";
      const isMentioned = Boolean(
        latest.decrypted?.mentions?.some((m) => m === userId || m === "everyone")
      );
      const isVisibleInWindow = openWindows.includes(c.id) && visibility.documentVisible;

      notifyIncoming({
        messageId: latest.id,
        conversationId: c.id,
        title,
        isGroup: c.type === "GROUP",
        image: peer?.user?.image,
        rawPreview: latest.decrypted?.text || latest.decrypted?.caption || undefined,
        isMuted: c.me.isMuted,
        isMentioned,
        isVisibleInWindow,
      });
    }
  }, [conversations, userId, visibility.documentVisible, notifyIncoming, messagesByConv]);

  // Auto-minimize inactive windows after 5 min idle if enabled
  useEffect(() => {
    if (!prefs.autoMinimizeInactive) return;
    const interval = setInterval(() => {
      const st = useFloatingChatStore.getState();
      const cutoff = Date.now() - 5 * 60 * 1000;
      for (const id of st.openWindows) {
        if ((st.lastActiveAt[id] || 0) < cutoff) {
          st.minimizeWindow(id);
        }
      }
    }, 30_000);
    return () => clearInterval(interval);
  }, [prefs.autoMinimizeInactive]);

  const openConversationFloating = useCallback(
    (convId: string) => {
      openWindowStore(convId, visibility.maxWindows);
    },
    [openWindowStore, visibility.maxWindows]
  );

  return {
    prefs,
    saveFloatingPrefs,
    animateWallpapers,
    saveAnimateWallpapers,
    prefersReducedMotion,
    visibility,
    totalUnread,
    openConversationFloating,
  };
}
