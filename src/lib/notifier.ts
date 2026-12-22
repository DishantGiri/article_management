export async function sendRealtimeNotification(
  recipientId: string,
  notification: {
    id: string;
    message: string;
    type: string;
    createdAt: Date;
    senderId?: string | null;
    silent?: boolean;
    data?: unknown;
  }
) {
  // Always call /notify on localhost directly - never through the public domain/Nginx.
  // Fire-and-forget with a short timeout so API responses are never blocked.
  const baseUrl = (
    process.env.INTERNAL_SERVER_URL ||
    `http://localhost:${process.env.PORT || "3022"}`
  ).replace(/\/$/, "");
  const secret = process.env.NEXTAUTH_SECRET;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1500);

  fetch(`${baseUrl}/notify`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${secret}`,
    },
    signal: controller.signal,
    body: JSON.stringify({
      recipientId,
      senderId: notification.senderId,
      id: notification.id,
      message: notification.message,
      type: notification.type,
      createdAt: notification.createdAt,
      ...(notification.silent !== undefined ? { silent: notification.silent } : {}),
      ...(notification.data !== undefined ? { data: notification.data } : {}),
    }),
  })
    .catch((err) => {
      console.error("Failed to forward notification to WebSocket server:", err);
    })
    .finally(() => clearTimeout(timeout));
}

export async function broadcastRealtimeNotification(
  notification: {
    id?: string;
    message?: string;
    type: string;
    createdAt?: Date;
    senderId?: string | null;
    silent?: boolean;
    data?: unknown;
  }
) {
  // Always call /notify on localhost directly - never through the public domain/Nginx.
  // Fire-and-forget with a short timeout so API responses are never blocked.
  const baseUrl = (
    process.env.INTERNAL_SERVER_URL ||
    `http://localhost:${process.env.PORT || "3022"}`
  ).replace(/\/$/, "");
  const secret = process.env.NEXTAUTH_SECRET;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1500);

  fetch(`${baseUrl}/notify`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${secret}`,
    },
    signal: controller.signal,
    body: JSON.stringify({
      broadcast: true,
      senderId: notification.senderId ?? null,
      id: notification.id,
      message: notification.message ?? "",
      type: notification.type,
      silent: notification.silent ?? false,
      createdAt: notification.createdAt || new Date(),
      data: notification.data,
    }),
  })
    .catch((err) => {
      console.error("Failed to broadcast notification to WebSocket server:", err);
    })
    .finally(() => clearTimeout(timeout));
}

/**
 * Broadcasts a silent state-sync event to all connected WebSocket clients so
 * active views refresh status/rows immediately without showing toast popups or playing sounds.
 */
export async function broadcastRealtimeEvent(event: {
  id?: string;
  type:
    | "ARTICLE_STATUS_UPDATED"
    | "LINK_STATUS_UPDATED"
    | "PRODUCT_UPDATED"
    | string;
  senderId?: string | null;
  data?: unknown;
}) {
  return broadcastRealtimeNotification({
    id: event.id,
    type: event.type,
    senderId: event.senderId ?? null,
    message: "",
    silent: true,
    data: event.data,
  });
}
