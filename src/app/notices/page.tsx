"use client";

import React, {
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSession } from "next-auth/react";
import { useSearchParams } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Check,
  Edit3,
  Info,
  Megaphone,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  CategoryFilterType,
  NOTICE_CATEGORIES,
  NOTICE_CATEGORY_ORDER,
  NoticeDetail,
  NoticeItem,
  computeNoticeAggregations,
  formatAudienceRecap,
  formatNoticeTime,
  getCategoryMeta,
  getInitials,
} from "@/lib/noticeBoard";
import CustomSelect from "@/components/CustomSelect";
import ConfirmDialog from "@/components/ConfirmDialog";
import NoticeReader from "@/components/notices/NoticeReader";
import NoticeComposerModal from "@/components/notices/NoticeComposerModal";
import NoticeAcksModal from "@/components/notices/NoticeAcksModal";
import { EmptyMegaphoneIllustration } from "@/components/notices/NoticeMegaphoneArt";

const CATEGORY_TABS: { key: CategoryFilterType; label: string }[] = [
  { key: "ALL", label: "All notices" },
  ...NOTICE_CATEGORY_ORDER.map((k) => ({ key: k, label: NOTICE_CATEGORIES[k].label })),
];

function CategoryIcon({ category, className }: { category?: string | null; className?: string }) {
  const norm = (category || "GENERAL").toUpperCase();
  switch (norm) {
    case "URGENT":
      return <AlertTriangle className={className} />;
    case "IMPORTANT":
      return <Bell className={className} />;
    case "ANNOUNCEMENT":
      return <Megaphone className={className} />;
    case "SUGGESTION":
      return <Megaphone className={className} />;
    default:
      return <Info className={className} />;
  }
}

