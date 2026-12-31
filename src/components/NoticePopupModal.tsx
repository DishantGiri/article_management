"use client";

import { useEffect, useState, useCallback } from "react";
import { useSession } from "next-auth/react";
import { isUserTargeted } from "@/lib/noticeUtils";
import { NoticeItem, mergeNoticeQueue } from "@/lib/noticeBoard";
import NoticeReader from "@/components/notices/NoticeReader";

export default function NoticePopupModal() {
  const { data: session, status } = useSession();
  const [queue, setQueue] = useState<NoticeItem[]>([]);
  const [composerOpen, setComposerOpen] = useState(false);

  const userId = session?.user?.id ? String(session.user.id) : undefined;
  const userRole = session?.user?.role;

  // Clear queue immediately on logout or identity change so restricted content never leaks
  const [activeUserId, setActiveUserId] = useState<string | undefined>(userId);
  if (activeUserId !== userId) {
    setActiveUserId(userId);
    setQueue([]);
  }

  const currentNotice =
    status === "authenticated" && !composerOpen ? (queue[0] ?? null) : null;

  const fetchPending = useCallback(async () => {
    if (status !== "authenticated" || !userId) return;
    try {
      const res = await fetch("/api/notices/pending", { cache: "no-store" });
      if (!res.ok) return;
      const data: NoticeItem[] = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        setQueue((prev) => mergeNoticeQueue(prev, data, "append"));
      }
    } catch (e) {
      console.error("Failed to fetch pending notices:", e);
    }
  }, [status, userId]);

  // Fetch pending notices on auth & on network reconnect
  useEffect(() => {
    if (status !== "authenticated") return;
    let cancelled = false;
    fetch("/api/notices/pending", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : []))
      .then((data: NoticeItem[]) => {
        if (!cancelled && Array.isArray(data) && data.length > 0) {
          setQueue((prev) => mergeNoticeQueue(prev, data, "append"));
        }
      })
      .catch((e) => console.error("Failed to fetch pending notices:", e));

    const handleOnline = () => {
      void fetchPending();
    };
    window.addEventListener("online", handleOnline);
    return () => {
      cancelled = true;
      window.removeEventListener("online", handleOnline);
    };
  }, [status, fetchPending]);

  // Avoid interrupting an active composer draft
  useEffect(() => {
    const handleComposerState = (e: Event) => {
      const detail = (e as CustomEvent<{ open?: boolean }>).detail;
      setComposerOpen(Boolean(detail?.open));
    };
    window.addEventListener("notice-composer-state", handleComposerState);
    return () => window.removeEventListener("notice-composer-state", handleComposerState);
  }, []);

  // Listen for real-time NOTICE_PUBLISHED WebSocket events
  useEffect(() => {
    if (status !== "authenticated") return;
    const handleWsNotice = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (detail && detail.type === "NOTICE_PUBLISHED" && detail.data) {
        const targetRolesRaw = detail.data.targetRoles || detail.data.targetRole || "ALL";
        if (!isUserTargeted(targetRolesRaw, userRole)) {
          return;
        }

        const notice: NoticeItem = {
          id: detail.data.id,
          title: detail.data.title,
          content: detail.data.content,
          category: detail.data.category,
          targetRoles: targetRolesRaw,
          createdAt: detail.data.createdAt,
          createdBy: detail.data.createdBy,
          isRead: false,
        };

        setQueue((prev) => mergeNoticeQueue(prev, [notice], "prepend"));
      }
    };

    window.addEventListener("notice-published", handleWsNotice);
    return () => window.removeEventListener("notice-published", handleWsNotice);
  }, [status, userRole]);

  // Sync acknowledgments across tabs and from the Notice Board page
  useEffect(() => {
    const removeAcked = (noticeId: string) => {
      setQueue((prev) => prev.filter((n) => n.id !== noticeId));
    };

    const handleLocalAck = (event: Event) => {
      const noticeId = (event as CustomEvent<{ noticeId?: string }>).detail?.noticeId;
      if (noticeId) removeAcked(noticeId);
    };
    window.addEventListener("notice-acknowledged", handleLocalAck);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel("notice-board-sync");
      channel.onmessage = (msg) => {
        if (msg.data?.type === "NOTICE_ACKED" && msg.data.noticeId) {
          removeAcked(msg.data.noticeId);
        }
      };
    }

    return () => {
      window.removeEventListener("notice-acknowledged", handleLocalAck);
      channel?.close();
    };
  }, []);

  const handleAcknowledge = useCallback(async (): Promise<boolean> => {
    if (!currentNotice) return false;
    const targetId = currentNotice.id;
    try {
      const res = await fetch(`/api/notices/${targetId}/ack`, {
        method: "POST",
      });
      if (!res.ok) return false;

      window.dispatchEvent(
        new CustomEvent("notice-acknowledged", { detail: { noticeId: targetId } })
      );

      if (typeof BroadcastChannel !== "undefined") {
        const ch = new BroadcastChannel("notice-board-sync");
        ch.postMessage({ type: "NOTICE_ACKED", noticeId: targetId });
        ch.close();
      }

      // Allow ~450ms for the animated green check before advancing the queue
      setTimeout(() => {
        setQueue((prev) => prev.filter((n) => n.id !== targetId));
      }, 450);

      return true;
    } catch {
      return false;
    }
  }, [currentNotice]);

  return (
    <NoticeReader
      isOpen={Boolean(currentNotice) && !composerOpen && status === "authenticated"}
      notice={currentNotice}
      mode="popup"
      allowDismiss={false}
      queuePosition={1}
      queueTotal={queue.length}
      onAcknowledge={handleAcknowledge}
    />
  );
}
