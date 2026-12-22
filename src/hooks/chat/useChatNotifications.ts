"use client";

import { useCallback, useEffect, useRef } from "react";
import { useFloatingChatStore } from "@/lib/chat/floating-store";

const CHANNEL_NAME = "article_mgmt_chat_notifs_v1";

/**
 * Smart floating chat notification helper:
 * - Cross-tab deduplication via BroadcastChannel so multiple open tabs never double-notify.
 * - Respects Do Not Disturb, muted conversations, and privacy-first preview masking.
 * - Optional native browser notification when permitted and tab is hidden.
 */
export function useChatNotifications() {
  const seenIdsRef = useRef<Set<string>>(new Set());
  const channelRef = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return;
    const ch = new BroadcastChannel(CHANNEL_NAME);
    channelRef.current = ch;
    ch.onmessage = (ev) => {
      const id = ev?.data?.notifId;
      if (typeof id === "string") seenIdsRef.current.add(id);
    };
    return () => {
      ch.close();
      channelRef.current = null;
    };
  }, []);

  const notifyIncoming = useCallback(
    (payload: {
      messageId: string;
      conversationId: string;
      title: string;
      image?: string | null;
      isGroup?: boolean;
      rawPreview?: string;
      isMuted?: boolean;
      isMentioned?: boolean;
      isVisibleInWindow: boolean;
    }) => {
      const { prefs, pushPreviewToast, pulseConversation, ensureHeadForIncoming } =
        useFloatingChatStore.getState();

      if (!prefs.enabled) return;
      if (seenIdsRef.current.has(payload.messageId)) return;
      seenIdsRef.current.add(payload.messageId);
      if (seenIdsRef.current.size > 200) {
        const first = seenIdsRef.current.values().next().value;
        if (first) seenIdsRef.current.delete(first);
      }
      channelRef.current?.postMessage({ notifId: payload.messageId });

      // Never auto-open a chat window on incoming message; only float a head if enabled
      const maxHeads = typeof window !== "undefined" && window.innerWidth < 768 ? 3 : 4;
      if (!payload.isVisibleInWindow && prefs.chatHeadsEnabled && (!payload.isMuted || payload.isMentioned)) {
        ensureHeadForIncoming(payload.conversationId, maxHeads);
      }

      if (prefs.doNotDisturb && !payload.isMentioned) return;
      if (payload.isMuted && !payload.isMentioned) return;

      if (!payload.isVisibleInWindow) {
        pulseConversation(payload.conversationId);
        // Privacy-first: hide message text unless user explicitly enabled previews
        const bodyText = prefs.previewsEnabled
          ? payload.rawPreview || "New message"
          : payload.isMentioned
          ? "Mentioned you in a message"
          : "New message";

        pushPreviewToast({
          id: payload.messageId,
          conversationId: payload.conversationId,
          title: payload.title,
          isGroup: payload.isGroup,
          image: payload.image,
          text: bodyText,
          createdAt: Date.now(),
        });

        // Browser notification when tab is hidden and permission granted
        if (
          typeof document !== "undefined" &&
          document.visibilityState !== "visible" &&
          typeof window !== "undefined" &&
          "Notification" in window &&
          Notification.permission === "granted"
        ) {
          try {
            new Notification(payload.title, {
              body: bodyText,
              icon: "/icon-192.png",
              badge: "/icon-192.png",
              tag: `chat-${payload.conversationId}`,
            });
          } catch {
            // Ignore restricted environments
          }
        }
      }
    },
    []
  );

  return { notifyIncoming };
}
