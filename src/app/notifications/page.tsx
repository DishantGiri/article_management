"use client";

import { useEffect, useState, useMemo } from "react";
import {
  Bell,
  Check,
  CheckCircle2,
  Package,
  AlertTriangle,
  Eye,
  FileText,
  Star,
  ChevronDown,
  Calendar,
  ArrowUpRight,
  RefreshCw,
} from "lucide-react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { getNotificationTargetUrl } from "@/lib/notificationRouting";

interface Notification {
  id: string;
  recipientId: string;
  senderId: string;
  type: string;
  message: string;
  isRead: boolean;
  createdAt: string;
  sender: {
    name: string;
  };
}

export default function NotificationsPage() {
  const router = useRouter();
  const { data: session } = useSession();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [marking, setMarking] = useState(false);
  const [visibleCount, setVisibleCount] = useState(20);
  const [filterType, setFilterType] = useState<"ALL" | "UNREAD">("ALL");

  const currentUserId = session?.user?.id ? String(session.user.id) : null;

  const fetchNotifications = async () => {
    if (!currentUserId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/notifications?userId=${currentUserId}`);
      if (!res.ok) {
        throw new Error("Failed to load notifications");
      }
      const data = await res.json();
      setNotifications(Array.isArray(data) ? data : []);
    } catch (err: any) {
      console.error("Failed to fetch notifications:", err);
      setError(err?.message || "Unable to load notifications right now.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (currentUserId) {
      fetchNotifications();
    }
  }, [currentUserId]);

  const markAllAsRead = async () => {
    if (!currentUserId || marking) return;
    setMarking(true);
    try {
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: currentUserId }),
      });
      if (res.ok) {
        setNotifications((prev) =>
          prev.map((n) => ({ ...n, isRead: true }))
        );
        window.dispatchEvent(new CustomEvent("notifications-marked-read"));
      }
    } catch (error) {
      console.error("Failed to mark notifications as read:", error);
    } finally {
      setMarking(false);
    }
  };

  const handleNotificationClick = (notification: Notification) => {
    // Optimistically mark as read in local state immediately
    if (!notification.isRead) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === notification.id ? { ...n, isRead: true } : n))
      );
      window.dispatchEvent(new CustomEvent("notifications-updated"));

      fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notificationId: notification.id }),
      }).catch((err) => {
        console.error("Failed to mark single notification as read:", err);
      });
    }
  };

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const filteredNotifications = useMemo(() => {
    if (filterType === "UNREAD") {
      return notifications.filter((n) => !n.isRead);
    }
    return notifications;
  }, [notifications, filterType]);

  const displayedNotifications = useMemo(() => {
    return filteredNotifications.slice(0, visibleCount);
  }, [filteredNotifications, visibleCount]);

  const hasMore = visibleCount < filteredNotifications.length;

  const handleSeeMore = () => {
    setVisibleCount((prev) => prev + 20);
  };

  const groupedNotifications = useMemo(() => {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const yesterdayStart = todayStart - 86400000;

    const groups: { label: "Today" | "Yesterday" | "Earlier"; items: Notification[] }[] = [
      { label: "Today", items: [] },
      { label: "Yesterday", items: [] },
      { label: "Earlier", items: [] },
    ];

    for (const item of displayedNotifications) {
      const ts = new Date(item.createdAt).getTime();
      if (ts >= todayStart) groups[0].items.push(item);
      else if (ts >= yesterdayStart) groups[1].items.push(item);
      else groups[2].items.push(item);
    }

    return groups.filter((g) => g.items.length > 0);
  }, [displayedNotifications]);

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto min-h-screen bg-[#FAF9F5] dark:bg-[#0B0D10] text-[#4A4A4A] dark:text-[#F3F5F7] space-y-6" suppressHydrationWarning>
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4" suppressHydrationWarning>
        <div className="flex items-center gap-3.5" suppressHydrationWarning>
          <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#15191F] border border-slate-200/80 dark:border-[#2A313B] flex items-center justify-center text-[#6D8196] dark:text-[#8EAAC4] shadow-2xs shrink-0">
            <Bell className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-bold text-[#4A4A4A] dark:text-[#F3F5F7] tracking-tight">
                Notifications
              </h1>
              {unreadCount > 0 && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#6D8196]/15 dark:bg-[#8B7CFF]/15 text-[#3D4F61] dark:text-[#A7BED3] border border-[#6D8196]/30 dark:border-[#8B7CFF]/30">
                  {unreadCount} unread
                </span>
              )}
            </div>
            <p className="text-xs text-[#737373] dark:text-[#77818E] mt-0.5 font-medium flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#6D8196] dark:text-[#8EAAC4]" />
              <span>Past 1 Month Activity &bull; {notifications.length} total</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Segmented Filter Control */}
          <div className="inline-flex bg-white dark:bg-[#15191F] rounded-xl p-1 border border-slate-200/80 dark:border-[#2A313B] shadow-2xs">
            <button
              onClick={() => { setFilterType("ALL"); setVisibleCount(20); }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B7CFF]/60 ${
                filterType === "ALL"
                  ? "bg-[#6D8196] dark:bg-[#1C222B] text-white dark:text-[#F3F5F7] shadow-2xs"
                  : "text-[#737373] dark:text-[#A3ACB8] hover:text-[#4A4A4A] dark:hover:text-[#F3F5F7]"
              }`}
            >
              All ({notifications.length})
            </button>
            <button
              onClick={() => { setFilterType("UNREAD"); setVisibleCount(20); }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B7CFF]/60 ${
                filterType === "UNREAD"
                  ? "bg-[#6D8196] dark:bg-[#1C222B] text-white dark:text-[#F3F5F7] shadow-2xs"
                  : "text-[#737373] dark:text-[#A3ACB8] hover:text-[#4A4A4A] dark:hover:text-[#F3F5F7]"
              }`}
            >
              <span>Unread</span>
              {unreadCount > 0 && (
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${filterType === "UNREAD" ? "bg-white/20 text-white dark:text-[#F3F5F7]" : "bg-[#6D8196]/15 dark:bg-[#1C222B] text-[#3D4F61] dark:text-[#A3ACB8]"}`}>
                  {unreadCount}
                </span>
              )}
            </button>
          </div>

          {unreadCount > 0 && (
            <button
              onClick={markAllAsRead}
              disabled={marking}
              className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] hover:border-[#6D8196] dark:hover:border-[#8EAAC4] text-xs font-semibold text-[#6D8196] dark:text-[#8EAAC4] hover:text-[#4A4A4A] dark:hover:text-[#F3F5F7] transition-all shadow-2xs flex items-center gap-1.5 disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B7CFF]/60"
            >
              <Check className="w-3.5 h-3.5" />
              {marking ? "Marking..." : "Mark all read"}
            </button>
          )}
        </div>
      </div>

      {/* Notifications List */}
      <div suppressHydrationWarning>
        {loading ? (
          <div className="bg-white dark:bg-[#15191F] rounded-2xl border border-slate-200/80 dark:border-[#2A313B] divide-y divide-slate-100 dark:divide-[#2A313B]" suppressHydrationWarning>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="p-4 flex items-center gap-3.5 animate-pulse">
                <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-[#1C222B] shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-2/3 rounded bg-slate-100 dark:bg-[#1C222B]" />
                  <div className="h-3 w-1/3 rounded bg-slate-100 dark:bg-[#1C222B]" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="p-12 text-center bg-white dark:bg-[#15191F] rounded-2xl border border-slate-200/80 dark:border-[#2A313B] shadow-2xs space-y-3" suppressHydrationWarning>
            <div className="w-11 h-11 rounded-xl bg-rose-50 dark:bg-[#1C222B] text-rose-600 dark:text-[#F06A78] flex items-center justify-center mx-auto border border-rose-200/60 dark:border-[#2A313B]">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#4A4A4A] dark:text-[#F3F5F7]">Unable to load notifications</h3>
              <p className="text-xs text-[#737373] dark:text-[#77818E] mt-1">{error}</p>
            </div>
            <button
              onClick={fetchNotifications}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#6D8196] dark:bg-[#8EAAC4] text-white dark:text-[#0B0D10] text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        ) : filteredNotifications.length === 0 ? (
          <div className="p-14 text-center bg-white dark:bg-[#15191F] rounded-2xl border border-slate-200/80 dark:border-[#2A313B] shadow-2xs" suppressHydrationWarning>
            <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-[#1C222B] text-[#6D8196] dark:text-[#8EAAC4] flex items-center justify-center mx-auto mb-3 border border-slate-200/80 dark:border-[#2A313B]">
              <Bell className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-bold text-[#4A4A4A] dark:text-[#F3F5F7]">
              {filterType === "UNREAD" ? "All caught up" : "No notifications yet"}
            </h3>
            <p className="text-xs text-[#737373] dark:text-[#77818E] mt-1 font-medium">
              {filterType === "UNREAD" ? "You have no unread notifications." : "No notifications in the past month."}
            </p>
          </div>
        ) : (
          <div className="space-y-6" suppressHydrationWarning>
            {groupedNotifications.map((group) => (
              <section key={group.label} className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-[#77818E]">
                    {group.label}
                  </h2>
                  <span className="text-[11px] font-medium text-slate-400 dark:text-[#77818E]">
                    {group.items.length}
                  </span>
                </div>

                <div className="bg-white dark:bg-[#15191F] border border-slate-200/80 dark:border-[#2A313B] rounded-2xl divide-y divide-slate-100 dark:divide-[#2A313B] overflow-hidden shadow-2xs">
                  {group.items.map((notification) => {
                    let Icon = FileText;
                    let iconBg = "bg-slate-100 dark:bg-[#1C222B] text-[#6D8196] dark:text-[#8EAAC4] border border-slate-200/80 dark:border-[#2A313B]";

                    const msg = notification.message.toLowerCase();
                    if (msg.includes("changes requested") || msg.includes("redo") || msg.includes("wrong") || msg.includes("needs changes") || msg.includes("dead link") || msg.includes("issue")) {
                      Icon = AlertTriangle;
                      iconBg = "bg-rose-50 dark:bg-[#1C222B] text-rose-600 dark:text-[#F06A78] border border-rose-200/60 dark:border-[#2A313B]";
                    } else if (msg.includes("product") || notification.type === "PRODUCT_ADDED") {
                      Icon = Package;
                      iconBg = "bg-blue-50 dark:bg-[#1C222B] text-blue-600 dark:text-[#55B9E8] border border-blue-200/60 dark:border-[#2A313B]";
                    } else if (msg.includes("approved") || msg.includes("completed")) {
                      Icon = CheckCircle2;
                      iconBg = "bg-emerald-50 dark:bg-[#1C222B] text-emerald-600 dark:text-[#35C98A] border border-emerald-200/60 dark:border-[#2A313B]";
                    } else if (msg.includes("review")) {
                      Icon = Eye;
                      iconBg = "bg-cyan-50 dark:bg-[#1C222B] text-cyan-600 dark:text-[#55B9E8] border border-cyan-200/60 dark:border-[#2A313B]";
                    } else if (msg.includes("special")) {
                      Icon = Star;
                      iconBg = "bg-amber-50 dark:bg-[#1C222B] text-amber-600 dark:text-[#F4B740] border border-amber-200/60 dark:border-[#2A313B]";
                    }

                    const timeLabel = new Date(notification.createdAt).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    });

                    const targetUrl = getNotificationTargetUrl(notification, session?.user?.role || "WRITER");
                    const dest = targetUrl.startsWith("/links")
                      ? "Open in Links"
                      : targetUrl.startsWith("/articles")
                      ? "Open in Articles"
                      : targetUrl.startsWith("/products")
                      ? "Open in Products"
                      : targetUrl.startsWith("/notices")
                      ? "Open Notice Board"
                      : "Open Workspace";

                    return (
                      <Link
                        key={notification.id}
                        href={targetUrl}
                        onClick={() => handleNotificationClick(notification)}
                        className={`px-4 py-3.5 flex items-start sm:items-center gap-3.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#8B7CFF]/60 ${
                          !notification.isRead
                            ? "bg-slate-50/70 dark:bg-[#1C222B]/55 hover:bg-slate-100/80 dark:hover:bg-[#1C222B]"
                            : "hover:bg-slate-50 dark:hover:bg-[#1C222B]/40"
                        }`}
                      >
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 sm:mt-0 ${iconBg}`}>
                          <Icon className="w-4 h-4" />
                        </div>

                        <div className="flex-1 min-w-0">
                          <p className={`text-xs sm:text-[13px] leading-snug ${!notification.isRead ? "font-semibold text-[#1F2937] dark:text-[#F3F5F7]" : "font-medium text-[#4A4A4A] dark:text-[#A3ACB8]"}`}>
                            {notification.message}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-1 text-[11px] text-[#737373] dark:text-[#77818E]">
                            {notification.sender?.name && (
                              <span className="font-semibold text-slate-600 dark:text-[#A3ACB8]">
                                {notification.sender.name}
                              </span>
                            )}
                            <span>{timeLabel}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold text-[#6D8196] dark:text-[#8EAAC4]">
                            <span>{dest}</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </span>
                          {!notification.isRead && (
                            <span
                              className="w-2 h-2 rounded-full bg-[#8B7CFF] shrink-0"
                              title="Unread"
                            />
                          )}
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </section>
            ))}

            {/* See More Controls */}
            {hasMore && (
              <div className="pt-4 flex flex-col items-center justify-center gap-2">
                <button
                  onClick={handleSeeMore}
                  className="px-6 py-2.5 bg-white border border-[#CBCBCB] hover:border-[#6D8196] hover:bg-[#FAF9F5] text-[#4A4A4A] hover:text-[#6D8196] rounded-xl text-xs font-bold transition-all shadow-2xs flex items-center gap-2 cursor-pointer active:scale-[0.98]"
                >
                  <span>See More</span>
                  <span className="px-2 py-0.5 rounded-full bg-[#6D8196]/15 text-[#3D4F61] text-[10px] font-bold">
                    +{Math.min(10, filteredNotifications.length - visibleCount)} more
                  </span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
                <p className="text-[11px] text-[#737373] font-medium">
                  Showing {displayedNotifications.length} of {filteredNotifications.length} notifications (Past 30 days)
                </p>
              </div>
            )}

            {!hasMore && filteredNotifications.length > 10 && (
              <div className="pt-4 text-center">
                <p className="text-[11px] text-[#737373] font-medium">
                  All {filteredNotifications.length} notifications from the past month are displayed.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

