"use client";

import { useEffect, useRef } from "react";
import { clearClientApiCache } from "@/lib/clientFetchCache";

export interface RealtimePayloadData {
  id?: string;
  productId?: string;
  productIds?: string[];
  status?: string;
  articleLink?: string;
  writer?: { id: string; name: string };
  priority?: "LOW" | "MEDIUM" | "HIGH";
  action?: string;
  [key: string]: unknown;
}

export interface RealtimeMessage {
  id?: string;
  senderId?: string | null;
  type?: string;
  message?: string;
  silent?: boolean;
  createdAt?: string;
  data?: RealtimePayloadData;
}

export const WORKFLOW_STATUS_EVENTS = [
  "ARTICLE_STATUS_UPDATED",
  "LINK_STATUS_UPDATED",
  "LINK_ISSUE",
  "PRODUCT_UPDATED",
  "PRODUCT_ADDED",
  "COMMISSION_UPDATED",
] as const;

/**
 * Subscribes to Sidebar's shared WebSocket `live-notification` custom event bus
 * so status and workflow updates reflect live across open tabs without page reloads.
 */
export function useRealtimeSync(
  onEvent: (msg: RealtimeMessage) => void,
  options?: {
    types?: readonly string[];
    debounceMs?: number;
  }
) {
  const callbackRef = useRef(onEvent);
  useEffect(() => {
    callbackRef.current = onEvent;
  }, [onEvent]);

  const typesKey = options?.types ? options.types.join(",") : WORKFLOW_STATUS_EVENTS.join(",");
  const debounceMs = options?.debounceMs ?? 200;

  useEffect(() => {
    const allowedTypes = new Set(typesKey.split(",").filter(Boolean));
    let timer: ReturnType<typeof setTimeout> | null = null;
    let latestMsg: RealtimeMessage | null = null;

    const handleLiveNotification = (e: Event) => {
      const msg = (e as CustomEvent<RealtimeMessage>).detail;
      if (!msg?.type || !allowedTypes.has(msg.type)) return;

      clearClientApiCache();
      latestMsg = msg;

      if (debounceMs <= 0) {
        callbackRef.current(msg);
        return;
      }

      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        if (latestMsg) {
          callbackRef.current(latestMsg);
        }
      }, debounceMs);
    };

    window.addEventListener("live-notification", handleLiveNotification);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("live-notification", handleLiveNotification);
    };
  }, [typesKey, debounceMs]);
}