function NoticeBoardContent() {
  const { data: session, status } = useSession();
  const searchParams = useSearchParams();
  const prefersReducedMotion = useReducedMotion();

  const [notices, setNotices] = useState<NoticeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [hasEnteredOnce, setHasEnteredOnce] = useState(false);

  const [searchQuery, setSearchQuery] = useState(searchParams.get("search") || "");
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilterType>("ALL");
  const [selectedRole, setSelectedRole] = useState<string>("ALL");
  const [showUnreadOnly, setShowUnreadOnly] = useState(false);

  // Reader / Composer / Acks / Delete states
  const [activeNoticeId, setActiveNoticeId] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingNotice, setEditingNotice] = useState<NoticeItem | null>(null);
  const [viewingAcksNotice, setViewingAcksNotice] = useState<NoticeDetail | null>(null);
  const [deleteNoticeId, setDeleteNoticeId] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const tabListRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Map<CategoryFilterType, HTMLButtonElement>>(new Map());
  const rowTriggerRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const lastOpenedNoticeIdRef = useRef<string | null>(null);
  const [underlineStyle, setUnderlineStyle] = useState<{ left: number; width: number }>({
    left: 0,
    width: 0,
  });

  const userRole = session?.user?.role;
  const isAdmin = userRole === "ADMIN" || userRole === "SUPER_ADMIN";

  const fetchNotices = useCallback(async (opts?: { silent?: boolean }) => {
    try {
      if (!opts?.silent) {
        setLoading(true);
        setFetchError(null);
      }
      const res = await fetch("/api/notices", { cache: "no-store" });
      if (!res.ok) {
        throw new Error("Failed to load notices");
      }
      const data: NoticeItem[] = await res.json();
      setNotices(Array.isArray(data) ? data : []);
      setFetchError(null);
    } catch (err) {
      console.error("Error fetching notices:", err);
      if (!opts?.silent) {
        setFetchError("Unable to load the notice board right now.");
      }
    } finally {
      if (!opts?.silent) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (status !== "authenticated") return;
    let cancelled = false;
    fetch("/api/notices", { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error("Failed to load notices");
        return res.json();
      })
      .then((data: NoticeItem[]) => {
        if (!cancelled) {
          setNotices(Array.isArray(data) ? data : []);
          setFetchError(null);
          setLoading(false);
        }
      })
      .catch((err) => {
        console.error("Error fetching notices:", err);
        if (!cancelled) {
          setFetchError("Unable to load the notice board right now.");
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [status]);

  useEffect(() => {
    if (!loading && !hasEnteredOnce) {
      const t = setTimeout(() => setHasEnteredOnce(true), 450);
      return () => clearTimeout(t);
    }
  }, [loading, hasEnteredOnce]);

  // Real-time listeners & cross-tab sync
  useEffect(() => {
    const handleRefresh = () => {
      fetchNotices({ silent: true });
    };
    const handleLocalAck = (e: Event) => {
      const noticeId = (e as CustomEvent<{ noticeId?: string }>).detail?.noticeId;
      if (!noticeId) return;
      setNotices((prev) =>
        prev.map((n) =>
          n.id === noticeId
            ? {
                ...n,
                isRead: true,
                readAt: n.readAt || new Date().toISOString(),
                totalAcknowledgments: (n.totalAcknowledgments ?? 0) + (n.isRead ? 0 : 1),
              }
            : n
        )
      );
    };

    window.addEventListener("notice-published", handleRefresh);
    window.addEventListener("notice-acknowledged", handleLocalAck);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel("notice-board-sync");
      channel.onmessage = (msg) => {
        if (msg.data?.type === "NOTICE_ACKED" && msg.data.noticeId) {
          setNotices((prev) =>
            prev.map((n) =>
              n.id === msg.data.noticeId
                ? {
                    ...n,
                    isRead: true,
                    readAt: n.readAt || new Date().toISOString(),
                  }
                : n
            )
          );
        }
      };
    }

    return () => {
      window.removeEventListener("notice-published", handleRefresh);
      window.removeEventListener("notice-acknowledged", handleLocalAck);
      channel?.close();
    };
  }, [fetchNotices]);

  const {
    authorizedNotices,
    inboxUnreadCount,
    categoryCounts,
    filteredNotices,
  } = useMemo(
    () =>
      computeNoticeAggregations(notices, {
        search: searchQuery,
        category: selectedCategory,
        role: selectedRole,
        unreadOnly: showUnreadOnly,
        isAdmin,
        userRole,
      }),
    [notices, searchQuery, selectedCategory, selectedRole, showUnreadOnly, isAdmin, userRole]
  );

  // Measure active category tab for animated underline + scroll into view on narrow screens
  const updateUnderline = useCallback(() => {
    const activeEl = tabRefs.current.get(selectedCategory);
    const listEl = tabListRef.current;
    if (!activeEl || !listEl) return;
    setUnderlineStyle({
      left: activeEl.offsetLeft,
      width: activeEl.offsetWidth,
    });
  }, [selectedCategory]);

  useLayoutEffect(() => {
    updateUnderline();
    const activeEl = tabRefs.current.get(selectedCategory);
    activeEl?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
  }, [selectedCategory, categoryCounts, updateUnderline]);

  useEffect(() => {
    window.addEventListener("resize", updateUnderline);
    return () => window.removeEventListener("resize", updateUnderline);
  }, [updateUnderline]);

  const activeNotice = useMemo(
    () => authorizedNotices.find((n) => n.id === activeNoticeId) || null,
    [authorizedNotices, activeNoticeId]
  );

  const handleOpenNotice = (notice: NoticeItem) => {
    lastOpenedNoticeIdRef.current = notice.id;
    setActiveNoticeId(notice.id);
  };

  const handleCloseReader = () => {
    const restoreId = lastOpenedNoticeIdRef.current;
    setActiveNoticeId(null);
    if (restoreId) {
      requestAnimationFrame(() => {
        rowTriggerRefs.current.get(restoreId)?.focus({ preventScroll: true });
      });
    }
  };

  const handleAcknowledgeNotice = async (): Promise<boolean> => {
    if (!activeNotice) return false;
    const targetId = activeNotice.id;
    try {
      const res = await fetch(`/api/notices/${targetId}/ack`, { method: "POST" });
      if (!res.ok) return false;
      const data = await res.json().catch(() => ({}));
      const readAt = data.acknowledgedAt || new Date().toISOString();

      setNotices((prev) =>
        prev.map((n) =>
          n.id === targetId
            ? {
                ...n,
                isRead: true,
                readAt,
                totalAcknowledgments: (n.totalAcknowledgments ?? 0) + (n.isRead ? 0 : 1),
              }
            : n
        )
      );

      window.dispatchEvent(
        new CustomEvent("notice-acknowledged", { detail: { noticeId: targetId } })
      );

      if (typeof BroadcastChannel !== "undefined") {
        const ch = new BroadcastChannel("notice-board-sync");
        ch.postMessage({ type: "NOTICE_ACKED", noticeId: targetId });
        ch.close();
      }

      return true;
    } catch {
      return false;
    }
  };

  const handleViewAcknowledgments = async (notice: NoticeItem) => {
    try {
      const res = await fetch(`/api/notices/${notice.id}`);
      if (res.ok) {
        const data: NoticeDetail = await res.json();
        setViewingAcksNotice(data);
      } else {
        toast.error("Failed to load acknowledgment details");
      }
    } catch {
      toast.error("Error loading acknowledgment details");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteNoticeId) return;
    const id = deleteNoticeId;
    const idx = filteredNotices.findIndex((n) => n.id === id);
    const nextFocusCandidate =
      filteredNotices[idx + 1]?.id || filteredNotices[idx - 1]?.id || null;

    setDeleteNoticeId(null);
    try {
      const res = await fetch(`/api/notices/${id}`, { method: "DELETE" });
      if (res.ok) {
        toast.success("Notice deleted");
        setNotices((prev) => prev.filter((n) => n.id !== id));
        if (activeNoticeId === id) setActiveNoticeId(null);
        if (nextFocusCandidate) {
          requestAnimationFrame(() => {
            rowTriggerRefs.current.get(nextFocusCandidate)?.focus({ preventScroll: true });
          });
        }
      } else {
        toast.error("Failed to delete notice");
      }
    } catch {
      toast.error("Error deleting notice");
    }
  };

  const handleClearFilters = () => {
    setSearchQuery("");
    setSelectedCategory("ALL");
    setSelectedRole("ALL");
    setShowUnreadOnly(false);
  };

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    selectedCategory !== "ALL" ||
    selectedRole !== "ALL" ||
    showUnreadOnly;

  return (
    <div className="min-h-screen bg-[#F4F6FA] dark:bg-slate-950 text-[#0F172A] dark:text-slate-100">
      <div className="max-w-[1120px] mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5">
        {/* Header */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[#0F172A] dark:text-white">
                Notice board
              </h1>
              <span
                aria-label={`${inboxUnreadCount} unread notices`}
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                  inboxUnreadCount > 0
                    ? "bg-indigo-50 text-[#4655DB] border border-indigo-200/80 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/60"
                    : "bg-slate-200/70 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                }`}
              >
                {inboxUnreadCount > 0 && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#4655DB] dark:bg-indigo-400" />
                )}
                {inboxUnreadCount} unread
              </span>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Updates and announcements for your team.
            </p>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setEditingNotice(null);
                setComposerOpen(true);
              }}
              className="min-h-[44px] sm:min-h-[42px] px-4 rounded-xl bg-[#4655DB] hover:bg-[#3A48C7] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-xs transition active:scale-[0.98] cursor-pointer self-start sm:self-auto"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Publish notice</span>
            </button>
          )}
        </header>

        {/* Search & Filter Row (Search takes own row below 730px) */}
        <div className="flex flex-col min-[730px]:flex-row min-[730px]:items-center gap-3">
          <div className="relative flex-1 min-w-0">
            <Search
              aria-hidden="true"
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              ref={searchInputRef}
              type="text"
              data-search-input="true"
              aria-label="Search notices by title, content, or author"
              placeholder="Search by title, message, or author…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape" && searchQuery) {
                  e.preventDefault();
                  e.stopPropagation();
                  setSearchQuery("");
                }
              }}
              className="w-full h-11 min-h-[44px] pl-10 pr-20 text-sm rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 text-[#0F172A] dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#4655DB]/25 focus:border-[#4655DB] transition"
            />
            <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="min-w-[32px] min-h-[32px] rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              ) : (
                <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded">
                  Ctrl+K
                </kbd>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isAdmin && (
              <CustomSelect
                value={selectedRole}
                onChange={(val) => setSelectedRole(val)}
                options={[
                  { value: "ALL", label: "All audiences" },
                  { value: "GLOBAL_ALL", label: "Everyone only" },
                  { value: "WRITER", label: "Writers" },
                  { value: "LINKER", label: "Linkers" },
                  { value: "TEAM_LEAD", label: "Team Leads" },
                  { value: "ADMIN", label: "Admins" },
                ]}
                className="w-44 shrink-0"
              />
            )}

            <button
              type="button"
              role="switch"
              aria-checked={showUnreadOnly}
              onClick={() => setShowUnreadOnly((v) => !v)}
              className={`min-h-[44px] sm:min-h-[40px] px-3.5 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition cursor-pointer ${
                showUnreadOnly
                  ? "bg-[#4655DB] border-[#4655DB] text-white shadow-xs"
                  : "bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  showUnreadOnly ? "bg-white" : "bg-[#4655DB]"
                }`}
              />
              <span>Unread only</span>
            </button>
          </div>
        </div>

        {/* Category Tabs with Animated Measured Underline */}
        <div className="relative border-b border-slate-200/90 dark:border-slate-800">
          <div
            ref={tabListRef}
            role="tablist"
            aria-label="Notice categories"
            className="relative flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5"
          >
            {CATEGORY_TABS.map((tab) => {
              const active = selectedCategory === tab.key;
              const count = categoryCounts[tab.key] ?? 0;
              return (
                <button
                  key={tab.key}
                  ref={(el) => {
                    if (el) tabRefs.current.set(tab.key, el);
                    else tabRefs.current.delete(tab.key);
                  }}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedCategory(tab.key)}
                  className={`relative shrink-0 min-h-[44px] px-3 py-2.5 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 rounded-t-lg transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4655DB] ${
                    active
                      ? "text-[#4655DB] dark:text-indigo-400"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[11px] font-semibold tabular-nums ${
                      active
                        ? "bg-indigo-50 text-[#4655DB] dark:bg-indigo-950/70 dark:text-indigo-300"
                        : "bg-slate-200/70 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}

            {/* Sliding Underline */}
            <motion.span
              aria-hidden="true"
              className="absolute bottom-0 h-[2.5px] rounded-full bg-[#4655DB] dark:bg-indigo-400 pointer-events-none"
              animate={{ left: underlineStyle.left, width: underlineStyle.width }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { duration: 0.24, ease: [0.22, 1, 0.36, 1] }
              }
            />
          </div>
        </div>

        {/* Content Surface */}
        {loading ? (
          <div
            aria-label="Loading notices"
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 divide-y divide-slate-200/80 dark:divide-slate-800 overflow-hidden"
          >
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="p-5 animate-pulse space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-slate-200 dark:bg-slate-800" />
                  <div className="h-4 w-24 rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="h-3 w-32 rounded bg-slate-100 dark:bg-slate-800/70 ml-auto" />
                </div>
                <div className="h-5 w-2/3 rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-4 w-full rounded bg-slate-100 dark:bg-slate-800/70" />
              </div>
            ))}
          </div>
        ) : fetchError ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-10 sm:p-14 text-center space-y-4">
            <EmptyMegaphoneIllustration className="mx-auto" />
            <div className="space-y-1">
              <h2 className="text-base font-bold text-[#0F172A] dark:text-white">
                Couldn’t load notices
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">{fetchError}</p>
            </div>
            <button
              type="button"
              onClick={() => fetchNotices()}
              className="min-h-[42px] px-4 rounded-xl bg-[#4655DB] hover:bg-[#3A48C7] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Retry
            </button>
          </div>
        ) : authorizedNotices.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-10 sm:p-14 text-center space-y-4">
            <EmptyMegaphoneIllustration className="mx-auto" />
            <div className="space-y-1">
              <h2 className="text-base font-bold text-[#0F172A] dark:text-white">
                No notices published yet
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Team announcements and operational updates will appear here.
              </p>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setEditingNotice(null);
                  setComposerOpen(true);
                }}
                className="min-h-[42px] px-4 rounded-xl bg-[#4655DB] hover:bg-[#3A48C7] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Publish notice
              </button>
            )}
          </div>
        ) : filteredNotices.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-10 sm:p-14 text-center space-y-4">
            <EmptyMegaphoneIllustration className="mx-auto" />
            <div className="space-y-1">
              <h2 className="text-base font-bold text-[#0F172A] dark:text-white">
                {showUnreadOnly && inboxUnreadCount === 0
                  ? "You’re all caught up"
                  : "No matching notices"}
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {showUnreadOnly && inboxUnreadCount === 0
                  ? "You have acknowledged every notice in your inbox."
                  : "Try adjusting your search query, category, or audience filter."}
              </p>
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 divide-y divide-slate-200/80 dark:divide-slate-800 overflow-hidden shadow-2xs">
            {filteredNotices.map((notice, index) => {
              const catMeta = getCategoryMeta(notice.category);
              const audienceLabel = formatAudienceRecap(notice.targetRoles);
              const timeLabel = formatNoticeTime(notice.createdAt);
              const staggerDelay =
                !hasEnteredOnce && !prefersReducedMotion && index < 6 ? index * 0.03 : 0;

              return (
                <motion.article
                  key={notice.id}
                  initial={
                    !hasEnteredOnce && !prefersReducedMotion
                      ? { opacity: 0, y: 7 }
                      : false
                  }
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: prefersReducedMotion ? 0 : 0.27,
                    delay: staggerDelay,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className={`group relative flex items-stretch transition-colors ${
                    notice.isRead
                      ? "hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                      : "bg-indigo-50/25 dark:bg-indigo-950/15 hover:bg-indigo-50/50 dark:hover:bg-indigo-950/25"
                  }`}
                >
                  {/* Primary Clickable Row Button */}
                  <button
                    ref={(el) => {
                      if (el) rowTriggerRefs.current.set(notice.id, el);
                      else rowTriggerRefs.current.delete(notice.id);
                    }}
                    type="button"
                    onClick={() => handleOpenNotice(notice)}
                    className="flex-1 min-w-0 text-left px-4 py-4 sm:px-6 sm:py-5 flex items-start gap-3.5 sm:gap-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#4655DB]"
                  >
                    {/* Category Icon */}
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:-translate-y-0.5 ${catMeta.iconBgClass}`}
                    >
                      <CategoryIcon category={notice.category} className="w-4 h-4" />
                    </span>

                    {/* Main Content */}
                    <div className="flex-1 min-w-0 space-y-1.5">
                      {/* Top Meta Row */}
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${catMeta.badgeClass}`}
                        >
                          {catMeta.label}
                        </span>

                        {timeLabel && (
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            {timeLabel}
                          </span>
                        )}

                        {notice.isRead ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                            <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                            <span>Acknowledged</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4655DB] dark:text-indigo-400">
                            <span className="w-2 h-2 rounded-full bg-[#4655DB] dark:bg-indigo-400" />
                            <span>Unread</span>
                          </span>
                        )}
                      </div>

                      {/* Title */}
                      <h2 className="text-[15px] sm:text-base font-bold text-[#0F172A] dark:text-white leading-snug break-words">
                        {notice.title}
                      </h2>

                      {/* Excerpt */}
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed break-words">
                        {notice.content}
                      </p>

                      {/* Author & Audience (moves below title cleanly on narrow & wide screens) */}
                      <div className="pt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                          {notice.createdBy?.image ? (
                            <img
                              src={notice.createdBy.image}
                              alt=""
                              className="w-4.5 h-4.5 rounded-full object-cover"
                            />
                          ) : (
                            <span className="w-4.5 h-4.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[9px] font-bold inline-flex items-center justify-center">
                              {getInitials(notice.createdBy?.name)}
                            </span>
                          )}
                          <span>{notice.createdBy?.name || "Team Admin"}</span>
                        </span>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                          •
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3 h-3" />
                          <span>{audienceLabel}</span>
                        </span>
                      </div>
                    </div>

                    {/* Hover Arrow */}
                    <span
                      aria-hidden="true"
                      className="self-center hidden sm:inline-flex text-slate-400 group-hover:text-[#4655DB] dark:group-hover:text-indigo-400 transition-transform duration-200 group-hover:translate-x-[3px] shrink-0"
                    >
                      <ArrowRight className="w-4 h-4" />
                    </span>
                  </button>

                  {/* Independent Admin Management Actions */}
                  {isAdmin && (
                    <div className="flex flex-col sm:flex-row items-center justify-center gap-1 pr-3 sm:pr-4 py-3 shrink-0 border-l border-slate-100 dark:border-slate-800/80 pl-2 sm:pl-3">
                      <button
                        type="button"
                        onClick={() => handleViewAcknowledgments(notice)}
                        aria-label={`View acknowledgments for ${notice.title} (${notice.totalAcknowledgments ?? 0})`}
                        title="View acknowledgments"
                        className="min-h-[36px] px-2.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 transition cursor-pointer"
                      >
                        <Users className="w-3.5 h-3.5 text-[#4655DB] dark:text-indigo-400" />
                        <span className="tabular-nums">{notice.totalAcknowledgments ?? 0}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingNotice(notice);
                          setComposerOpen(true);
                        }}
                        aria-label={`Edit ${notice.title}`}
                        title="Edit notice"
                        className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-slate-500 hover:text-[#4655DB] hover:bg-indigo-50 dark:text-slate-400 dark:hover:text-indigo-300 dark:hover:bg-indigo-950/40 transition cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteNoticeId(notice.id)}
                        aria-label={`Delete ${notice.title}`}
                        title="Delete notice"
                        className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-slate-500 hover:text-red-600 hover:bg-red-50 dark:text-slate-400 dark:hover:text-red-400 dark:hover:bg-red-950/40 transition cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </motion.article>
              );
            })}
          </div>
        )}
      </div>

      {/* Shared NoticeReader for Board Row Opening */}
      <NoticeReader
        isOpen={Boolean(activeNotice)}
        notice={activeNotice}
        mode="board"
        allowDismiss={true}
        onClose={handleCloseReader}
        onAcknowledge={handleAcknowledgeNotice}
      />

      {/* Publish / Edit Composer Modal */}
      <NoticeComposerModal
        isOpen={composerOpen}
        editingNotice={editingNotice}
        currentUser={{
          id: session?.user?.id ? String(session.user.id) : undefined,
          name: session?.user?.name,
          role: session?.user?.role,
          image: session?.user?.image,
        }}
        onClose={() => {
          setComposerOpen(false);
          setEditingNotice(null);
        }}
        onSuccess={(saved, isEdit) => {
          setComposerOpen(false);
          setEditingNotice(null);
          toast.success(isEdit ? "Notice updated" : "Notice published");
          setNotices((prev) => {
            if (isEdit) {
              return prev.map((n) => (n.id === saved.id ? { ...n, ...saved } : n));
            }
            if (prev.some((n) => n.id === saved.id)) return prev;
            return [{ ...saved, isRead: false, totalAcknowledgments: 0 }, ...prev];
          });
        }}
      />

      {/* Admin Acknowledgments Modal */}
      <NoticeAcksModal
        notice={viewingAcksNotice}
        onClose={() => setViewingAcksNotice(null)}
      />

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={deleteNoticeId !== null}
        title="Delete Notice"
        message="Are you sure you want to delete this notice? This action cannot be undone."
        confirmLabel="Delete Notice"
        cancelLabel="Cancel"
        variant="danger"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteNoticeId(null)}
      />
    </div>
  );
}

export default function NoticeBoardPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-20 min-h-screen bg-[#F4F6FA] dark:bg-slate-950">
          <div className="w-8 h-8 border-4 border-indigo-200 border-t-[#4655DB] rounded-full animate-spin" />
        </div>
      }
    >
      <NoticeBoardContent />
    </Suspense>
  );
}
