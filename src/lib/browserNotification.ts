"use client";

/**
 * Displays a native OS/browser notification with a guaranteed absolute URL
 * for the Article Flow logo so Linux/Brave/Chrome/Android notification daemons
 * always render the icon reliably.
 * Prefers Service Worker `showNotification` when registered, with fallback to `new Notification`.
 */
export function showAppNotification(
  title: string,
  options?: {
    body?: string;
    tag?: string;
    url?: string;
  }
) {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;

  const origin = window.location.origin;
  const iconUrl = `${origin}/icon-192.png`;
  const notifOptions: NotificationOptions = {
    body: options?.body,
    icon: iconUrl,
    badge: iconUrl,
    tag: options?.tag,
    data: options?.url ? { url: options.url } : undefined,
  };

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker
      .getRegistration()
      .then((reg) => {
        if (reg && typeof reg.showNotification === "function") {
          return reg.showNotification(title, notifOptions);
        }
        new Notification(title, notifOptions);
      })
      .catch(() => {
        try {
          new Notification(title, notifOptions);
        } catch {
          // Ignore restricted environments
        }
      });
    return;
  }

  try {
    new Notification(title, notifOptions);
  } catch {
    // Ignore restricted environments
  }
}
