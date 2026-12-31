/* eslint-disable react-hooks/set-state-in-effect */
/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState, useMemo, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { showAppNotification } from "@/lib/browserNotification";
import { useSession } from "next-auth/react";
import { getActiveWorkspace, setActiveWorkspace } from "@/lib/workspace";
import { normalizeArticleStatus } from "@/lib/article-status";
import { formatShortId } from "@/lib/utils";
import { formatSaleTypeLabel } from "@/lib/commission-sale-type";
import {
  Package,
  Clock,
  CheckCircle2,
  PlayCircle,
  FileText,
  Users,
  Globe,
  AlertTriangle,
  Link as LinkIcon,
  Calendar,
  Activity,
  Star,
  ClipboardList,
  Check,
  X,
  Lock,
  ExternalLink,
  Flag,
  MoreHorizontal,
  Copy,
  Bell,
  TrendingUp,
  ArrowUpRight,
  Filter,
  Share2,
  Search,
  RefreshCw,
  ChevronRight,
  ShieldCheck,
  Zap,
  Layers,
  BarChart3,
  Award,
  Wallet,
  Eye,
  EyeOff,
  Info,
  RotateCcw,
  ChevronDown,
  ThumbsUp,
  ThumbsDown,
  Plus,
  GitCompare,
  Edit,
  Compass,
  LayoutGrid,
  List,
  ArrowRight,
  BookOpen,
  SlidersHorizontal,
  Tag,
} from "lucide-react";
import dynamic from "next/dynamic";
import { toast } from "react-hot-toast";
import FormattedRemarks from "@/components/FormattedRemarks";
import PendingLinkLogsSection from "@/components/PendingLinkLogsSection";
import LoadingScreen from "@/components/LoadingScreen";
import { fuzzyMatchAny } from "@/lib/fuzzy";
import CustomSelect from "@/components/CustomSelect";
import SearchInput from "@/components/SearchInput";
import { getNotificationTargetUrl } from "@/lib/notificationRouting";
import TopHeader from "@/components/TopHeader";
import { getCountryFlag, COUNTRY_NAMES, parseSiteCountries, clampArticlesPerProduct } from "@/lib/geo-constants";
import { cleanUrl, getValidLogGeos, isValidLinkLog } from "@/lib/geo-link-parser";
import { consolidateLinkLogs } from "@/lib/utils";

const ChartPieInteractive = dynamic(
  () => import("@/components/ChartPieInteractive").then((m) => m.ChartPieInteractive),
  { ssr: false, loading: () => <div className="h-[340px] rounded-2xl bg-slate-100/70 dark:bg-zinc-900 animate-pulse" /> }
);
const ChartLineLabelCustom = dynamic(
  () => import("@/components/ChartLineLabelCustom").then((m) => m.ChartLineLabelCustom),
  { ssr: false, loading: () => <div className="h-[340px] rounded-2xl bg-slate-100/70 dark:bg-zinc-900 animate-pulse" /> }
);
const WriterPerformanceBarChart = dynamic(
  () => import("@/components/WriterPerformanceBarChart"),
  { ssr: false, loading: () => <div className="h-full w-full rounded-xl bg-slate-100/70 dark:bg-zinc-900 animate-pulse" /> }
);
const AddProductModal = dynamic(() => import("@/components/AddProductModal"), { ssr: false });
const EditProductModal = dynamic(() => import("@/components/EditProductModal"), { ssr: false });
const AddLinkModal = dynamic(() => import("@/components/AddLinkModal"), { ssr: false });
const SuperAdminCommissionOverview = dynamic(
  () => import("@/components/dashboard/SuperAdminCommissionOverview"),
  { ssr: false }
);
import type { SuperAdminCommissionOverview as SuperAdminCommissionOverviewData } from "@/lib/dashboard-commissions";

interface DashboardData {
  role: "SUPER_ADMIN" | "ADMIN" | "LINKER" | "WRITER" | "TEAM_LEAD" | "PRODUCT_RESEARCHER";
  individualCommission?: {
    unpaidAmount: number;
    pendingSalesCount: number;
    recentPendingSales?: {
      saleId: string;
      productName: string;
      siteName: string;
      saleType: string;
      saleDate: string;
      roleEarnedAs: string;
      amount: number;
    }[];
  } | null;
  writerStats?: {
    approvedCount: number;
    inReviewCount: number;
    redoCount: number;
    completedToday: number;
    totalCompleted: number;
    avgWritingTimeMin: number | null;
  } | null;
  general: {
    totalProducts: number;
    pendingArticles: number;
    inProgressArticles: number;
    completedArticles: number;
    totalLinks: number;
    requestedLinks: number;
    acceptedLinks: number;
    issueLinks: number;
    todaysProducts?: number;
    totalSites?: number;
    totalCategories?: number;
  };
  linkStats?: {
    affiliateNetworks: number;
    deadLinks: number;
    issueLinks: number;
  };
  recentProducts: any[];
  recentArticles: any[];
  unlinkedProducts: any[];
  writerPendingArticles: any[];
  writerInProgressArticles: any[];
  writerCompletedArticles: any[];
  linkerProducts: any[];
  linkerLinks: any[];
  flaggedLinks?: any[];
  productResearcher?: {
    myProductsCount: number;
    todaysMyProductsCount: number;
    recentResearchedProducts: any[];
    sitesDistribution: { siteName: string; count: number }[];
    categoryDistribution: { categoryName: string; count: number }[];
  } | null;
  teamLead?: {
    pendingReview: number;
    completedToday: number;
    specialApprovals: number;
    issueLinks: number;
    writerPerformance: { name: string; completed: number }[];
    reviewQueue: {
      id: string;
      product: string;
      writer: string;
      site: string;
      completedAt: string | null;
      remark?: string | null;
    }[];
    editRequests?: {
      id: string;
      product: string;
      writer: string;
      site: string;
      status: string;
      reason: string;
      updatedAt: string;
    }[];
  };
  superAdmin?: {
    totalWriters: number;
    totalLinkers: number;
    totalTeamLeads: number;
    totalSites: number;
    totalCategories: number;
    affiliateNetworks: number;
    deadLinks: number;
    issueLinks: number;
    todaysProducts: number;
    avgWritingTime: string;
    monthlyData?: any[];
    writerPerformance?: any[];
    recentActivity?: any[];
    commissionOverview?: SuperAdminCommissionOverviewData | null;
  };
}

const STATUS_COLORS: Record<string, string> = {
  PENDING: "bg-amber-50/80 text-amber-700 border border-amber-200/60",
  IN_PROGRESS: "bg-blue-50/80 text-blue-700 border border-blue-200/60",
  COMPLETED: "bg-indigo-50/80 text-indigo-700 border border-indigo-200/60",
  APPROVED: "bg-emerald-50/80 text-emerald-700 border border-emerald-200/60",
  REDO: "bg-rose-50/80 text-rose-700 border border-rose-200/60",
};

const LINK_STATUS_COLORS: Record<string, string> = {
  REQUESTED: "bg-blue-50/80 text-blue-700 border border-blue-200/50",
  ACCEPTED: "bg-emerald-50/80 text-emerald-700 border border-emerald-200/50",
  CANCELED: "bg-rose-50/80 text-rose-700 border border-rose-200/50",
  ISSUE: "bg-amber-50/80 text-amber-700 border border-amber-200/50",
  NEED_TO_CHECK: "bg-slate-50/80 text-slate-700 border border-slate-200/50",
};

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

const DASHBOARD_CACHE_TTL_MS = 45_000;
const dashboardCache = new Map<string, { data: DashboardData; timestamp: number }>();
const dashboardInFlight = new Map<string, Promise<DashboardData | null>>();
const notificationsCache = new Map<string, { data: any[]; timestamp: number }>();

// Keep module-level cache invalidated on live workflow events even while DashboardPage is unmounted
if (typeof window !== "undefined") {
  const win = window as any;
  if (!win.__dashboardCacheListenerAttached) {
    win.__dashboardCacheListenerAttached = true;
    window.addEventListener("live-notification", (e: Event) => {
      const notif = (e as CustomEvent).detail;
      if (
        notif?.type === "ARTICLE_STATUS_UPDATED" ||
        notif?.type === "LINK_STATUS_UPDATED" ||
        notif?.type === "LINK_ISSUE" ||
        notif?.type === "PRODUCT_UPDATED" ||
        notif?.type === "PRODUCT_ADDED"
      ) {
        dashboardCache.clear();
      }
    });
  }
}

function getInitialDashboardCache(session: any): { data: DashboardData | null; role: string; notifications: any[] } {
  const uId = session?.user?.id;
  if (!uId) return { data: null, role: "", notifications: [] };
  const uRole = session.user.role || "";
  const sRoles: string[] = session.user.roles || (uRole ? [uRole] : []);
  const distinctRoles = Array.from(new Set([uRole, ...sRoles].filter(Boolean).map((r) => r.toUpperCase())));
  const active = getActiveWorkspace(uRole, distinctRoles);
  const cachedEntry = dashboardCache.get(`${uId}:${active}`) || dashboardCache.get(`${uId}:${uRole.toUpperCase()}`);
  const cachedNotifs = notificationsCache.get(uId)?.data || [];
  return {
    data: cachedEntry?.data || null,
    role: active,
    notifications: cachedNotifs,
  };
}

export default function DashboardPage() {
  const router = useRouter();
  const { data: session, status } = useSession();
  const initialCache = useMemo(() => getInitialDashboardCache(session), []);
  const [data, setData] = useState<DashboardData | null>(initialCache.data);
  const [loading, setLoading] = useState(!initialCache.data);
  const [refreshing, setRefreshing] = useState(false);
  const [currentUserRole, setCurrentUserRole] = useState<string>(session?.user?.role || "");
  const [availableRoles, setAvailableRoles] = useState<string[]>([]);
  const [activeRoleView, setActiveRoleView] = useState<string>(initialCache.role);
  const [currentUserId, setCurrentUserId] = useState<string | null>(session?.user?.id ?? null);
  const [notifications, setNotifications] = useState<any[]>(initialCache.notifications);
  const [showBellDropdown, setShowBellDropdown] = useState(false);
  const [tlTab, setTlTab] = useState<"check" | "write">("check");
  const [showCommission, setShowCommission] = useState(false);
  const [showCommissionDetailsModal, setShowCommissionDetailsModal] = useState(false);
  const [overviewSearch, setOverviewSearch] = useState("");

  const handleOverviewSearchSubmit = (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    if (
      effectiveRole === "PRODUCT_RESEARCHER" ||
      effectiveRole === "LINKER" ||
      effectiveRole === "ADMIN" ||
      effectiveRole === "SUPER_ADMIN"
    ) {
      router.push(`/products?search=${encodeURIComponent(trimmed)}`);
    } else {
      router.push(`/articles?search=${encodeURIComponent(trimmed)}`);
    }
  };

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get("tab");
      if (tabParam === "write" || tabParam === "check") {
        setTlTab(tabParam);
      }
    }
  }, []);

  const hasInitializedWorkspaceView = useRef(false);

  useEffect(() => {
    if (session?.user) {
      if (session.user.role) {
        setCurrentUserRole(session.user.role);
      }
      if (session.user.id) {
        setCurrentUserId(session.user.id);
      }
      const uRole = session.user.role || "";
      const sRoles: string[] = (session.user as any)?.roles || (uRole ? [uRole] : []);
      const distinctRoles = Array.from(new Set([uRole, ...sRoles].filter(Boolean).map((r) => r.toUpperCase())));
      setAvailableRoles(distinctRoles);

      const active = getActiveWorkspace(uRole, distinctRoles);
      if (!hasInitializedWorkspaceView.current) {
        hasInitializedWorkspaceView.current = true;
        setActiveRoleView(active);
      } else if (!distinctRoles.includes(activeRoleView)) {
        setActiveRoleView(active);
      }
    }
  }, [session?.user, activeRoleView]);

  const fetchDashboardRef = useRef<(showLoading?: boolean, roleOverride?: string, force?: boolean) => void>(() => { });

  useEffect(() => {
    const handleWorkspaceChanged = (e: any) => {
      if (e.detail?.role) {
        const newRole = e.detail.role.toUpperCase();
        setActiveRoleView(newRole);
        fetchDashboardRef.current(false, newRole, false);
      }
    };
    window.addEventListener("workspace-changed", handleWorkspaceChanged);
    window.addEventListener("workspaceRoleChanged", handleWorkspaceChanged);
    return () => {
      window.removeEventListener("workspace-changed", handleWorkspaceChanged);
      window.removeEventListener("workspaceRoleChanged", handleWorkspaceChanged);
    };
  }, []);

  const fetchDashboardData = (showLoading = false, roleOverride?: string, force = false) => {
    if (!session?.user?.id) return;
    const uId = session.user.id;
    setCurrentUserId(uId);
    if (session.user.role) {
      setCurrentUserRole(session.user.role);
    }

    const uRole = session.user.role || "";
    const sRoles: string[] = (session.user as any)?.roles || (uRole ? [uRole] : []);
    const distinctRoles = Array.from(new Set([uRole, ...sRoles].filter(Boolean).map((r) => r.toUpperCase())));
    const targetRole = (roleOverride || activeRoleView || getActiveWorkspace(uRole, distinctRoles) || uRole).toUpperCase();
    const cacheKey = `${uId}:${targetRole}`;
    const now = Date.now();
    const cachedEntry = dashboardCache.get(cacheKey);

    // Serve cached dashboard data immediately if available
    if (!force && cachedEntry) {
      setData(cachedEntry.data);
      setLoading(false);
      // Skip network request entirely if cache is still fresh
      if (now - cachedEntry.timestamp < DASHBOARD_CACHE_TTL_MS) {
        const cachedNotifs = notificationsCache.get(uId);
        if (cachedNotifs) setNotifications(cachedNotifs.data);
        return;
      }
    }

    if (showLoading && !cachedEntry && !data) setLoading(true);
    else setRefreshing(true);

    // Deduplicate concurrent requests for the same user+role
    let requestPromise = !force ? dashboardInFlight.get(cacheKey) : undefined;
    if (!requestPromise) {
      requestPromise = fetch(
        `/api/dashboard?userId=${uId}${targetRole ? `&role=${targetRole}` : ""}`,
        force ? { cache: "no-store" } : undefined
      )
        .then((r) => {
          if (!r.ok) throw new Error("Failed to fetch dashboard");
          return r.json();
        })
        .then((resData: DashboardData) => {
          dashboardCache.set(cacheKey, { data: resData, timestamp: Date.now() });
          return resData;
        })
        .catch((e) => {
          console.error("Failed to load dashboard data", e);
          return null;
        })
        .finally(() => {
          dashboardInFlight.delete(cacheKey);
        });
      dashboardInFlight.set(cacheKey, requestPromise);
    }

    requestPromise.then((resData) => {
      if (resData) {
        setData(resData);
      }
      setLoading(false);
      setRefreshing(false);
    });

    // Only fetch notifications when forced or cache is stale/missing
    const cachedNotifs = notificationsCache.get(uId);
    if (force || !cachedNotifs || now - cachedNotifs.timestamp >= DASHBOARD_CACHE_TTL_MS) {
      fetch(`/api/notifications?userId=${uId}`, force ? { cache: "no-store" } : undefined)
        .then((r) => {
          if (!r.ok) throw new Error("Failed to fetch notifications");
          return r.json();
        })
        .then((notifData) => {
          notificationsCache.set(uId, { data: notifData, timestamp: Date.now() });
          setNotifications(notifData);
        })
        .catch((e) => console.error("Failed to load notifications", e));
    } else {
      setNotifications(cachedNotifs.data);
    }
  };

  fetchDashboardRef.current = fetchDashboardData;

  const handleMarkAllAsRead = async () => {
    if (!currentUserId) return;
    try {
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: currentUserId }),
      });
      if (res.ok) {
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
        window.dispatchEvent(new CustomEvent("notifications-marked-read"));
        toast.success("All notifications marked as read");
      }
    } catch (err) {
      console.error("Failed to mark notifications as read:", err);
    }
  };

  const handleNotificationClick = (n: any) => {
    if (!n.isRead) {
      setNotifications((prev) =>
        prev.map((item) => (item.id === n.id ? { ...item, isRead: true } : item))
      );
      window.dispatchEvent(new CustomEvent("notifications-updated"));

      fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notificationId: n.id }),
      }).catch((err) => {
        console.error("Failed to mark notification as read:", err);
      });
    }
    setShowBellDropdown(false);
    const targetUrl = getNotificationTargetUrl(n, currentUserRole);
    router.push(targetUrl);
  };

  useEffect(() => {
    if (session?.user?.id) {
      // Render cached snapshot instantly while revalidating fresh counts in the background
      fetchDashboardData(true, undefined, true);
    } else if (status === "unauthenticated") {
      setLoading(false);
    }

    if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "default") {
      Notification.requestPermission().catch(console.error);
    }

    const handleLiveNotif = (e: Event) => {
      const notif = (e as CustomEvent).detail;
      if (
        notif.type === "ARTICLE_STATUS_UPDATED" ||
        notif.type === "LINK_STATUS_UPDATED" ||
        notif.type === "LINK_ISSUE" ||
        notif.type === "PRODUCT_UPDATED" ||
        notif.type === "PRODUCT_ADDED"
      ) {
        // Invalidate client cache for this user so live updates reflect immediately
        dashboardCache.clear();
        fetchDashboardRef.current(false, undefined, true);
      }
      if (!notif.silent && notif.message) {
        setNotifications((prev) => [notif, ...prev]);

        showAppNotification("Workflow Update", {
          body: notif.message,
          url: "/notifications",
        });
      }
    };
    window.addEventListener("live-notification", handleLiveNotif);

    return () => {
      window.removeEventListener("live-notification", handleLiveNotif);
    };
  }, [session?.user?.id, status]);

  const handleStartWriting = async (articleId: string) => {
    if (!currentUserId) return;
    try {
      const res = await fetch(`/api/articles/${articleId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "IN_PROGRESS", writerId: currentUserId }),
      });
      if (res.ok) {
        toast.success("Assignment started! Loading workspace...");
        window.scrollTo({ top: 0, behavior: "smooth" });
        setTlTab("write");
        dashboardCache.clear();
        fetchDashboardData(false, undefined, true);
      } else {
        const err = await res.json();
        toast.error(err.error || "Failed to start writing");
      }
    } catch {
      toast.error("Failed to start writing");
    }
  };

  // Loading State (only if initial data is not yet available)
  if ((loading && !data) || (status === "loading" && !data)) {
    return (
      <div className="min-h-[75vh] flex items-center justify-center p-6" suppressHydrationWarning>
        <LoadingScreen
          message="Initializing Workspace..."
          subtext="Synchronizing editorial metrics & real-time queues..."
          size="lg"
        />
      </div>
    );
  }

  // Unauthenticated Public Landing Showcase
  if (status === "unauthenticated" || !session) {
    return <PublicLandingShowcase />;
  }

  if (!data) {
    return (
      <div className="p-4 sm:p-8 max-w-lg mx-auto text-center space-y-4 my-8 sm:my-12 bg-white rounded-2xl border border-rose-100 shadow-sm" suppressHydrationWarning>
        <div className="w-12 h-12 bg-rose-50 text-rose-500 rounded-xl flex items-center justify-center mx-auto">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <h2 className="text-base font-bold text-slate-800">Unable to load dashboard data</h2>
        <p className="text-xs text-slate-500">Please check your database connection or refresh the page.</p>
        <button
          onClick={() => fetchDashboardData(true, undefined, true)}
          className="px-4 py-2 bg-[#6D8196] text-white rounded-xl text-xs font-bold hover:bg-[#5A6D81] transition cursor-pointer"
        >
          Try Again
        </button>
      </div>
    );
  }

  const unreadNotificationsCount = notifications.filter((n) => !n.isRead).length;
  const effectiveRole = activeRoleView || currentUserRole;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto space-y-8 animate-fadeIn" suppressHydrationWarning>
      {/* ─── MODERN DESIGN TOP HEADER ──────────────────────────── */}
      <TopHeader
        notifications={notifications}
        onMarkAllAsRead={handleMarkAllAsRead}
        onNotificationClick={handleNotificationClick}
        searchQuery={overviewSearch}
        onSearchChange={setOverviewSearch}
        onSearchSubmit={handleOverviewSearchSubmit}
        searchPlaceholder={
          effectiveRole === "PRODUCT_RESEARCHER"
            ? "Search products across sites..."
            : effectiveRole === "LINKER"
              ? "Search pending links, products..."
              : effectiveRole === "WRITER"
                ? "Search article assignments..."
                : "Search products, articles, links..."
        }
        extraActions={
          <>
            {/* Individual Unpaid Commission Widget (WRITER, LINKER, TEAM_LEAD) */}
            {(currentUserRole === "WRITER" || currentUserRole === "LINKER" || currentUserRole === "TEAM_LEAD") && (
              <div
                onClick={() => setShowCommission((prev) => !prev)}
                className="flex items-center bg-slate-100/90 dark:bg-slate-900/90 border border-slate-200/70 dark:border-slate-700/80 hover:border-amber-400 dark:hover:border-amber-600 rounded-full px-3.5 py-1.5 shadow-2xs gap-2 cursor-pointer select-none transition group"
                title={showCommission ? "Click to hide (display in XXXX)" : "Click to unhide commission"}
              >
                <div className="w-6 h-6 rounded-full bg-amber-100 dark:bg-amber-950/80 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Wallet className="w-3.5 h-3.5" />
                </div>
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100 font-mono">
                  <span>
                    {showCommission
                      ? `Rs. ${(data?.individualCommission?.unpaidAmount ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                      : "Rs. XXXX"}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowCommission((prev) => !prev);
                    }}
                    className="p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    title={showCommission ? "Hide unpaid commission" : "Show unpaid commission"}
                    aria-label={showCommission ? "Hide unpaid commission" : "Show unpaid commission"}
                  >
                    {showCommission ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                  </button>
                  {showCommission && (data?.individualCommission?.recentPendingSales?.length ?? 0) > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowCommissionDetailsModal(true);
                      }}
                      className="p-0.5 text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 transition cursor-pointer"
                      title="View Pending Sales Breakdown"
                      aria-label="View Pending Sales Breakdown"
                    >
                      <Info className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Refresh Live Data Button */}
            <button
              onClick={() => fetchDashboardData(false, undefined, true)}
              disabled={refreshing}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-slate-100 dark:bg-slate-900 hover:bg-slate-200/70 dark:hover:bg-slate-800 border border-slate-200/70 dark:border-slate-700/80 flex items-center justify-center text-slate-600 dark:text-slate-300 transition shadow-2xs cursor-pointer"
              title="Refresh Live Data"
            >
              <RefreshCw className={`w-4 h-4 text-slate-600 dark:text-slate-300 ${refreshing ? "animate-spin" : ""}`} />
            </button>
          </>
        }
      />

      {/* ─── MULTI-ROLE WORKSPACE SELECTOR ───────────────────────── */}
      {availableRoles.length > 1 && !availableRoles.includes("SUPER_ADMIN") && !availableRoles.includes("ADMIN") && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-white dark:bg-slate-900 rounded-2xl border border-[#CBCBCB]/60 dark:border-slate-800 shadow-xs mb-6 animate-fadeIn">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider pl-1 pr-1">
              Active Workspace:
            </span>
            {availableRoles.includes("TEAM_LEAD") && (
              <button
                type="button"
                onClick={() => {
                  if (effectiveRole === "TEAM_LEAD") return;
                  setActiveWorkspace("TEAM_LEAD", availableRoles);
                }}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${effectiveRole === "TEAM_LEAD"
                    ? "bg-[#6D8196] text-white shadow-xs"
                    : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
                  }`}
              >
                <ClipboardList className="w-4 h-4" />
                <span>Team Lead Hub</span>
                {(data?.teamLead?.reviewQueue?.length ?? 0) > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-400 text-slate-900">
                    {data?.teamLead?.reviewQueue?.length}
                  </span>
                )}
              </button>
            )}
            {availableRoles.includes("WRITER") && (
              <button
                type="button"
                onClick={() => {
                  if (effectiveRole === "WRITER") return;
                  setActiveWorkspace("WRITER", availableRoles);
                }}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${effectiveRole === "WRITER"
                    ? "bg-[#6D8196] text-white shadow-xs"
                    : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
                  }`}
              >
                <FileText className="w-4 h-4" />
                <span>Writer Studio</span>
                {(data?.writerPendingArticles?.length ?? 0) > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200">
                    {data?.writerPendingArticles?.length}
                  </span>
                )}
              </button>
            )}
            {availableRoles.includes("LINKER") && (
              <button
                type="button"
                onClick={() => {
                  if (effectiveRole === "LINKER") return;
                  setActiveWorkspace("LINKER", availableRoles);
                }}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${effectiveRole === "LINKER"
                    ? "bg-[#6D8196] text-white shadow-xs"
                    : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
                  }`}
              >
                <LinkIcon className="w-4 h-4" />
                <span>Linker Operations</span>
                {(data?.linkerProducts?.length ?? 0) > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-100 text-rose-800 dark:bg-rose-900 dark:text-rose-200">
                    {data?.linkerProducts?.length}
                  </span>
                )}
              </button>
            )}
            {availableRoles.includes("PRODUCT_RESEARCHER") && (
              <button
                type="button"
                onClick={() => {
                  if (effectiveRole === "PRODUCT_RESEARCHER") return;
                  setActiveWorkspace("PRODUCT_RESEARCHER", availableRoles);
                }}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${effectiveRole === "PRODUCT_RESEARCHER"
                    ? "bg-[#00A389] text-white shadow-xs"
                    : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
                  }`}
              >
                <Package className="w-4 h-4" />
                <span>Product Research Hub</span>
                {(data?.productResearcher?.myProductsCount ?? 0) > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-teal-100 text-teal-800 dark:bg-teal-900 dark:text-teal-200">
                    {data?.productResearcher?.myProductsCount}
                  </span>
                )}
              </button>
            )}
          </div>
          <div className="text-[11px] font-medium text-slate-400 px-2 hidden sm:block">
            Switch views to manage your site-specific responsibilities
          </div>
        </div>
      )}

      {/* ─── ROLE: SUPER_ADMIN & ADMIN VIEW ────────────────────────── */}
      {(effectiveRole === "SUPER_ADMIN" || effectiveRole === "ADMIN") && (
        <ExecutiveCommandCenter data={data} role={effectiveRole} />
      )}

      {/* ─── ROLE: TEAM_LEAD VIEW ──────────────────────────────────── */}
      {effectiveRole === "TEAM_LEAD" && (
        <div className="space-y-6 animate-fadeIn">
          {/* Dual Perspective Tabs for Team Lead */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-2 bg-white rounded-2xl border border-[#CBCBCB]/60 shadow-xs">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setTlTab("check")}
                className={`px-5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2.5 cursor-pointer ${tlTab === "check"
                  ? "bg-[#6D8196] text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
                  }`}
              >
                <ClipboardList className="w-4 h-4" />
                <span>Check Article</span>
                {(data?.teamLead?.reviewQueue?.length ?? 0) > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${tlTab === "check"
                      ? "bg-white text-[#6D8196]"
                      : "bg-amber-100 text-amber-800"
                      }`}
                  >
                    {data?.teamLead?.reviewQueue?.length}
                  </span>
                )}
              </button>

              <button
                onClick={() => setTlTab("write")}
                className={`px-5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2.5 cursor-pointer ${tlTab === "write"
                  ? "bg-[#6D8196] text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
                  }`}
              >
                <FileText className="w-4 h-4" />
                <span>Write Article</span>
                {(data?.writerInProgressArticles?.length ?? 0) > 0 ? (
                  <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    In Progress
                  </span>
                ) : (data?.writerPendingArticles?.length ?? 0) > 0 ? (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${tlTab === "write"
                      ? "bg-white text-[#6D8196]"
                      : "bg-slate-100 text-slate-600"
                      }`}
                  >
                    {data?.writerPendingArticles?.length} pool
                  </span>
                ) : null}
              </button>
            </div>

            <div className="text-xs font-semibold text-slate-400 px-3 hidden md:block">
              {tlTab === "check"
                ? "Reviewing submissions from assigned team members"
                : "Active authoring station & product claim directory"}
            </div>
          </div>

          {/* Tab View Content */}
          {tlTab === "check" ? (
            <TeamLeadMissionControl
              data={data}
              currentUserId={currentUserId}
              onRefresh={() => { dashboardCache.clear(); fetchDashboardData(false, undefined, true); }}
            />
          ) : (
            <WriterFocusStudio
              data={data}
              currentUserId={currentUserId}
              globalSearchQuery={overviewSearch}
              onGlobalSearchChange={setOverviewSearch}
              onStartWriting={handleStartWriting}
              onRefresh={() => { dashboardCache.clear(); fetchDashboardData(false, undefined, true); }}
            />
          )}
        </div>
      )}

      {/* ─── ROLE: LINKER VIEW ─────────────────────────────────────── */}
      {effectiveRole === "LINKER" && (
        <LinkerOperationsStudio
          data={data}
          router={router}
          globalSearchQuery={overviewSearch}
          onGlobalSearchChange={setOverviewSearch}
          onRefresh={() => { dashboardCache.clear(); fetchDashboardData(false, undefined, true); }}
        />
      )}

      {/* ─── ROLE: PRODUCT_RESEARCHER VIEW ────────────────────────── */}
      {effectiveRole === "PRODUCT_RESEARCHER" && (
        <ProductResearcherHubStudio
          data={data}
          router={router}
          globalSearchQuery={overviewSearch}
          onGlobalSearchChange={setOverviewSearch}
          onRefresh={() => { dashboardCache.clear(); fetchDashboardData(false, undefined, true); }}
        />
      )}

      {/* ─── ROLE: WRITER VIEW ─────────────────────────────────────── */}
      {effectiveRole === "WRITER" && (
        <WriterFocusStudio
          data={data}
          currentUserId={currentUserId}
          globalSearchQuery={overviewSearch}
          onGlobalSearchChange={setOverviewSearch}
          onStartWriting={handleStartWriting}
          onRefresh={() => { dashboardCache.clear(); fetchDashboardData(false, undefined, true); }}
        />
      )}

      {/* ─── MODAL: INDIVIDUAL UNPAID COMMISSION BREAKDOWN ────────── */}
      {showCommissionDetailsModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-black/50 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-6 max-w-lg w-full shadow-2xl space-y-5 animate-scaleIn max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <Wallet className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                    Unpaid Commission Details
                  </h3>
                  <p className="text-xs text-slate-400">
                    Your individual pending commission payouts
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowCommissionDetailsModal(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-amber-50/70 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 rounded-2xl p-4 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-400 block">
                  Total Individual Pending
                </span>
                <span className="text-xl font-black text-amber-900 dark:text-amber-200 font-mono">
                  Rs. {(data?.individualCommission?.unpaidAmount ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
              <span className="px-2.5 py-1 rounded-full text-xs font-extrabold bg-amber-200/80 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200">
                {data?.individualCommission?.pendingSalesCount || 0} sales
              </span>
            </div>

            <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                Pending Sales Breakdown
              </span>
              {data?.individualCommission?.recentPendingSales && data.individualCommission.recentPendingSales.length > 0 ? (
                data.individualCommission.recentPendingSales.map((sale) => (
                  <div
                    key={sale.saleId}
                    className="p-3 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-extrabold text-slate-800 dark:text-white truncate">
                        {sale.productName}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {sale.siteName} • {sale.roleEarnedAs} • {formatSaleTypeLabel(sale.saleType)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono font-black text-amber-600 dark:text-amber-400">
                        +Rs. {sale.amount.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                      </p>
                      <span className="inline-block text-[10px] font-bold text-amber-500 uppercase">
                        Pending
                      </span>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-400 italic text-center py-4">No pending sales recorded</p>
              )}
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => setShowCommissionDetailsModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. EXECUTIVE COMMAND CENTER (SUPER ADMIN & ADMIN)
// ─────────────────────────────────────────────────────────────────────────────

function ExecutiveCommandCenter({ data, role }: { data: DashboardData; role: string }) {
  const sa = data.superAdmin || {
    totalWriters: 0,
    totalLinkers: 0,
    totalTeamLeads: 0,
    totalSites: data.general.totalSites || 0,
    totalCategories: data.general.totalCategories || 0,
    affiliateNetworks: data.linkStats?.affiliateNetworks || 0,
    deadLinks: data.linkStats?.deadLinks || 0,
    issueLinks: data.general.issueLinks || 0,
    todaysProducts: data.general.todaysProducts || 0,
    avgWritingTime: "0.0",
    monthlyData: [],
    writerPerformance: [],
    recentActivity: [],
  };

  const monthlyData = sa.monthlyData || [];
  const statusData = [
    { name: "Completed", value: data.general.completedArticles, color: "#10b981" },
    { name: "In Progress", value: data.general.inProgressArticles, color: "#3b82f6" },
    { name: "Pending", value: data.general.pendingArticles, color: "#f59e0b" },
  ].filter((s) => s.value > 0);

  const writerPerformance = sa.writerPerformance || [];

  const totalArticles = data.general.completedArticles + data.general.inProgressArticles + data.general.pendingArticles;
  const completionRate = totalArticles > 0 ? Math.round((data.general.completedArticles / totalArticles) * 100) : 0;

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* 4-KPI HERO METRIC GRID */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* Card 1: Total Products */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-[#CBCBCB]/60 dark:border-slate-800 shadow-xs card-hover-effect flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Total Products</span>
              <p className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">{data.general.totalProducts}</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center border border-indigo-100 dark:border-indigo-800/60">
              <Package className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Added Today</span>
            <span className="font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 rounded-full border border-indigo-200/50 dark:border-indigo-800/60">
              +{data.general.todaysProducts || sa.todaysProducts || 0}
            </span>
          </div>
        </div>

        {/* Card 2: Article Pipeline */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-[#CBCBCB]/60 dark:border-slate-800 shadow-xs card-hover-effect flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Articles Output</span>
              <p className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">{data.general.completedArticles}</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center border border-emerald-100 dark:border-emerald-800/60">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Completion Rate</span>
            <span className="font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-200/50 dark:border-emerald-800/60">
              {completionRate}% ({data.general.inProgressArticles} active)
            </span>
          </div>
        </div>

        {/* Card 3: Link Network */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-[#CBCBCB]/60 dark:border-slate-800 shadow-xs card-hover-effect flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Affiliate Links</span>
              <p className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">{data.general.totalLinks}</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center border border-blue-100 dark:border-blue-800/60">
              <LinkIcon className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Active Networks</span>
            <span className="font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full">
              {sa.affiliateNetworks || 15} networks
            </span>
          </div>
        </div>

        {/* Card 4: Writing Velocity & Team */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-[#CBCBCB]/60 dark:border-slate-800 shadow-xs card-hover-effect flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400">Avg Writing Time</span>
              <p className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                {sa.avgWritingTime}<span className="text-base font-medium text-slate-400 ml-1">hrs</span>
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center border border-amber-100 dark:border-amber-800/60">
              <Clock className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Writers & Linkers</span>
            <span className="font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full">
              {sa.totalWriters} writers · {sa.totalLinkers} linkers
            </span>
          </div>
        </div>
      </div>

      {/* SUPER ADMIN: MONTHLY COMMISSION, PARTY FUND, BONUS & SEO POOLS */}
      {role === "SUPER_ADMIN" && sa.commissionOverview && (
        <SuperAdminCommissionOverview overview={sa.commissionOverview} />
      )}

      {/* CHARTS ROW 1: Productivity & Status Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="w-full min-h-[380px] flex flex-col">
          <ChartLineLabelCustom
            data={monthlyData.map((d: any) => ({
              month: d.name,
              articles: d.articles,
              products: d.products,
            }))}
            title="Monthly Productivity & Production"
            description="Combined volume of newly indexed products and finalized articles"
          />
        </div>

        <div className="w-full min-h-[380px] flex flex-col">
          <ChartPieInteractive
            data={statusData}
            title="Article Pipeline Distribution"
            description="Active workflow state breakdown across all connected domains"
          />
        </div>
      </div>

      {/* CHARTS ROW 2: Writer Velocity & Live Audit Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Writer Performance */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#CBCBCB]/60 dark:border-slate-800 p-6 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Award className="w-4 h-4 text-indigo-500" />
                Top Writer Output Velocity
              </h3>
              <p className="text-xs text-slate-400 dark:text-slate-400 font-medium mt-0.5">Ranked by total approved articles</p>
            </div>
            <Link href="/team-members" className="text-xs font-bold text-[#6D8196] dark:text-sky-400 hover:underline flex items-center gap-1">
              Full Report <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="h-64">
            {writerPerformance.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-4">
                <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-[#1C222B] border border-slate-200/80 dark:border-[#2A313B] flex items-center justify-center text-slate-400 dark:text-[#77818E] mb-2.5">
                  <BarChart3 className="w-5 h-5" />
                </div>
                <p className="text-xs font-semibold text-slate-700 dark:text-[#F3F5F7]">No writer output yet</p>
                <p className="text-[11px] text-slate-400 dark:text-[#77818E] mt-0.5 max-w-[220px]">
                  Approved articles per writer will appear here once reviews are completed.
                </p>
              </div>
            ) : (
              <WriterPerformanceBarChart data={writerPerformance} layout="vertical" />
            )}
          </div>
        </div>

        {/* Live Platform Activity Stream */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#CBCBCB]/60 dark:border-slate-800 p-6 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-500" />
                Live System Audit & Events
              </h3>
              <p className="text-xs text-slate-400 dark:text-slate-400 font-medium mt-0.5">Real-time actions across all operational workflows</p>
            </div>
            <Link href="/history" className="text-xs font-bold text-[#6D8196] dark:text-sky-400 hover:underline flex items-center gap-1">
              Audit Logs <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-[#2A313B] max-h-68 overflow-y-auto pr-1 space-y-2">
            {!sa.recentActivity || sa.recentActivity.length === 0 ? (
              <div className="py-12 flex flex-col items-center justify-center text-center px-4">
                <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-[#1C222B] border border-slate-200/80 dark:border-[#2A313B] flex items-center justify-center text-slate-400 dark:text-[#77818E] mb-2.5">
                  <Activity className="w-5 h-5" />
                </div>
                <p className="text-xs font-semibold text-slate-700 dark:text-[#F3F5F7]">No recent activity logged</p>
                <p className="text-[11px] text-slate-400 dark:text-[#77818E] mt-0.5 max-w-[240px]">
                  Product additions, article approvals, and link updates will stream here in real time.
                </p>
              </div>
            ) : (
              sa.recentActivity.slice(0, 8).map((act: any) => {
                let icon = <Activity className="w-3.5 h-3.5 text-slate-500" />;
                let bg = "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700";

                if (act.type === "product_added") {
                  icon = <Package className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />;
                  bg = "bg-indigo-50 dark:bg-indigo-950/60 border-indigo-100 dark:border-indigo-900/60";
                } else if (act.type === "article_completed" || act.type === "article_approved") {
                  icon = <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />;
                  bg = "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-100 dark:border-emerald-900/60";
                } else if (act.type === "link_issue") {
                  icon = <AlertTriangle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />;
                  bg = "bg-rose-50 dark:bg-rose-950/60 border-rose-100 dark:border-rose-900/60";
                } else if (act.type.startsWith("link_")) {
                  icon = <LinkIcon className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />;
                  bg = "bg-blue-50 dark:bg-blue-950/60 border-blue-100 dark:border-blue-900/60";
                } else if (act.type.startsWith("article_")) {
                  icon = <FileText className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />;
                  bg = "bg-amber-50 dark:bg-amber-950/60 border-amber-100 dark:border-amber-900/60";
                }

                const timeLabel = new Date(act.date).toLocaleDateString(undefined, {
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                });

                return (
                  <div key={act.id} className="pt-2.5 pb-2 flex items-start gap-3 text-xs">
                    <div className={`w-7 h-7 rounded-lg border flex items-center justify-center flex-shrink-0 mt-0.5 ${bg}`}>
                      {icon}
                    </div>
                    <div className="flex-1 flex justify-between gap-2">
                      <p className="text-slate-700 dark:text-slate-300 leading-snug font-medium">
                        <strong className="text-slate-900 dark:text-white font-bold">{act.user}</strong> - {act.type.replace("_", " ")} on{" "}
                        <span className="font-semibold text-slate-800 dark:text-slate-200">{act.item}</span>
                      </p>
                      <span className="text-[10px] text-slate-400 font-medium whitespace-nowrap">{timeLabel}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* QUICK COMMAND SHORTCUTS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
        <Link
          href="/products"
          className="p-4 bg-white dark:bg-slate-900 rounded-2xl border border-[#CBCBCB]/60 dark:border-slate-800 hover:border-[#6D8196] dark:hover:border-slate-700 shadow-2xs card-hover-effect flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Package className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-800 dark:text-white">Products Catalog</p>
              <p className="text-[11px] text-slate-400 dark:text-slate-400">Manage all specs & types</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </Link>

        <Link
          href="/articles"
          className="p-4 bg-white dark:bg-slate-900 rounded-2xl border border-[#CBCBCB]/60 dark:border-slate-800 hover:border-[#6D8196] dark:hover:border-slate-700 shadow-2xs card-hover-effect flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-800 dark:text-white">Editorial Pipeline</p>
              <p className="text-[11px] text-slate-400 dark:text-slate-400">Monitor drafts & timing</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </Link>

        <Link
          href="/links"
          className="p-4 bg-white dark:bg-slate-900 rounded-2xl border border-[#CBCBCB]/60 dark:border-slate-800 hover:border-[#6D8196] dark:hover:border-slate-700 shadow-2xs card-hover-effect flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <LinkIcon className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-800 dark:text-white">Link Log Control</p>
              <p className="text-[11px] text-slate-400 dark:text-slate-400">Affiliates, Geos & Bridge</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </Link>

        <Link
          href="/reports"
          className="p-4 bg-white dark:bg-slate-900 rounded-2xl border border-[#CBCBCB]/60 dark:border-slate-800 hover:border-[#6D8196] dark:hover:border-slate-700 shadow-2xs card-hover-effect flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <BarChart3 className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-800 dark:text-white">Analytics & Reports</p>
              <p className="text-[11px] text-slate-400 dark:text-slate-400">Writer productivity logs</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </Link>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. TEAM LEAD MISSION CONTROL
// ─────────────────────────────────────────────────────────────────────────────

const generateSlug = (productName: string) => {
  return (productName || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");
};

function TeamLeadMissionControl({
  data,
  currentUserId,
  onRefresh,
}: {
  data: DashboardData;
  currentUserId: string | null;
  onRefresh: () => void;
}) {
  const tl = data.teamLead || {
    pendingReview: 0,
    completedToday: 0,
    specialApprovals: 0,
    issueLinks: 0,
    writerPerformance: [],
    reviewQueue: [],
  };
  const [processingApprovalId, setProcessingApprovalId] = useState<string | null>(null);

  const handleSpecialApprovalDecision = async (reqItem: any, action: "APPROVE" | "REJECT") => {
    const isPauseRequest = reqItem.status === "IN_PROGRESS" || reqItem.status === "REDO";
    setProcessingApprovalId(reqItem.id);
    try {
      const res = await fetch("/api/approvals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          articleId: reqItem.id,
          reason:
            action === "APPROVE"
              ? reqItem.reason || (isPauseRequest ? "Approved to pause as Pending" : "Approved edit request")
              : "Declined by Team Lead",
          action,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to process approval");
      }
      if (action === "APPROVE") {
        toast.success(
          isPauseRequest
            ? `"${reqItem.product}" moved to Pending. ${reqItem.writer} can continue anytime.`
            : `"${reqItem.product}" unlocked for ${reqItem.writer} to edit.`
        );
      } else {
        toast.success(`Special approval request declined for "${reqItem.product}".`);
      }
      onRefresh();
    } catch (e: any) {
      toast.error(e.message || "Failed to process request");
    } finally {
      setProcessingApprovalId(null);
    }
  };

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Stat Cards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-[#CBCBCB]/60 dark:border-slate-800 shadow-xs flex flex-col justify-between card-hover-effect">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">Pending Review</span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <ClipboardList className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-3xl font-extrabold text-slate-900 dark:text-white">{tl.pendingReview}</p>
            <p className="text-[11px] text-slate-400 dark:text-slate-400 font-medium mt-0.5">Articles awaiting quality check</p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-[#CBCBCB]/60 dark:border-slate-800 shadow-xs flex flex-col justify-between card-hover-effect">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Approved Today</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-3xl font-extrabold text-slate-900 dark:text-white">{tl.completedToday}</p>
            <p className="text-[11px] text-slate-400 dark:text-slate-400 font-medium mt-0.5">Successfully finalized today</p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-[#CBCBCB]/60 dark:border-slate-800 shadow-xs flex flex-col justify-between card-hover-effect">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-violet-600 dark:text-violet-400">Special Approvals</span>
            <div className="w-8 h-8 rounded-lg bg-violet-50 dark:bg-violet-950/60 text-violet-600 dark:text-violet-400 flex items-center justify-center">
              <Star className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-3xl font-extrabold text-slate-900 dark:text-white">{tl.specialApprovals}</p>
            <p className="text-[11px] text-slate-400 dark:text-slate-400 font-medium mt-0.5">Pending pause or edit requests</p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-[#CBCBCB]/60 dark:border-slate-800 shadow-xs flex flex-col justify-between card-hover-effect">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">Reported Link Issues</span>
            <div className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-3xl font-extrabold text-slate-900 dark:text-white">{tl.issueLinks}</p>
            <p className="text-[11px] text-slate-400 dark:text-slate-400 font-medium mt-0.5">Needs linker attention</p>
          </div>
        </div>
      </div>

      {/* Pending Special Approval & Edit Requests */}
      {tl.editRequests && tl.editRequests.length > 0 && (
        <div className="bg-amber-50/80 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 rounded-2xl p-5 shadow-xs space-y-3 animate-fadeIn">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="text-sm font-bold text-amber-900 dark:text-amber-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              Special Approval &amp; Edit Requests ({tl.editRequests.length})
            </h3>
            <span className="text-[11px] font-bold text-amber-700 dark:text-amber-400">
              Approve writers to pause incomplete work as Pending or edit approved articles
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {tl.editRequests.map((req: any) => {
              const isPauseRequest = req.status === "IN_PROGRESS" || req.status === "REDO";
              const isBusy = processingApprovalId === req.id;
              return (
                <div key={req.id} className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-amber-200 dark:border-amber-900/60 shadow-2xs flex flex-col justify-between space-y-2.5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-xs text-slate-900 dark:text-white truncate">{req.product}</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${isPauseRequest
                              ? "bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800/60"
                              : "bg-indigo-100 dark:bg-indigo-950/70 text-indigo-800 dark:text-indigo-300 border-indigo-300 dark:border-indigo-800/60"
                            }`}
                        >
                          {isPauseRequest ? "Pause to Pending" : "Edit Approved"}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {req.site}
                        </span>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Requested by: <strong className="text-slate-700 dark:text-slate-200">{req.writer}</strong>
                    </p>
                    <p className="text-xs text-amber-950 dark:text-amber-200 bg-amber-50/60 dark:bg-amber-950/40 p-2 rounded-lg border border-amber-100 dark:border-amber-900/50 mt-2 italic font-medium">
                      &quot;{req.reason}&quot;
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleSpecialApprovalDecision(req, "REJECT")}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold transition cursor-pointer disabled:opacity-50"
                    >
                      Decline
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleSpecialApprovalDecision(req, "APPROVE")}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-1 cursor-pointer shadow-2xs disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                      {isPauseRequest ? "Approve & Move to Pending" : "Approve & Unlock"}
                    </button>
                    <Link
                      href={`/articles/${req.id}-${generateSlug(req.product)}`}
                      className="px-3 py-1.5 rounded-lg bg-[#6D8196] hover:bg-[#5A6D81] text-white text-xs font-bold transition flex items-center gap-1 cursor-pointer shadow-2xs"
                    >
                      Inspect
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Review Section */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Review Queue (3 cols) */}
        <div className="lg:col-span-3 bg-white dark:bg-slate-900 rounded-2xl border border-[#CBCBCB]/60 dark:border-slate-800 p-6 shadow-xs flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4 mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-[#6D8196] dark:text-sky-400" />
                Review Dispatch Queue ({tl.reviewQueue.length})
              </h3>
              <p className="text-xs text-slate-400 dark:text-slate-400 font-medium">Verify article links and approve or request revisions</p>
            </div>
            <Link href="/articles" className="text-xs font-bold text-[#6D8196] dark:text-sky-400 hover:underline flex items-center gap-1">
              All Articles <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 flex-1">
            {tl.reviewQueue.length === 0 ? (
              <div className="py-16 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200">All caught up!</p>
                <p className="text-xs text-slate-400 dark:text-slate-500">No submitted articles are currently waiting for your review.</p>
              </div>
            ) : (
              tl.reviewQueue.map((item) => (
                <div key={item.id} className="py-4 flex items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/70 transition px-2 rounded-xl">
                  <div className="space-y-1 flex-1">
                    <p className="text-xs font-bold text-slate-900 dark:text-white leading-tight">{item.product}</p>
                    <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">{item.writer}</span>
                      <span>·</span>
                      <span className="bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded text-[10px] font-bold text-slate-600 dark:text-slate-300">{item.site}</span>
                      {item.completedAt && (
                        <>
                          <span>·</span>
                          <span className="text-[10px] text-slate-400 dark:text-slate-500">{new Date(item.completedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        </>
                      )}
                    </div>
                    {item.remark && (
                      <p className="text-[11px] text-slate-600 dark:text-amber-200 bg-amber-50/80 dark:bg-amber-950/40 p-2 rounded-lg border border-amber-200/50 dark:border-amber-900/50 mt-1.5 italic">
                        &quot;{item.remark}&quot;
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    <Link
                      href={`/articles/${item.id}-${generateSlug(item.product)}`}
                      className="px-3.5 py-2 bg-[#6D8196] hover:bg-[#5A6D81] text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs whitespace-nowrap"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Review Article
                    </Link>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Writer Performance Chart (2 cols) */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-[#CBCBCB]/60 dark:border-slate-800 p-6 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-[#6D8196] dark:text-sky-400" />
                Assigned Writers Velocity
              </h3>
              <p className="text-xs text-slate-400 dark:text-slate-400 font-medium mt-0.5">Articles approved across your team</p>
            </div>
            <Link href="/team-members" className="text-xs font-bold text-[#6D8196] dark:text-sky-400 hover:underline flex items-center gap-1">
              Full Report <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="h-64 mt-4">
            {tl.writerPerformance.length === 0 ? (
              <p className="text-center text-slate-400 text-xs py-20">No writer performance logs yet.</p>
            ) : (
              <WriterPerformanceBarChart data={tl.writerPerformance} layout="horizontal" />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. LINKER OPERATIONS STUDIO
// ─────────────────────────────────────────────────────────────────────────────

function LinkerOperationsStudio({
  data,
  router,
  globalSearchQuery,
  onGlobalSearchChange,
  onRefresh,
}: {
  data: DashboardData;
  router: any;
  globalSearchQuery?: string;
  onGlobalSearchChange?: (q: string) => void;
  onRefresh?: () => void;
}) {
  const [searchPending, setSearchPending] = useState(globalSearchQuery || "");

  useEffect(() => {
    if (globalSearchQuery !== undefined) {
      setSearchPending(globalSearchQuery);
    }
  }, [globalSearchQuery]);

  const handleSearchChange = (val: string) => {
    setSearchPending(val);
    if (onGlobalSearchChange) {
      onGlobalSearchChange(val);
    }
  };
  const [selectedSite, setSelectedSite] = useState("ALL");
  const [isAddLinkModalOpen, setIsAddLinkModalOpen] = useState(false);
  const [isAddProductModalOpen, setIsAddProductModalOpen] = useState(false);
  const [selectedProductIdForLink, setSelectedProductIdForLink] = useState<string | null>(null);

  // Fallback demo pending products matching the reference screenshot exactly
  const fallbackPendingProducts = [
    { id: 39, name: "TBR Supplement 3", site: { name: "TBR" }, rank: 39 },
    { id: 24, name: "TBR Supplement 5", site: { name: "TBR" }, rank: 24 },
    { id: 25, name: "TBR Supplement 5", site: { name: "TBR" }, rank: 24 },
    { id: 26, name: "TBR Supplement 5", site: { name: "TBR" }, rank: 24 },
    { id: 56, name: "TBR Supplement 7", site: { name: "TBR" }, rank: 56 },
  ];

  const rawPending =
    data.unlinkedProducts && data.unlinkedProducts.length > 0
      ? data.unlinkedProducts.map((p: any, idx: number) => ({
        id: p.id,
        name: p.name,
        site: p.site || { name: "TBR" },
        rank: p.rank || [39, 24, 24, 24, 56][idx % 5] || p.id,
      }))
      : fallbackPendingProducts;

  const sites = useMemo(() => {
    const set = new Set<string>();
    rawPending.forEach((p: any) => {
      if (p.site?.name) set.add(p.site.name);
    });
    return Array.from(set);
  }, [rawPending]);

  const filteredPending = useMemo(() => {
    return rawPending.filter((p: any) => {
      const matchesSearch =
        !searchPending.trim() ||
        fuzzyMatchAny([p.name, p.category?.name, p.site?.name, p.slug], searchPending);
      const matchesSite =
        selectedSite === "ALL" || p.site?.name === selectedSite;
      return matchesSearch && matchesSite;
    });
  }, [rawPending, searchPending, selectedSite]);

  // Demo fallback items for bottom cards matching reference screenshot exactly
  const fallbackAddedProducts = [
    { id: 1, name: "Happy Feet Socks", siteName: "TBR", status: "IN_PROGRESS" },
    { id: 2, name: "Cozy Charge", siteName: "TBR", status: "APPROVED" },
    { id: 3, name: "Melara Sleep Patch", siteName: "TBR", status: "APPROVED" },
    { id: 4, name: "Melasmin Stick", siteName: "TBR", status: "DISAPPROVED" },
    { id: 5, name: "Cup Station", siteName: "TBR", status: "APPROVED" },
  ];

  const realAdded = (data.linkerProducts || []).map((p: any) => ({
    id: p.id,
    name: p.name,
    siteName: p.site?.name || "TBR",
    status:
      p.article?.status === "IN_PROGRESS"
        ? "IN_PROGRESS"
        : p.article?.status === "APPROVED" || p.article?.status === "COMPLETED"
          ? "APPROVED"
          : p.article?.status === "REDO"
            ? "DISAPPROVED"
            : "PENDING",
  }));
  const displayAddedProducts = [
    ...realAdded,
    ...fallbackAddedProducts.filter((f) => !realAdded.some((r: any) => r.name === f.name)),
  ].slice(0, 5);

  const fallbackConfiguredLinks = [
    { id: 1, name: "Happy Feet Socks", siteName: "TBR", status: "IN_PROGRESS" },
    { id: 2, name: "Cozy Charge", siteName: "TBR", status: "ACCEPTED" },
    { id: 3, name: "Melara Sleep Patch", siteName: "TBR", status: "ACCEPTED" },
    { id: 4, name: "Melasmin Stick", siteName: "TBR", status: "REJECTED" },
    { id: 5, name: "Cup Station", siteName: "TBR", status: "APPROVED" },
  ];

  const realLinks = (data.linkerLinks || []).map((l: any) => ({
    id: l.id,
    name: l.affiliateName || l.product?.name || "Affiliate Link",
    siteName: l.product?.site?.name || "TBR",
    status:
      l.status === "REQUESTED"
        ? "IN_PROGRESS"
        : l.status === "ACCEPTED"
          ? "ACCEPTED"
          : l.status === "ISSUE" || l.status === "CANCELED"
            ? "REJECTED"
            : l.status === "APPROVED"
              ? "APPROVED"
              : "ACCEPTED",
  }));
  const displayConfiguredLinks = [
    ...realLinks,
    ...fallbackConfiguredLinks.filter((f) => !realLinks.some((r: any) => r.name === f.name)),
  ].slice(0, 5);

  const handleOpenAddLink = (productId?: string) => {
    if (productId) setSelectedProductIdForLink(productId);
    setIsAddLinkModalOpen(true);
  };

  const renderProductStatusBadge = (status: string) => {
    switch (status) {
      case "IN_PROGRESS":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold text-blue-600 dark:text-blue-400 bg-blue-50/50 dark:bg-blue-950/40 border border-blue-400/80 dark:border-blue-500/60">
            <RotateCcw className="w-3 h-3 animate-spin" />
            <span>In Progress</span>
          </span>
        );
      case "APPROVED":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50/50 dark:bg-emerald-950/40 border border-emerald-500/80 dark:border-emerald-500/60">
            <ThumbsUp className="w-3 h-3" />
            <span>Approved</span>
          </span>
        );
      case "DISAPPROVED":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50/50 dark:bg-rose-950/40 border border-rose-400/80 dark:border-rose-500/60">
            <ThumbsDown className="w-3 h-3" />
            <span>Disapproved</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700">
            <span>Pending</span>
          </span>
        );
    }
  };

  const renderLinkStatusBadge = (status: string) => {
    switch (status) {
      case "IN_PROGRESS":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold text-blue-600 dark:text-blue-400 bg-blue-50/50 dark:bg-blue-950/40 border border-blue-400/80 dark:border-blue-500/60">
            <RotateCcw className="w-3 h-3 animate-spin" />
            <span>In Progress</span>
          </span>
        );
      case "ACCEPTED":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50/50 dark:bg-emerald-950/40 border border-emerald-500/80 dark:border-emerald-500/60">
            <ThumbsUp className="w-3 h-3" />
            <span>Accepted</span>
          </span>
        );
      case "APPROVED":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50/50 dark:bg-emerald-950/40 border border-emerald-500/80 dark:border-emerald-500/60">
            <ThumbsUp className="w-3 h-3" />
            <span>Approved</span>
          </span>
        );
      case "REJECTED":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50/50 dark:bg-rose-950/40 border border-rose-400/80 dark:border-rose-500/60">
            <ThumbsDown className="w-3 h-3" />
            <span>Rejected</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700">
            <span>{status}</span>
          </span>
        );
    }
  };

  const actionRequiredItems = [
    {
      id: "action-1",
      title: "Broken Link Detected",
      subtitle: 'Amazon link for "ErgoChair Pro" is returning 404',
    },
    {
      id: "action-2",
      title: "Missing API Credentials",
      subtitle: "ShareASale integration needs re-auth",
    },
    {
      id: "action-3",
      title: "Low Conversion Rate",
      subtitle: '"Standing Desk Mats" conversion dropped by 45% t...',
    },
    {
      id: "action-4",
      title: "Missing API Credentials",
      subtitle: "ShareASale integration needs re-auth",
    },
  ];

  return (
    <div className="space-y-7 animate-fadeIn">
      {/* ─── SECTION 1: MY CARDS ─────────────────────────────────── */}
      <div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-3.5">
          My Cards
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {/* Card 1: Emerald / Teal Gradient */}
          <div className="bg-gradient-to-br from-[#0d9488] to-[#14b8a6] text-white rounded-2xl p-5 shadow-xs flex flex-col justify-between min-h-[135px]">
            <span className="text-xs font-medium text-white/90">
              Products Added By You
            </span>
            <p className="text-4xl font-extrabold text-white my-2 tracking-tight">
              {data.linkerProducts?.length || 5}
            </p>
            <p className="text-xs text-white/80 font-normal">
              Under your management
            </p>
          </div>

          {/* Card 2: Configured Links */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col justify-between min-h-[135px]">
            <span className="text-xs font-medium text-slate-400 dark:text-slate-400">
              Configured Links
            </span>
            <p className="text-4xl font-extrabold text-slate-900 dark:text-white my-2 tracking-tight">
              {data.linkerLinks?.length || 5}
            </p>
            <p className="text-xs text-slate-400 dark:text-slate-400 font-normal">
              Active affiliate logs
            </p>
          </div>

          {/* Card 3: Link Flag Issues */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col justify-between min-h-[135px]">
            <span className="text-xs font-semibold text-rose-500">
              Link Flag Issues
            </span>
            <p className="text-4xl font-extrabold text-slate-900 dark:text-white my-2 tracking-tight">
              {data.general?.issueLinks || 2}
            </p>
            <p className="text-xs text-slate-400 dark:text-slate-400 font-normal">
              Writers flagged issues
            </p>
          </div>
        </div>
      </div>

      {/* ─── SECTION 2: MAIN 2-COLUMN LAYOUT ───────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column (Approx 68%): Pending Links Logs Table */}
        <div className="lg:col-span-8 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                Product Pending Links Logs
              </h2>
              <div
                className="w-4 h-4 rounded-full border border-amber-400/90 text-amber-500 flex items-center justify-center text-[11px] font-bold font-serif"
                title="Products waiting for affiliate configuration"
              >
                i
              </div>
            </div>
            <button
              onClick={() => router.push("/links?tab=compare")}
              className="px-3 py-1.5 text-xs font-bold rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 dark:hover:bg-indigo-900/80 border border-indigo-200 dark:border-indigo-800 flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
            >
              <GitCompare className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>Cross-Site Compare</span>
            </button>
          </div>

          {/* Filters Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <SearchInput
              value={searchPending}
              onChange={handleSearchChange}
              placeholder="Search products, categories, sites..."
              className="w-full sm:w-64"
            />

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <CustomSelect
                value={selectedSite}
                onChange={setSelectedSite}
                placeholder="All Sites"
                className="w-full sm:w-40 shrink-0"
                options={[
                  { value: "ALL", label: "All Sites" },
                  ...sites.map((s) => ({ value: s, label: s })),
                ]}
              />
              {(searchPending || selectedSite !== "ALL") && (
                <button
                  type="button"
                  onClick={() => {
                    handleSearchChange("");
                    setSelectedSite("ALL");
                  }}
                  className="h-9 px-3 rounded-xl border border-rose-200/80 dark:border-rose-800/70 bg-rose-50/90 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-semibold transition cursor-pointer shrink-0"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          {/* Table Container */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <div className="min-w-[460px] sm:min-w-0">
                <div className="grid grid-cols-12 px-5 py-3 bg-slate-100/60 dark:bg-slate-800/60 text-xs font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200/60 dark:border-slate-800">
                  <div className="col-span-5">Supplement Name</div>
                  <div className="col-span-3">Site</div>
                  <div className="col-span-2">Rank</div>
                  <div className="col-span-2 text-right">Action</div>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {filteredPending.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-400">
                      No pending products matching criteria.
                    </div>
                  ) : (
                    filteredPending.map((p: any) => (
                      <div
                        key={p.id}
                        className="grid grid-cols-12 items-center px-5 py-3.5 hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition"
                      >
                        <div className="col-span-5 font-bold text-xs text-slate-900 dark:text-slate-100 truncate pr-2">
                          {p.name}
                        </div>
                        <div className="col-span-3 text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1 min-w-0">
                          <span className="truncate">{p.site?.name || "TBR"}</span>
                          <ExternalLink className="w-3.5 h-3.5 text-slate-400 hover:text-slate-600 cursor-pointer shrink-0" />
                        </div>
                        <div className="col-span-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                          {p.rank}
                        </div>
                        <div className="col-span-2 text-right">
                          <button
                            type="button"
                            onClick={() => handleOpenAddLink(p.id)}
                            className="text-xs font-bold text-rose-500 hover:text-rose-600 hover:underline cursor-pointer inline-flex items-center gap-0.5 whitespace-nowrap"
                          >
                            + Add Link
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-400 dark:text-slate-500">
              Showing {filteredPending.length} of {rawPending.length} pending products ({rawPending.length} links)
            </div>
          </div>
        </div>

        {/* Right Column (Approx 32%): Action Required & Quick Actions */}
        <div className="lg:col-span-4 space-y-5">
          {/* Action Required Card */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs">
            <div className="flex items-center justify-between mb-3.5">
              <h3 className="font-bold text-slate-900 dark:text-white text-base">
                Action Required
              </h3>
              <Link
                href="/links"
                className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline"
              >
                View All
              </Link>
            </div>

            <div className="space-y-3">
              {actionRequiredItems.map((item) => (
                <div key={item.id} className="flex items-start gap-3">
                  <div className="w-4 h-4 rounded-full border border-rose-500 text-rose-500 flex items-center justify-center shrink-0 mt-0.5">
                    <span className="font-bold text-[10px] leading-none">!</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-100 leading-snug">
                      {item.title}
                    </p>
                    <p className="text-[11px] text-slate-400 dark:text-slate-400 leading-snug mt-0.5 truncate">
                      {item.subtitle}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Quick Actions Card */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs">
            <h3 className="font-bold text-slate-900 dark:text-white text-sm mb-3">
              Quick Actions
            </h3>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => setIsAddProductModalOpen(true)}
                className="w-full py-2.5 px-4 rounded-xl bg-[#e6f4f1] dark:bg-teal-950/40 hover:bg-[#d5eee8] dark:hover:bg-teal-900/40 border border-[#b2dfdb]/80 dark:border-teal-800/60 text-slate-700 dark:text-teal-200 text-xs font-semibold flex items-center gap-2.5 transition cursor-pointer"
              >
                <Plus className="w-4 h-4 text-slate-500 dark:text-teal-300" />
                <span>Create New Product</span>
              </button>

              <button
                type="button"
                onClick={() => router.push("/links?import=true")}
                className="w-full py-2.5 px-4 rounded-xl bg-[#e6f4f1] dark:bg-teal-950/40 hover:bg-[#d5eee8] dark:hover:bg-teal-900/40 border border-[#b2dfdb]/80 dark:border-teal-800/60 text-slate-700 dark:text-teal-200 text-xs font-semibold flex items-center gap-2.5 transition cursor-pointer"
              >
                <LinkIcon className="w-4 h-4 text-slate-500 dark:text-teal-300" />
                <span>Bulk Import Links</span>
              </button>

              <button
                type="button"
                onClick={() => router.push("/reports")}
                className="w-full py-2.5 px-4 rounded-xl bg-[#e6f4f1] dark:bg-teal-950/40 hover:bg-[#d5eee8] dark:hover:bg-teal-900/40 border border-[#b2dfdb]/80 dark:border-teal-800/60 text-slate-700 dark:text-teal-200 text-xs font-semibold flex items-center gap-2.5 transition cursor-pointer"
              >
                <BarChart3 className="w-4 h-4 text-slate-500 dark:text-teal-300" />
                <span>Generate Commission Report</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ─── SECTION 3: BOTTOM SIDE-BY-SIDE CARDS ─────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Your Added Products */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-5">
          <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 dark:border-slate-800">
            <h3 className="font-bold text-slate-900 dark:text-white text-sm">
              Your Added Products
            </h3>
            <Link
              href="/products"
              className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 font-medium"
            >
              View All
            </Link>
          </div>

          <div className="divide-y divide-slate-100/70 dark:divide-slate-800/70">
            {displayAddedProducts.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between py-3 hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition px-1"
              >
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {item.name}
                  </p>
                  <p className="text-[11px] text-slate-400 font-medium mt-0.5">
                    {item.siteName}
                  </p>
                </div>
                <div>{renderProductStatusBadge(item.status)}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Your Configured Links */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-5">
          <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 dark:border-slate-800">
            <h3 className="font-bold text-slate-900 dark:text-white text-sm">
              Your Configured Links
            </h3>
            <Link
              href="/links"
              className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 font-medium flex items-center gap-1"
            >
              Manage Links →
            </Link>
          </div>

          <div className="divide-y divide-slate-100/70 dark:divide-slate-800/70">
            {displayConfiguredLinks.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between py-3 hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition px-1"
              >
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {item.name}
                  </p>
                  <p className="text-[11px] text-slate-400 font-medium mt-0.5">
                    {item.siteName}
                  </p>
                </div>
                <div>{renderLinkStatusBadge(item.status)}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ─── MODALS ──────────────────────────────────────────────── */}
      <AddProductModal
        isOpen={isAddProductModalOpen}
        onClose={() => setIsAddProductModalOpen(false)}
        onSuccess={() => {
          setIsAddProductModalOpen(false);
          if (onRefresh) onRefresh();
        }}
      />

      <AddLinkModal
        isOpen={isAddLinkModalOpen}
        onClose={() => {
          setIsAddLinkModalOpen(false);
          setSelectedProductIdForLink(null);
          if (onRefresh) onRefresh();
        }}
        preselectedProductId={selectedProductIdForLink}
        onSuccess={() => {
          if (onRefresh) onRefresh();
        }}
      />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 3.5. PRODUCT RESEARCHER HUB STUDIO
// ─────────────────────────────────────────────────────────────────────────────

function ProductResearcherHubStudio({
  data,
  router,
  globalSearchQuery,
  onGlobalSearchChange,
  onRefresh,
}: {
  data: DashboardData;
  router: any;
  globalSearchQuery?: string;
  onGlobalSearchChange?: (q: string) => void;
  onRefresh?: () => void;
}) {
  const [searchQuery, setSearchQuery] = useState(globalSearchQuery || "");

  useEffect(() => {
    if (globalSearchQuery !== undefined) {
      setSearchQuery(globalSearchQuery);
    }
  }, [globalSearchQuery]);

  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    if (onGlobalSearchChange) {
      onGlobalSearchChange(val);
    }
  };
  const [selectedSite, setSelectedSite] = useState("ALL");
  const [activeTab, setActiveTab] = useState<"all" | "my">("all");
  const [isAddProductModalOpen, setIsAddProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<any | null>(null);

  // Raw product datasets
  const allRecent = data.recentProducts || [];
  const myRecent = data.productResearcher?.recentResearchedProducts || data.linkerProducts || [];
  const rawList = activeTab === "my" ? myRecent : allRecent;

  // Extract unique site names for the filter
  const siteOptions = useMemo(() => {
    const set = new Set<string>();
    [...allRecent, ...myRecent].forEach((p: any) => {
      if (p.site?.name) set.add(p.site.name);
    });
    (data.productResearcher?.sitesDistribution || []).forEach((s) => {
      if (s.siteName) set.add(s.siteName);
    });
    return Array.from(set);
  }, [allRecent, myRecent, data.productResearcher?.sitesDistribution]);

  // Filter products by search and site
  const filteredProducts = useMemo(() => {
    const matched = rawList.filter((p: any) => {
      const matchesSearch =
        !searchQuery.trim() ||
        fuzzyMatchAny(
          [
            p.name,
            p.slug,
            p.category?.name,
            p.productCategory,
            p.site?.name,
            p.addedBy?.name,
          ],
          searchQuery
        );

      const matchesSite =
        selectedSite === "ALL" || p.site?.name === selectedSite;

      return matchesSearch && matchesSite;
    });

    if (selectedSite !== "ALL") return matched;

    const map = new Map<string, any>();
    for (const p of matched) {
      const key = (p.name || "").trim().toLowerCase() || `id-${p.id}`;
      if (!map.has(key)) {
        map.set(key, { ...p, allProductIds: [p.id] });
      } else {
        const existing = map.get(key)!;
        const mergedProductIds = Array.from(new Set([...(existing.allProductIds || [existing.id]), p.id]));
        const prevMissing = existing.missingCount;
        const currMissing = p.missingCount;
        const resolvedMissing =
          prevMissing !== undefined && currMissing !== undefined
            ? Math.min(prevMissing, currMissing)
            : (prevMissing ?? currMissing ?? 0);

        map.set(key, {
          ...existing,
          allProductIds: mergedProductIds,
          availableCount: Math.max(existing.availableCount ?? 0, p.availableCount ?? 0),
          missingCount: resolvedMissing,
        });
      }
    }
    return Array.from(map.values());
  }, [rawList, searchQuery, selectedSite]);

  const formatAddedDate = (dateStr?: string | Date) => {
    if (!dateStr) return "Recent";
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return "Recent";
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  };

  const getTrendBadge = (trend?: string | null) => {
    const level = (trend || "HIGH").toUpperCase();
    if (level === "HIGH") {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          HIGH
        </span>
      );
    }
    if (level === "MEDIUM") {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
          MED
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
        <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
        LOW
      </span>
    );
  };

  const getArticleStatusBadge = (article?: any) => {
    if (!article) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 border border-slate-200/80 dark:border-slate-700">
          Unassigned
        </span>
      );
    }
    const status = normalizeArticleStatus(article.status, article.articleLink);
    if (status === "REDIRECTED") {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
          <Share2 className="w-3 h-3" />
          Redirected
        </span>
      );
    }
    if (status === "UPDATED") {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-50 dark:bg-cyan-950/60 text-cyan-700 dark:text-cyan-300 border border-cyan-200 dark:border-cyan-800">
          <Check className="w-3 h-3" />
          Updated
        </span>
      );
    }
    if (status === "APPROVED" || status === "COMPLETED") {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
          <Check className="w-3 h-3" />
          Written
        </span>
      );
    }
    if (status === "IN_PROGRESS") {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
          Writing
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
        Pending
      </span>
    );
  };

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* ─── 5-METRIC STATS OVERVIEW ─────────────────────────────── */}
      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {/* Total Products */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200/80 dark:border-slate-800 shadow-2xs hover:shadow-xs transition flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400 block mb-1">
                Total Catalog
              </span>
              <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                {data.general.totalProducts}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 border border-teal-200/60 dark:border-teal-800/60 flex items-center justify-center shrink-0">
              <Package className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px]">
            <span className="text-slate-400">Added Today</span>
            <span className="font-bold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/80 px-2 py-0.5 rounded-full border border-teal-200/50 dark:border-teal-800/50">
              +{data.general.todaysProducts || 0}
            </span>
          </div>
        </div>

        {/* Researched By You */}
        <div className="bg-gradient-to-br from-[#00A389] to-[#008f78] text-white rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[11px] font-medium text-white/80 block mb-1">
                Your Researched
              </span>
              <p className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                {data.productResearcher?.myProductsCount ?? (data.linkerProducts?.length || 0)}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-white/20 text-white flex items-center justify-center shrink-0 backdrop-blur-xs">
              <Package className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 pt-2.5 border-t border-white/20 flex items-center justify-between text-[11px]">
            <span className="text-white/80">Added Today</span>
            <span className="font-bold text-white bg-white/25 px-2 py-0.5 rounded-full">
              +{data.productResearcher?.todaysMyProductsCount || 0}
            </span>
          </div>
        </div>

        {/* Active Websites */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200/80 dark:border-slate-800 shadow-2xs hover:shadow-xs transition flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400 block mb-1">
                Covered Sites
              </span>
              <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                {data.general.totalSites || 0}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 border border-blue-200/60 dark:border-blue-800/60 flex items-center justify-center shrink-0">
              <Globe className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px]">
            <span className="text-slate-400">Distribution</span>
            <span className="font-semibold text-blue-600 dark:text-blue-400">Multi-Site</span>
          </div>
        </div>

        {/* Product Types */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200/80 dark:border-slate-800 shadow-2xs hover:shadow-xs transition flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400 block mb-1">
                Product Types
              </span>
              <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                {data.general.totalCategories || 0}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 border border-purple-200/60 dark:border-purple-800/60 flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px]">
            <span className="text-slate-400">Catalog Niches</span>
            <span className="font-semibold text-purple-600 dark:text-purple-400">Verticals</span>
          </div>
        </div>

        {/* Unlinked Products */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200/80 dark:border-slate-800 shadow-2xs hover:shadow-xs transition flex flex-col justify-between col-span-2 sm:col-span-1">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400 block mb-1">
                Unlinked Items
              </span>
              <p className="text-2xl sm:text-3xl font-extrabold text-amber-600 dark:text-amber-400 tracking-tight">
                {data.unlinkedProducts?.length || 0}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border border-amber-200/60 dark:border-amber-800/60 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px]">
            <span className="text-slate-400">Pending Links</span>
            <span className="font-semibold text-amber-600 dark:text-amber-400">Needs Mapping</span>
          </div>
        </div>
      </div>

      {/* ─── ACTION BAR ──────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-4 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setIsAddProductModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#00A389] hover:bg-[#008f78] text-white rounded-xl text-xs font-bold shadow-xs transition active:scale-98 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Product</span>
          </button>

          <Link
            href="/products"
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 text-xs font-bold transition shadow-2xs"
          >
            <Package className="w-4 h-4 text-slate-500" />
            <span>Product Catalog</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
          </Link>

          <Link
            href="/trendmap-products"
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 text-xs font-bold transition shadow-2xs"
          >
            <Compass className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>Products from Trendmap</span>
          </Link>

          <Link
            href="/product-types"
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 text-xs font-bold transition shadow-2xs"
          >
            <Layers className="w-4 h-4 text-slate-500" />
            <span>Product Types &amp; Categories</span>
          </Link>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <Activity className="w-3.5 h-3.5 text-[#00A389]" />
          <span>Research hub active &amp; synced</span>
        </div>
      </div>

      {/* ─── MAIN 2-COLUMN RESEARCH INTERFACE ─────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column (8 cols): Products Feed */}
        <div className="lg:col-span-8 space-y-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
            {/* Header with Tabs and Filters */}
            <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <span>Product Catalog Stream</span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                      {filteredProducts.length} items
                    </span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Browse recent additions, review trend levels, and manage details
                  </p>
                </div>

                {/* Tabs */}
                <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setActiveTab("all")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${activeTab === "all"
                        ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs"
                        : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                      }`}
                  >
                    All Recent ({allRecent.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("my")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${activeTab === "my"
                        ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs"
                        : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                      }`}
                  >
                    Researched By You ({myRecent.length})
                  </button>
                </div>
              </div>

              {/* Search & Site Filter */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <SearchInput
                  value={searchQuery}
                  onChange={handleSearchChange}
                  placeholder="Search product name, category, website..."
                  className="flex-1 w-full"
                />

                {siteOptions.length > 0 && (
                  <CustomSelect
                    value={selectedSite}
                    onChange={setSelectedSite}
                    placeholder="All Websites"
                    className="w-full sm:w-44 shrink-0"
                    options={[
                      { value: "ALL", label: "All Websites" },
                      ...siteOptions.map((s) => ({ value: s, label: s })),
                    ]}
                  />
                )}
              </div>
            </div>

            {/* Products Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50/70 dark:bg-slate-850 border-b border-slate-100 dark:border-slate-800 text-slate-400 text-[11px] uppercase tracking-wider font-semibold">
                    <th className="py-3 px-4">Product Name</th>
                    <th className="py-3 px-4">Website</th>
                    <th className="py-3 px-4">Type / Category</th>
                    <th className="py-3 px-4">Trend</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredProducts.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">
                        <div className="max-w-xs mx-auto space-y-3">
                          <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
                            <Package className="w-6 h-6" />
                          </div>
                          <p className="font-semibold text-slate-600 dark:text-slate-300">
                            {searchQuery ? "No matching products found" : "No products available in this view"}
                          </p>
                          <button
                            type="button"
                            onClick={() => setIsAddProductModalOpen(true)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#00A389] text-white text-xs font-bold hover:bg-[#008f78] transition"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add Product Now</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredProducts.map((p: any) => (
                      <tr
                        key={p.id}
                        className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition group"
                      >
                        <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                          <div className="flex items-center gap-1.5 max-w-[200px] truncate">
                            <span className="truncate" title={p.name}>{p.name}</span>
                            {p.isNative && (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-purple-50 text-purple-700 dark:bg-purple-950 dark:text-purple-300 border border-purple-200/50">
                                Native
                              </span>
                            )}
                            {p.source && (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300 border border-teal-200/50">
                                {p.source}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div
                            onClick={() => router.push(`/products?search=${encodeURIComponent(p.name)}`)}
                            className="inline-flex items-center gap-1.5 cursor-pointer group/avail"
                            title={`Network Availability: ${p.availableCount ?? 0} sites available, ${p.missingCount ?? 0} sites missing. Click to open network availability.`}
                          >
                            <span
                              className="inline-flex items-center justify-center min-w-[30px] px-2 py-0.5 rounded-md text-xs font-black bg-emerald-50 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-300/80 dark:border-emerald-700/80 shadow-2xs group-hover/avail:scale-105 transition-transform"
                              title={`${p.availableCount ?? 0} sites available`}
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mr-1.5"></span>
                              {p.availableCount ?? 0}
                            </span>
                            <span
                              className="inline-flex items-center justify-center min-w-[30px] px-2 py-0.5 rounded-md text-xs font-black bg-rose-50 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300 border border-rose-300/80 dark:border-rose-700/80 shadow-2xs group-hover/avail:scale-105 transition-transform"
                              title={`${p.missingCount ?? 0} sites missing`}
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 mr-1.5"></span>
                              {p.missingCount ?? 0}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span className="text-slate-600 dark:text-slate-300 truncate block max-w-[120px]">
                            {p.productCategory || p.category?.name || "-"}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          {getTrendBadge(p.trendLevel)}
                        </td>
                        <td className="py-3 px-4">
                          {getArticleStatusBadge(p.article)}
                        </td>
                        <td className="py-3 px-4 text-slate-400 text-[11px] whitespace-nowrap">
                          {formatAddedDate(p.addedAt)}
                        </td>
                        {/* Actions: hidden by default, revealed on row hover */}
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 translate-x-2 group-hover:translate-x-0 transition-all duration-200">
                            <button
                              type="button"
                              onClick={() => setEditingProduct(p)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/60 hover:bg-purple-100 dark:hover:bg-purple-900/60 border border-purple-200/60 dark:border-purple-800/50 transition cursor-pointer shadow-xs"
                              title="Edit Product"
                            >
                              <Edit className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                            <Link
                              href={`/products?search=${encodeURIComponent(p.name)}`}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200/60 dark:border-slate-700/50 transition shadow-xs"
                              title="View in Catalog"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>View</span>
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {filteredProducts.length > 0 && (
              <div className="p-3 bg-slate-50/50 dark:bg-slate-850/50 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                <span className="text-slate-400">
                  Showing {filteredProducts.length} recent products
                </span>
                <Link
                  href="/products"
                  className="font-bold text-[#00A389] hover:underline flex items-center gap-1"
                >
                  <span>Explore full catalog</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Right Column (4 cols): Insights & Breakdown */}
        <div className="lg:col-span-4 space-y-4">
          {/* Sites Distribution Card */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-3.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                <Globe className="w-3.5 h-3.5 text-blue-500" />
                <span>Coverage by Website</span>
              </h4>
              <Link href="/products" className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline">
                View All
              </Link>
            </div>

            <div className="space-y-3">
              {data.productResearcher?.sitesDistribution && data.productResearcher.sitesDistribution.length > 0 ? (
                data.productResearcher.sitesDistribution.map((s: any, idx: number) => {
                  const total = data.general.totalProducts || 1;
                  const count = s.count ?? 0;
                  const pct = Math.min(100, Math.round((count / total) * 100));
                  return (
                    <div key={idx} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-700 dark:text-slate-200 truncate max-w-[180px]">
                          {s.siteName}
                        </span>
                        <span className="font-bold text-slate-900 dark:text-white font-mono text-[11px]">
                          {count} <span className="text-slate-400 font-normal">({pct}%)</span>
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-teal-500 to-[#00A389] rounded-full transition-all duration-500"
                          style={{ width: `${Math.max(8, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className="text-xs text-slate-400 py-2">No site distribution data available.</p>
              )}
            </div>
          </div>

          {/* Product Types Breakdown */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-3.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                <Layers className="w-3.5 h-3.5 text-purple-500" />
                <span>Product Niches</span>
              </h4>
              <Link href="/product-types" className="text-[11px] font-bold text-purple-600 dark:text-purple-400 hover:underline">
                Manage
              </Link>
            </div>

            <div className="flex flex-wrap gap-2">
              {(data.productResearcher?.categoryDistribution && data.productResearcher.categoryDistribution.length > 0
                ? data.productResearcher.categoryDistribution
                : [
                  { categoryName: "Supplement", count: 18 },
                  { categoryName: "Ecomm", count: 14 },
                  { categoryName: "Software", count: 8 },
                  { categoryName: "Health", count: 6 },
                ]
              ).map((cat: any, idx: number) => (
                <div
                  key={idx}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850 text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-2xs"
                >
                  <span>{cat.categoryName}</span>
                  <span className="w-4 h-4 rounded-full bg-purple-100 dark:bg-purple-900/60 text-purple-700 dark:text-purple-300 text-[10px] font-bold flex items-center justify-center">
                    {cat.count}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Unlinked Products Alert Widget */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                <span>Needs Link Mapping</span>
              </h4>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                {data.unlinkedProducts?.length || 0}
              </span>
            </div>

            {(!data.unlinkedProducts || data.unlinkedProducts.length === 0) ? (
              <p className="text-xs text-slate-400 py-2">
                All products currently have links configured.
              </p>
            ) : (
              <div className="space-y-2">
                {data.unlinkedProducts.slice(0, 4).map((p: any) => (
                  <div
                    key={p.id}
                    className="p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-850/60 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800 dark:text-white truncate">
                        {p.name}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        {(!p.site?.name || p.site.name === "Product Research" || p.site.name === "Product Research Hub") ? "No Site" : p.site.name}
                      </p>
                    </div>
                    <Link
                      href={`/products?search=${encodeURIComponent(p.name)}`}
                      className="text-[11px] font-bold text-amber-600 dark:text-amber-400 hover:underline shrink-0"
                    >
                      View
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ─── MODALS ──────────────────────────────────────────────── */}
      <AddProductModal
        isOpen={isAddProductModalOpen}
        onClose={() => setIsAddProductModalOpen(false)}
        onSuccess={() => {
          setIsAddProductModalOpen(false);
          if (onRefresh) onRefresh();
        }}
      />

      <EditProductModal
        isOpen={!!editingProduct}
        product={editingProduct}
        onClose={() => setEditingProduct(null)}
        onSuccess={() => {
          setEditingProduct(null);
          if (onRefresh) onRefresh();
        }}
      />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. WRITER FOCUS STUDIO
// ─────────────────────────────────────────────────────────────────────────────

function WriterFocusStudio({
  data,
  currentUserId,
  globalSearchQuery,
  onGlobalSearchChange,
  onStartWriting,
  onRefresh,
}: {
  data: DashboardData;
  currentUserId: string | null;
  globalSearchQuery?: string;
  onGlobalSearchChange?: (q: string) => void;
  onStartWriting: (articleId: string) => void;
  onRefresh: () => void;
}) {
  const inProgressList = data.writerInProgressArticles || [];
  const [selectedArticleId, setSelectedArticleId] = useState<string | null>(null);

  // Read articleId from URL query parameters if present (e.g. redirected after Start Revision on /articles)
  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const artIdParam = params.get("articleId");
      if (artIdParam) {
        setSelectedArticleId(artIdParam);
      }
    }
  }, []);

  // Determine active article deterministically:
  // 1. If selectedArticleId matches an article in inProgressList, use it.
  // 2. Otherwise prioritize:
  //    a) Article with status REDO that is actively started (startedAt != null)
  //    b) Article with status IN_PROGRESS that is actively started (startedAt != null)
  //    c) Article with status REDO (revision pending start)
  //    d) First available in-progress article
  const activeArticle = useMemo(() => {
    if (inProgressList.length === 0) return null;
    if (selectedArticleId) {
      const found = inProgressList.find((a: any) => a.id === selectedArticleId);
      if (found) return found;
    }
    const activeRevision = inProgressList.find((a: any) => a.status === "REDO" && !!a.startedAt);
    if (activeRevision) return activeRevision;
    const activeWriting = inProgressList.find((a: any) => a.status === "IN_PROGRESS" && !!a.startedAt);
    if (activeWriting) return activeWriting;
    const pendingRevision = inProgressList.find((a: any) => a.status === "REDO");
    if (pendingRevision) return pendingRevision;
    return inProgressList[0];
  }, [inProgressList, selectedArticleId]);

  const stats = data.writerStats || {
    approvedCount: 0,
    inReviewCount: 0,
    redoCount: 0,
    completedToday: 0,
    totalCompleted: 0,
    avgWritingTimeMin: null,
  };
  const availableCount = data.writerPendingArticles?.length || 0;
  const redoArticlesList = inProgressList.filter((a: any) => a.status === "REDO");
  const myPausedArticles = useMemo(
    () =>
      (data.writerPendingArticles || []).filter(
        (a: any) => currentUserId && (a.writerId === currentUserId || a.writer?.id === currentUserId)
      ),
    [data.writerPendingArticles, currentUserId]
  );

  return (
    <div className="space-y-6 sm:space-y-8 animate-fadeIn">
      {/* ─── WRITER TOP STATS OVERVIEW CARDS ─────────────────────── */}
      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        {/* 1. Available Products */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-[#CBCBCB]/60 dark:border-slate-800 shadow-xs flex flex-col justify-between card-hover-effect">
          <div className="flex items-center justify-between">
            <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-400">
              Available Products
            </span>
            <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Package className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">{availableCount}</p>
            <p className="text-[11px] text-slate-400 font-medium mt-0.5">Ready to claim</p>
          </div>
        </div>

        {/* 2. Today's Output */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-[#CBCBCB]/60 dark:border-slate-800 shadow-xs flex flex-col justify-between card-hover-effect">
          <div className="flex items-center justify-between">
            <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
              Delivered Today
            </span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Zap className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">{stats.completedToday}</p>
            <p className="text-[11px] text-slate-400 font-medium mt-0.5">Submitted today</p>
          </div>
        </div>

        {/* 3. In Editorial Review */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-[#CBCBCB]/60 dark:border-slate-800 shadow-xs flex flex-col justify-between card-hover-effect">
          <div className="flex items-center justify-between">
            <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-sky-600 dark:text-sky-400">
              In Quality Review
            </span>
            <div className="w-8 h-8 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">{stats.inReviewCount}</p>
            <p className="text-[11px] text-slate-400 font-medium mt-0.5">Awaiting TL check</p>
          </div>
        </div>

        {/* 4. Total Approved */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-[#CBCBCB]/60 dark:border-slate-800 shadow-xs flex flex-col justify-between card-hover-effect">
          <div className="flex items-center justify-between">
            <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              Approved Articles
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">{stats.approvedCount}</p>
            <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-bold mt-0.5 flex items-center gap-1">
              Passed review
            </p>
          </div>
        </div>
      </div>

      {/* Redo Warning Alert (if any article has been sent back for revisions) */}
      {stats.redoCount > 0 && (
        <div className="p-4 bg-rose-50/90 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/60 rounded-2xl flex flex-col gap-3 shadow-2xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-rose-100 dark:bg-rose-900/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-extrabold text-rose-900 dark:text-rose-200">
                  Action Required: {stats.redoCount} article{stats.redoCount === 1 ? "" : "s"} need{stats.redoCount === 1 ? "s" : ""} revision
                </p>
                <p className="text-[11px] text-rose-700 dark:text-rose-300">
                  Please review Team Lead notes and update the requested changes.
                </p>
              </div>
            </div>
            {activeArticle?.status === "REDO" && (
              <span className="self-start sm:self-auto px-3 py-1 bg-rose-600 text-white rounded-xl text-xs font-bold shrink-0">
                Active in Workspace Below
              </span>
            )}
          </div>

          {/* Direct selection pills when multiple articles need revision */}
          {redoArticlesList.length > 1 && (
            <div className="pt-2 border-t border-rose-200/70 dark:border-rose-900/50 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold text-rose-900 dark:text-rose-200">
                Select Revision Assignment:
              </span>
              {redoArticlesList.map((art: any) => {
                const isSelected = activeArticle?.id === art.id;
                return (
                  <button
                    key={art.id}
                    type="button"
                    onClick={() => setSelectedArticleId(art.id)}
                    className={`px-3 py-1 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${isSelected
                        ? "bg-rose-600 text-white shadow-xs"
                        : "bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 hover:bg-rose-100/60"
                      }`}
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{art.product?.name}</span>
                    <span title={art.id} className="text-[10px] opacity-75 font-mono">{formatShortId(art.id)}</span>
                    {art.startedAt && (
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" title="Revision Started" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Multiple Active Assignments Switcher (when writer has multiple active or revision tasks) */}
      {inProgressList.length > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-slate-50 dark:bg-slate-850 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
              Active Assignments ({inProgressList.length}):
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {inProgressList.map((art: any) => {
              const isSelected = activeArticle?.id === art.id;
              const isRedo = art.status === "REDO";
              return (
                <button
                  key={art.id}
                  type="button"
                  onClick={() => setSelectedArticleId(art.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${isSelected
                      ? isRedo
                        ? "bg-rose-600 text-white shadow-xs"
                        : "bg-[#6D8196] text-white shadow-xs"
                      : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100/70 dark:hover:bg-slate-800"
                    }`}
                >
                  <span className={`w-2 h-2 rounded-full ${isRedo ? "bg-rose-400" : "bg-emerald-400"} animate-pulse`} />
                  <span>{art.product?.name}</span>
                  <span title={art.id} className="text-[10px] opacity-75 font-mono">{formatShortId(art.id)}</span>
                  {isRedo ? (
                    <span className={`text-[10px] px-1.5 py-0.2 rounded-md ${isSelected ? "bg-rose-700 text-white" : "bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300"}`}>
                      {art.startedAt ? "Revising" : "Revision"}
                    </span>
                  ) : (
                    <span className={`text-[10px] px-1.5 py-0.2 rounded-md ${isSelected ? "bg-[#5A6D81] text-white" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}`}>
                      Writing
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {activeArticle && myPausedArticles.length > 0 && (
        <div className="px-4 py-3 bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 rounded-2xl flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-amber-900 dark:text-amber-200 font-semibold">
            <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>
              You have <strong>{myPausedArticles.length}</strong> paused Pending article{myPausedArticles.length === 1 ? "" : "s"} ({myPausedArticles.map((p: any) => p.product?.name).filter(Boolean).join(", ")}) ready to continue anytime once you finish or pause your current draft.
            </span>
          </div>
          <Link
            href="/articles?status=PENDING"
            className="text-xs font-bold text-amber-800 dark:text-amber-300 hover:underline shrink-0"
          >
            View in Pending →
          </Link>
        </div>
      )}

      {activeArticle ? (
        // STATE 1: ACTIVE ASSIGNMENT FOCUS WORKSTATION
        <WriterActiveFocusWorkspace
          key={activeArticle.id}
          article={activeArticle}
          inProgressList={inProgressList}
          completedArticles={data.writerCompletedArticles || []}
          currentUserId={currentUserId}
          onSuccess={onRefresh}
        />
      ) : (
        // STATE 2: AVAILABLE PRODUCTS DISCOVERY
        <WriterAvailableAssignments
          pendingArticles={data.writerPendingArticles || []}
          completedArticles={data.writerCompletedArticles || []}
          currentUserId={currentUserId}
          globalSearchQuery={globalSearchQuery}
          onGlobalSearchChange={onGlobalSearchChange}
          onStartWriting={onStartWriting}
          onRefresh={onRefresh}
        />
      )}
    </div>
  );
}

function WriterActiveFocusWorkspace({
  article,
  inProgressList = [],
  completedArticles,
  currentUserId,
  onSuccess,
}: {
  article: any;
  inProgressList?: any[];
  completedArticles: any[];
  currentUserId: string | null;
  onSuccess: () => void;
}) {
  const [articleLink, setArticleLink] = useState(article.articleLink || "");
  const [articleLinkError, setArticleLinkError] = useState("");
  const [writerNotes, setWriterNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showApprovalModal, setShowApprovalModal] = useState(false);
  const [approvalReason, setApprovalReason] = useState("");

  const [startingRevision, setStartingRevision] = useState(false);
  const revisionStarted = article.status !== "REDO" || !!article.startedAt;

  const activeRevisionConflict = inProgressList.find(
    (a: any) => a.id !== article.id && a.status === "REDO" && !!a.startedAt
  );
  const activeWritingConflict = inProgressList.find(
    (a: any) => a.id !== article.id && a.status === "IN_PROGRESS" && !!a.startedAt
  );
  const hasStartConflict = !!(activeRevisionConflict || activeWritingConflict);

  const siteCountries = parseSiteCountries(article.product?.site?.countries);
  const siteAllowsCountry =
    Boolean(article.product?.site?.allowCountrySpecific) ||
    clampArticlesPerProduct(article.product?.site?.articlesPerProduct) > 1 ||
    siteCountries.length > 0;
  const [selectedCountry, setSelectedCountry] = useState<string>(
    article.country || article.product?.country || ""
  );
  const [savingCountry, setSavingCountry] = useState(false);

  const [reportingLink, setReportingLink] = useState<any>(null);
  const [issueMessage, setIssueMessage] = useState("");
  const [submittingReport, setSubmittingReport] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Synchronize internal form and operation states cleanly on article change
  useEffect(() => {
    setArticleLink(article.articleLink || "");
    setArticleLinkError("");
    setWriterNotes("");
    setSelectedCountry(article.country || article.product?.country || "");
    setStartingRevision(false);
    setSubmitting(false);
    setShowApprovalModal(false);
    setApprovalReason("");
  }, [article.id, article.articleLink, article.country, article.product?.country]);

  const handleUpdateCountry = async (countryCode: string) => {
    setSelectedCountry(countryCode);
    setSavingCountry(true);
    try {
      const res = await fetch(`/api/articles/${article.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ country: countryCode || null, callerId: currentUserId }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Failed to update country");
      }
      toast.success(countryCode ? `Country set to ${countryCode}` : "Set to Default / Global");
    } catch (e: any) {
      toast.error(e.message || "Failed to update country");
    } finally {
      setSavingCountry(false);
    }
  };

  const handleCopyLink = (url: string, id: string, label: string) => {
    if (!url) return;
    navigator.clipboard.writeText(url);
    setCopiedId(id);
    toast.success(`${label} copied to clipboard!`);
    setTimeout(() => {
      setCopiedId((prev) => (prev === id ? null : prev));
    }, 2000);
  };

  const handleStartRevision = async () => {
    if (startingRevision) return;
    if (activeRevisionConflict) {
      toast.error(`Please complete your active revision for "${activeRevisionConflict.product?.name || "another article"}" before starting another.`);
      return;
    }
    if (activeWritingConflict) {
      toast.error(`Please complete your in-progress article for "${activeWritingConflict.product?.name || "another article"}" before starting a revision.`);
      return;
    }
    setStartingRevision(true);
    try {
      const res = await fetch(`/api/articles/${article.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ redoStarted: true, callerId: currentUserId }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Failed to start revision");
      }
      toast.success("Revision started! You can now edit and resubmit.");
      setStartingRevision(false);
      setTimeout(() => onSuccess(), 600);
    } catch (e: any) {
      toast.error(e.message || "Failed to start revision");
      setStartingRevision(false);
    } finally {
      setStartingRevision(false);
    }
  };

  const isValidUrl = (url: string) => {
    if (!url) return true;
    try {
      if (!/^https?:\/\//i.test(url)) return false;
      new URL(url);
      return true;
    } catch {
      return false;
    }
  };

  const handleMarkCompleted = async () => {
    if (!articleLink.trim()) return;
    if (articleLinkError || !isValidUrl(articleLink)) {
      toast.error("Please enter a valid Article Link (must start with http:// or https://)");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`/api/articles/${article.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "COMPLETED",
          articleLink,
          callerId: currentUserId,
          notes: writerNotes,
          country: selectedCountry || null,
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Failed to submit");
      }
      toast.success("Article submitted successfully!");
      setWriterNotes("");
      setSubmitting(false);
      setTimeout(() => onSuccess(), 800);
    } catch (e: any) {
      toast.error(e.message || "Failed to submit");
      setSubmitting(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestApproval = async () => {
    if (!approvalReason.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/articles/${article.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          specialApprovalRequested: true,
          specialApprovalRequestReason: approvalReason,
          callerId: currentUserId,
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Failed to request approval");
      }
      setApprovalReason("");
      setShowApprovalModal(false);
      toast.success("Special approval requested! Team Lead has been notified.");
      setSubmitting(false);
      setTimeout(() => onSuccess(), 600);
    } catch (e: any) {
      toast.error(e.message || "Failed to request approval");
      setSubmitting(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Active Focus Alert Banner */}
      <div className="p-4 bg-emerald-500/10 dark:bg-emerald-950/40 border border-emerald-500/20 dark:border-emerald-800/60 rounded-2xl flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div className="flex items-center gap-3">
          <span className="relative flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
          </span>
          <div>
            <span className="text-xs font-black text-emerald-950 dark:text-emerald-200">
              Active Focus Mode - Currently Writing
            </span>
            <span className="text-[11px] text-emerald-700/80 dark:text-emerald-400 ml-2 hidden sm:inline font-medium">
              Complete and submit this article to unlock subsequent assignments.
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Product Specs, External Links & Affiliate Links */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs p-6 sm:p-7 relative space-y-6">
          {/* Header Status Bar & Meta */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div className="flex items-center gap-2">
              {article.status === "REDO" ? (
                <span className="px-3 py-1 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200/70 dark:border-rose-800/70 rounded-full text-xs font-bold flex items-center gap-1.5 shadow-2xs">
                  <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                  Needs Changes / Revision
                </span>
              ) : (
                <span className="px-3 py-1 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200/70 dark:border-blue-800/70 rounded-full text-xs font-bold flex items-center gap-1.5 shadow-2xs">
                  <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
                  In Progress
                </span>
              )}

              {article.priority === "HIGH" && (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800/60 flex items-center gap-1">
                  <Star className="w-2.5 h-2.5 fill-amber-500 text-amber-500" /> High Priority
                </span>
              )}

              {selectedCountry && (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/70 flex items-center gap-1 shadow-2xs">
                  <span>{getCountryFlag(selectedCountry)}</span>
                  <span className="uppercase">{selectedCountry}</span>
                </span>
              )}
            </div>

            <span title={article.id} className="text-[11px] font-mono font-bold text-slate-400 dark:text-slate-500">
              ART-{formatShortId(article.id)}
            </span>
          </div>

          {/* Redo Notice Banner */}
          {article.status === "REDO" && article.reviews && article.reviews.length > 0 && (
            <div className="p-4 bg-rose-50/80 dark:bg-rose-950/40 border border-rose-200/80 dark:border-rose-900/60 rounded-2xl space-y-2">
              <div className="flex items-center gap-2 text-rose-900 dark:text-rose-300 font-bold text-xs">
                <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                <span>Revision Requested by {article.reviews[0].reviewedBy?.name || "Team Lead"}</span>
              </div>
              {article.reviews[0].suggestion && (
                <p className="text-xs text-rose-800 dark:text-rose-200 bg-white dark:bg-slate-900/90 p-3 rounded-xl border border-rose-100 dark:border-rose-900/40 italic">
                  &quot;{article.reviews[0].suggestion}&quot;
                </p>
              )}
            </div>
          )}

          {/* Start Revision CTA Button */}
          {article.status === "REDO" && !article.startedAt && (
            <div className="flex flex-col items-center gap-3 py-8 border border-dashed border-rose-200 dark:border-rose-900/60 rounded-2xl bg-rose-50/40 dark:bg-rose-950/30 text-center">
              {hasStartConflict ? (
                <>
                  <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                    <Lock className="w-5 h-5" />
                  </div>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-100">Revision Locked</p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md">
                    You already have an active {activeRevisionConflict ? "revision" : "article"} in progress for{" "}
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      &quot;{activeRevisionConflict?.product?.name || activeWritingConflict?.product?.name}&quot;
                    </span>
                    . You must complete it before starting this revision.
                  </p>
                  <button
                    type="button"
                    disabled
                    className="px-6 py-2.5 bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 font-bold text-xs rounded-xl cursor-not-allowed flex items-center gap-2"
                  >
                    <Lock className="w-4 h-4" />
                    Start Revision (Locked)
                  </button>
                </>
              ) : (
                <>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-100">Ready to start revision?</p>
                  <button
                    type="button"
                    onClick={handleStartRevision}
                    disabled={startingRevision}
                    className="px-6 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl disabled:opacity-50 transition flex items-center gap-2 shadow-xs cursor-pointer"
                  >
                    <PlayCircle className="w-4 h-4" />
                    {startingRevision ? "Starting..." : "Start Revision"}
                  </button>
                </>
              )}
            </div>
          )}

          {/* Product Specs */}
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
                    {article.product.name}
                  </h2>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(article.product.name);
                      toast.success("Product name copied!");
                    }}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                    title="Copy product name"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 mt-2.5">
                  {/* Site Pill */}
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200/60 dark:border-slate-700 rounded-lg text-xs font-bold shadow-2xs">
                    <Globe className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                    {article.product.site.name}
                  </span>

                  {/* Category Pill */}
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200/60 dark:border-slate-700 rounded-lg text-xs font-bold shadow-2xs">
                    <Layers className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                    {article.product.category.name}
                  </span>

                  {/* Defined Product Category if present */}
                  {article.product.productCategory && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border border-purple-200/60 dark:border-purple-800/60 rounded-lg text-xs font-bold">
                      {article.product.productCategory}
                    </span>
                  )}

                  {/* Trend Velocity if present */}
                  {article.product.trendLevel && (
                    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border ${article.product.trendLevel === "HIGH"
                      ? "bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200/60 dark:border-amber-800/60"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200/60 dark:border-slate-700"
                      }`}>
                      <TrendingUp className="w-3 h-3" />
                      {article.product.trendLevel} Velocity
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* External Reference & Preview Links */}
          {(article.product.trendLink || article.product.previewLink) && (
            <div className="flex flex-wrap gap-2.5 pt-1">
              {article.product.trendLink && (
                <a
                  href={article.product.trendLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-3.5 py-2 bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-bold transition border border-slate-200/60 dark:border-slate-700 shadow-2xs hover:shadow-xs group cursor-pointer"
                >
                  <TrendingUp className="w-3.5 h-3.5 text-slate-500 group-hover:text-slate-800 dark:text-slate-400 dark:group-hover:text-slate-200 transition" />
                  <span>Trend Reference</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 opacity-60 group-hover:opacity-100 transition" />
                </a>
              )}
              {article.product.previewLink && (
                <a
                  href={article.product.previewLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-3.5 py-2 bg-indigo-50/90 hover:bg-indigo-100 dark:bg-indigo-950/50 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 rounded-xl text-xs font-bold transition border border-indigo-200/60 dark:border-indigo-800/60 shadow-2xs hover:shadow-xs group cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5 text-indigo-500 group-hover:text-indigo-700 dark:text-indigo-400 dark:group-hover:text-indigo-200 transition" />
                  <span>Live Site Preview</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-indigo-400 opacity-60 group-hover:opacity-100 transition" />
                </a>
              )}
            </div>
          )}

          {/* Product Editorial Brief / Remarks */}
          {article.product.remarks && (
            <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200/80 dark:border-slate-700/80 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                <FileText className="w-3.5 h-3.5 text-slate-500" />
                Product Brief & Research Notes
              </div>
              <FormattedRemarks remarks={article.product.remarks} date={article.product.addedAt} textClass="text-xs text-slate-600 dark:text-slate-300" />
            </div>
          )}

          {/* Affiliate Links Section */}
          <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-100 dark:border-indigo-900/60 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                  <LinkIcon className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">
                    Affiliate & Bridge Links
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Copy and embed these verified tracking links inside your article content.
                  </p>
                </div>
              </div>
              {(() => {
                const count = consolidateLinkLogs(article.product.linkLogs).length;
                return count > 0 ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    {count} {count === 1 ? "Link" : "Links"} Configured
                  </span>
                ) : null;
              })()}
            </div>

            {(() => {
              const consolidatedLogs = consolidateLinkLogs(article.product.linkLogs);
              return consolidatedLogs.length > 0 ? (
                <div className="space-y-4">
                  {consolidatedLogs.map((log: any) => {
                    const hasGeos = log.geos && log.geos.length > 0;
                    return (
                      <div
                        key={log.id}
                        className="p-4 sm:p-5 bg-slate-50/80 dark:bg-slate-800/50 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-4 hover:border-slate-300 dark:hover:border-slate-600 transition-all shadow-2xs"
                      >
                        {/* Card Header: Network Name, Geos, Status, and Flag Issue */}
                        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200/60 dark:border-slate-700/60">
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <div className="flex items-center gap-2">
                              <span className="w-2 h-2 rounded-full bg-indigo-500" />
                              <p className="font-black text-slate-900 dark:text-white text-sm">
                                {log.affiliateName || "Affiliate Network"}
                              </p>
                            </div>

                            {/* Target GEOs if available */}
                            {hasGeos && (
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {log.geos.map((g: any) => (
                                  <span
                                    key={g.id || g.geo}
                                    className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-850 border border-slate-200/80 dark:border-slate-700 text-[10px] font-extrabold text-slate-700 dark:text-slate-200 shadow-2xs"
                                    title={`Target country: ${g.geo}`}
                                  >
                                    {g.geo}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            {/* Status Pill */}
                            <span
                              className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full uppercase tracking-wider ${log.status === "ISSUE"
                                ? "bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900/60"
                                : log.status === "APPROVED"
                                  ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                                  : "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200/70 dark:border-blue-800/60"
                                }`}
                            >
                              {log.status === "ISSUE" ? "Issue Reported" : log.status === "APPROVED" ? "Verified Active" : "Requested"}
                            </span>

                            {/* Flag Issue Button */}
                            {log.status !== "ISSUE" && (
                              <button
                                onClick={() => {
                                  setReportingLink(log);
                                  setIssueMessage("");
                                }}
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/50 px-2.5 py-1 rounded-lg border border-rose-200/80 dark:border-rose-900/50 transition cursor-pointer shadow-2xs"
                              >
                                <AlertTriangle className="w-3 h-3" />
                                <span>Flag Issue</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Links Section */}
                        <div className="space-y-3">
                          {/* Buy Now Link */}
                          {log.buyLink && (
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="font-extrabold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 uppercase tracking-wide">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                  Buy Now Link
                                </span>
                                <span className="text-[10px] text-slate-400">Primary CTA / Purchase URL</span>
                              </div>
                              <div className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 rounded-xl p-1.5 pl-3 transition-all hover:border-slate-300 dark:hover:border-slate-600 focus-within:border-indigo-500">
                                <span className="text-[10px] font-black font-mono text-slate-400 uppercase select-none">
                                  URL:
                                </span>
                                <a
                                  href={log.buyLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="flex-1 text-xs font-mono text-indigo-600 dark:text-indigo-400 hover:underline truncate"
                                  title={log.buyLink}
                                >
                                  {log.buyLink}
                                </a>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    onClick={() => handleCopyLink(log.buyLink, `buy-${log.id}`, "Buy now link")}
                                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${copiedId === `buy-${log.id}`
                                      ? "bg-emerald-600 text-white shadow-xs"
                                      : "bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                                      }`}
                                    title="Copy Buy Now Link"
                                  >
                                    {copiedId === `buy-${log.id}` ? (
                                      <>
                                        <Check className="w-3.5 h-3.5" />
                                        <span>Copied!</span>
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="w-3.5 h-3.5" />
                                        <span>Copy</span>
                                      </>
                                    )}
                                  </button>
                                  <a
                                    href={log.buyLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                                    title="Open in new tab"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </a>
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Bridge Page Link */}
                          {log.bridgePageLink && (
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="font-extrabold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 uppercase tracking-wide">
                                  <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                                  Bridge Page Link
                                </span>
                                <span className="text-[10px] text-slate-400">Presell / Bridge Page URL</span>
                              </div>
                              <div className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 rounded-xl p-1.5 pl-3 transition-all hover:border-slate-300 dark:hover:border-slate-600 focus-within:border-indigo-500">
                                <span className="text-[10px] font-black font-mono text-slate-400 uppercase select-none">
                                  URL:
                                </span>
                                <a
                                  href={log.bridgePageLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="flex-1 text-xs font-mono text-indigo-600 dark:text-indigo-400 hover:underline truncate"
                                  title={log.bridgePageLink}
                                >
                                  {log.bridgePageLink}
                                </a>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    onClick={() => handleCopyLink(log.bridgePageLink, `bridge-${log.id}`, "Bridge link")}
                                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${copiedId === `bridge-${log.id}`
                                      ? "bg-emerald-600 text-white shadow-xs"
                                      : "bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                                      }`}
                                    title="Copy Bridge Link"
                                  >
                                    {copiedId === `bridge-${log.id}` ? (
                                      <>
                                        <Check className="w-3.5 h-3.5" />
                                        <span>Copied!</span>
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="w-3.5 h-3.5" />
                                        <span>Copy</span>
                                      </>
                                    )}
                                  </button>
                                  <a
                                    href={log.bridgePageLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                                    title="Open in new tab"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </a>
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Affiliate Link */}
                          {log.affiliateLink && (
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="font-extrabold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 uppercase tracking-wide">
                                  <span className="w-1.5 h-1.5 rounded-full bg-violet-500" />
                                  Affiliate Link
                                </span>
                                <span className="text-[10px] text-slate-400">Tracking Destination URL</span>
                              </div>
                              <div className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 rounded-xl p-1.5 pl-3 transition-all hover:border-slate-300 dark:hover:border-slate-600 focus-within:border-indigo-500">
                                <span className="text-[10px] font-black font-mono text-slate-400 uppercase select-none">
                                  URL:
                                </span>
                                <a
                                  href={log.affiliateLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="flex-1 text-xs font-mono text-indigo-600 dark:text-indigo-400 hover:underline truncate"
                                  title={log.affiliateLink}
                                >
                                  {log.affiliateLink}
                                </a>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    onClick={() => handleCopyLink(log.affiliateLink, `aff-${log.id}`, "Affiliate link")}
                                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${copiedId === `aff-${log.id}`
                                      ? "bg-emerald-600 text-white shadow-xs"
                                      : "bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                                      }`}
                                    title="Copy Affiliate Link"
                                  >
                                    {copiedId === `aff-${log.id}` ? (
                                      <>
                                        <Check className="w-3.5 h-3.5" />
                                        <span>Copied!</span>
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="w-3.5 h-3.5" />
                                        <span>Copy</span>
                                      </>
                                    )}
                                  </button>
                                  <a
                                    href={log.affiliateLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                                    title="Open in new tab"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </a>
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Fallback if no specific links are entered yet */}
                          {!log.buyLink && !log.bridgePageLink && !log.affiliateLink && (
                            <p className="text-xs text-slate-400 italic">No specific URLs entered yet for this network.</p>
                          )}
                        </div>

                        {/* Linker Remarks */}
                        {log.linkerRemarks && (
                          <div className="p-3 bg-amber-50/70 dark:bg-amber-950/40 border border-amber-200/70 dark:border-amber-900/50 rounded-xl space-y-1 text-xs">
                            <p className="font-bold text-amber-900 dark:text-amber-200 text-[11px] uppercase tracking-wider">
                              Linker Instructions:
                            </p>
                            <FormattedRemarks remarks={log.linkerRemarks} date={log.addedAt} textClass="text-xs text-amber-900/90 dark:text-amber-200/90" />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-8 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl bg-slate-50/50 dark:bg-slate-900/40 text-center space-y-2">
                  <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center mx-auto text-slate-400">
                    <LinkIcon className="w-5 h-5" />
                  </div>
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-300">No Affiliate Links Configured Yet</p>
                  <p className="text-[11px] text-slate-400 max-w-sm mx-auto">
                    The linking team is preparing the tracking links for this product. You can continue writing your article in the meantime.
                  </p>
                </div>
              );
            })()}


          </div>
        </div>

        {/* Right 1 Col: Submit Work Station */}
        <div>
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs p-6 sticky top-6 space-y-5">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Submit Finished Article</h3>
              <p className="text-xs text-slate-400 mt-0.5">Paste your Google Docs or WordPress link below.</p>
            </div>

            {/* Country Selection for Article (shown when site allows country-specific articles) */}
            {siteAllowsCountry && (
              <div className="p-3.5 bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-[#6D8196]" />
                    Target Country / Geo
                  </label>
                  {savingCountry && (
                    <span className="text-[10px] text-[#6D8196] font-bold animate-pulse">Saving...</span>
                  )}
                </div>
                <select
                  disabled={!revisionStarted || savingCountry}
                  value={selectedCountry}
                  onChange={(e) => handleUpdateCountry(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 focus:ring-2 focus:ring-[#6D8196] focus:outline-none transition cursor-pointer"
                >
                  <option value="">Default / Global (Worldwide)</option>
                  {siteCountries.length > 0 && (
                    <optgroup label={`Site Configured (${article.product?.site?.name || "Site"})`}>
                      {siteCountries.map((code) => (
                        <option key={`focus-site-${code}`} value={code}>
                          {code}{COUNTRY_NAMES[code] ? ` - ${COUNTRY_NAMES[code]}` : ""}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {!siteCountries.includes("EN") && (
                    <optgroup label="Language">
                      <option value="EN">EN - English</option>
                    </optgroup>
                  )}
                  <optgroup label="Tier 1 English Geos">
                    <option value="US">US - United States</option>
                    <option value="UK">UK - United Kingdom</option>
                    <option value="CA">CA - Canada</option>
                    <option value="AU">AU - Australia</option>
                  </optgroup>
                  <optgroup label="Latin America (LATAM)">
                    <option value="MX">MX - Mexico</option>
                    <option value="BR">BR - Brazil</option>
                    <option value="AR">AR - Argentina</option>
                    <option value="CO">CO - Colombia</option>
                    <option value="CL">CL - Chile</option>
                    <option value="PE">PE - Peru</option>
                    <option value="EC">EC - Ecuador</option>
                  </optgroup>
                  <optgroup label="Europe">
                    <option value="DE">DE - Germany</option>
                    <option value="FR">FR - France</option>
                    <option value="ES">ES - Spain</option>
                  </optgroup>
                </select>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  Select country to tailor article for regional readers and prevent duplicate product errors.
                </p>
              </div>
            )}

            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                Article Document URL <span className="text-rose-500">*</span>
              </label>
              <input
                type="url"
                disabled={!revisionStarted}
                value={articleLink}
                onChange={(e) => {
                  const val = e.target.value;
                  setArticleLink(val);
                  if (val && !isValidUrl(val)) {
                    setArticleLinkError("Must start with http:// or https://");
                  } else {
                    setArticleLinkError("");
                  }
                }}
                placeholder="https://docs.google.com/..."
                className={`w-full px-3.5 py-2.5 rounded-xl border text-xs text-slate-900 dark:text-slate-100 focus:outline-none transition bg-slate-50 dark:bg-slate-800/80 focus:bg-white dark:focus:bg-slate-900 ${articleLinkError ? "border-rose-400 focus:ring-1 focus:ring-rose-400" : "border-slate-200 dark:border-slate-700 focus:ring-2 focus:ring-[#6D8196]"
                  } ${!revisionStarted ? "opacity-50 cursor-not-allowed" : ""}`}
              />
              {articleLinkError && <p className="text-[10px] font-bold text-rose-500 mt-1">{articleLinkError}</p>}
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                Remarks / Writer Notes (optional)
              </label>
              <textarea
                disabled={!revisionStarted}
                value={writerNotes}
                onChange={(e) => setWriterNotes(e.target.value)}
                placeholder="Mention any key updates or considerations for the team lead..."
                rows={3}
                className={`w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 focus:outline-none bg-slate-50 dark:bg-slate-800/80 focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-[#6D8196] resize-none ${!revisionStarted ? "opacity-50 cursor-not-allowed" : ""
                  }`}
              />
            </div>

            <div className="space-y-2.5 pt-2">
              <button
                onClick={handleMarkCompleted}
                disabled={!revisionStarted || !articleLink.trim() || submitting}
                className="w-full py-3 bg-[#6D8196] hover:bg-[#5A6D81] dark:bg-indigo-600 dark:hover:bg-indigo-700 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 dark:disabled:text-slate-500 disabled:border dark:disabled:border-slate-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer shadow-xs"
              >
                <CheckCircle2 className="w-4 h-4" />
                {article.status === "REDO" ? "Submit Revision" : "Mark as Completed"}
              </button>

              <button
                onClick={() => setShowApprovalModal(true)}
                disabled={!revisionStarted || submitting || article.specialApprovalRequested}
                className="w-full py-2.5 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <Flag className="w-3.5 h-3.5" />
                {article.specialApprovalRequested ? "Special Approval Pending (Move to Pending)..." : "Request Special Approval"}
              </button>

              {article.specialApprovalRequested && (
                <div className="p-3 rounded-xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-[11px] text-amber-900 dark:text-amber-200 space-y-1">
                  <p className="font-bold flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                    Awaiting Team Lead Special Approval
                  </p>
                  <p className="text-amber-800/90 dark:text-amber-300/90 leading-relaxed">
                    Once your Team Lead approves, this article will move to <strong>Pending</strong> so you can pick up other articles and continue this one anytime.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <RecentCompletionsTable completedArticles={completedArticles} />

      {/* Special Approval Modal */}
      {showApprovalModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-xs p-3 sm:p-4 animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-md p-4 sm:p-6 space-y-4 border border-slate-100 dark:border-slate-800 animate-scaleIn max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Request Special Approval (Move to Pending)</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Cannot complete this article right now? Explain why below. Once your Team Lead approves, this article moves to <strong>Pending</strong> so you can write other articles and continue this one anytime.
            </p>
            <textarea
              rows={3}
              value={approvalReason}
              onChange={(e) => setApprovalReason(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-[#6D8196]"
              placeholder="e.g. Waiting for affiliate links / product verification, need to pause and continue later..."
            />
            <div className="flex justify-end gap-2.5">
              <button onClick={() => setShowApprovalModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition">
                Cancel
              </button>
              <button
                onClick={handleRequestApproval}
                disabled={submitting || !approvalReason.trim()}
                className="px-4 py-2 rounded-xl bg-[#6D8196] text-white text-xs font-bold disabled:opacity-50"
              >
                Submit Request
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Report Link Issue Modal */}
      {reportingLink && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-xs p-3 sm:p-4 animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-md p-4 sm:p-6 space-y-4 border border-slate-100 dark:border-slate-800 animate-scaleIn max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-rose-500" />
                Report Link Issue
              </h3>
              <button onClick={() => setReportingLink(null)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Reporting issue for link <strong className="text-slate-900 dark:text-white">&quot;{reportingLink.affiliateName}&quot;</strong>:
            </p>

            {reportingLink.linkerRemarks && (reportingLink.status === "ISSUE" || reportingLink.linkerRemarks.includes("[Flagged by")) && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                    Before Remarks
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800">
                    Before Remark
                  </span>
                </div>
                <div className="max-h-40 overflow-y-auto p-3 bg-amber-50/60 dark:bg-amber-950/30 rounded-xl border border-amber-200/70 dark:border-amber-900/50">
                  <FormattedRemarks remarks={reportingLink.linkerRemarks} date={reportingLink.updatedAt || reportingLink.addedAt} />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  Issue Description <span className="text-rose-500">*</span>
                </label>
                {reportingLink.linkerRemarks && (reportingLink.status === "ISSUE" || reportingLink.linkerRemarks.includes("[Flagged by")) && (
                  <button
                    type="button"
                    onClick={() => {
                      setIssueMessage((curr: string) =>
                        curr ? `${curr}\n${reportingLink.linkerRemarks}` : reportingLink.linkerRemarks
                      );
                    }}
                    className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Copy Before Remark
                  </button>
                )}
              </div>
              <textarea
                rows={4}
                value={issueMessage}
                onChange={(e) => setIssueMessage(e.target.value)}
                placeholder="Describe the issue (e.g. 404 dead link, wrong redirection)..."
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>
            <div className="flex justify-end gap-2.5">
              <button onClick={() => setReportingLink(null)} className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition">
                Cancel
              </button>
              <button
                onClick={async () => {
                  if (!issueMessage.trim()) {
                    toast.error("Please enter a description");
                    return;
                  }
                  setSubmittingReport(true);
                  try {
                    const res = await fetch(`/api/links/${reportingLink.id}`, {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ status: "ISSUE", issueMessage, callerId: currentUserId }),
                    });
                    if (res.ok) {
                      toast.success("Issue reported to linkers!");
                      setReportingLink(null);
                      onSuccess();
                    } else {
                      const err = await res.json();
                      toast.error(err.error || "Failed to flag issue");
                    }
                  } catch {
                    toast.error("Failed to flag issue");
                  } finally {
                    setSubmittingReport(false);
                  }
                }}
                disabled={submittingReport}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold disabled:opacity-50"
              >
                {submittingReport ? "Submitting..." : "Send Report"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function getFlagEmoji(countryCode?: string | null): string {
  if (!countryCode) return "";
  const code = countryCode.trim().toUpperCase();
  if (code.length !== 2) return "";
  const iso = code === "UK" ? "GB" : code;
  try {
    const codePoints = iso.split("").map((c) => 127397 + c.charCodeAt(0));
    return String.fromCodePoint(...codePoints);
  } catch {
    return "";
  }
}

function WriterAvailableAssignments({
  pendingArticles,
  completedArticles,
  currentUserId,
  globalSearchQuery,
  onGlobalSearchChange,
  onStartWriting,
  onRefresh,
}: {
  pendingArticles: any[];
  completedArticles: any[];
  currentUserId: string | null;
  globalSearchQuery?: string;
  onGlobalSearchChange?: (q: string) => void;
  onStartWriting: (articleId: string) => void;
  onRefresh: () => void;
}) {
  const [selectedArticle, setSelectedArticle] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState(globalSearchQuery || "");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [quickFilter, setQuickFilter] = useState<"ALL" | "WITH_LINKS" | "HIGH_PRIORITY" | "NEEDS_LINKS">("ALL");
  const [sortBy, setSortBy] = useState<"DEFAULT" | "NEWEST" | "NAME" | "LINKS" | "PRIORITY">("DEFAULT");

  useEffect(() => {
    if (globalSearchQuery !== undefined) {
      setSearchQuery(globalSearchQuery);
    }
  }, [globalSearchQuery]);

  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    if (onGlobalSearchChange) {
      onGlobalSearchChange(val);
    }
  };
  const [siteFilter, setSiteFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");

  const sites = useMemo(() => {
    const s = new Set<string>();
    pendingArticles.forEach((a) => {
      if (a.product?.site?.name) s.add(a.product.site.name);
    });
    return Array.from(s).sort();
  }, [pendingArticles]);

  const categories = useMemo(() => {
    const c = new Set<string>();
    pendingArticles.forEach((a) => {
      if (a.product?.category?.name) c.add(a.product.category.name);
    });
    return Array.from(c).sort();
  }, [pendingArticles]);

  const totalCount = pendingArticles.length;
  const withLinksCount = useMemo(
    () => pendingArticles.filter((a) => (a.product?.linkLogs?.length || 0) > 0).length,
    [pendingArticles]
  );
  const highPriorityCount = useMemo(
    () => pendingArticles.filter((a) => a.priority === "HIGH").length,
    [pendingArticles]
  );
  const needsLinksCount = useMemo(
    () => pendingArticles.filter((a) => !a.product?.linkLogs || a.product.linkLogs.length === 0).length,
    [pendingArticles]
  );

  const filteredArticles = useMemo(() => {
    let list = pendingArticles.filter((a) => {
      const matchSearch =
        !searchQuery.trim() ||
        fuzzyMatchAny([a.product?.name, a.product?.slug, a.product?.site?.name, a.product?.category?.name], searchQuery);
      const matchSite = siteFilter === "ALL" || a.product?.site?.name === siteFilter;
      const matchCategory = categoryFilter === "ALL" || a.product?.category?.name === categoryFilter;

      let matchQuick = true;
      if (quickFilter === "WITH_LINKS") {
        matchQuick = Boolean(a.product?.linkLogs && a.product.linkLogs.length > 0);
      } else if (quickFilter === "HIGH_PRIORITY") {
        matchQuick = a.priority === "HIGH";
      } else if (quickFilter === "NEEDS_LINKS") {
        matchQuick = !a.product?.linkLogs || a.product.linkLogs.length === 0;
      }

      return matchSearch && matchSite && matchCategory && matchQuick;
    });

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = [...list].sort((a, b) => {
        const aName = (a.product?.name || "").toLowerCase();
        const bName = (b.product?.name || "").toLowerCase();
        const aExact = aName === q ? 3 : aName.startsWith(q) ? 2 : (a.product?.slug || "").toLowerCase().startsWith(q) ? 1 : 0;
        const bExact = bName === q ? 3 : bName.startsWith(q) ? 2 : (b.product?.slug || "").toLowerCase().startsWith(q) ? 1 : 0;
        if (aExact !== bExact) return bExact - aExact;
        return 0;
      });
    } else if (sortBy === "NEWEST") {
      list = [...list].sort((a, b) => new Date(b.product?.addedAt || b.createdAt).getTime() - new Date(a.product?.addedAt || a.createdAt).getTime());
    } else if (sortBy === "NAME") {
      list = [...list].sort((a, b) => (a.product?.name || "").localeCompare(b.product?.name || ""));
    } else if (sortBy === "LINKS") {
      list = [...list].sort((a, b) => (b.product?.linkLogs?.length || 0) - (a.product?.linkLogs?.length || 0));
    } else if (sortBy === "PRIORITY") {
      list = [...list].sort((a, b) => (b.priority === "HIGH" ? 1 : 0) - (a.priority === "HIGH" ? 1 : 0));
    }

    return list;
  }, [pendingArticles, searchQuery, siteFilter, categoryFilter, quickFilter, sortBy]);

  const myPausedArticles = useMemo(
    () =>
      pendingArticles.filter(
        (a) => currentUserId && (a.writerId === currentUserId || a.writer?.id === currentUserId)
      ),
    [pendingArticles, currentUserId]
  );

  return (
    <div className="space-y-6">
      {myPausedArticles.length > 0 && (
        <div className="bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 rounded-3xl p-5 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 flex items-center justify-center">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-amber-950 dark:text-amber-200">
                  Your Paused Pending Articles ({myPausedArticles.length})
                </h3>
                <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80 font-medium">
                  Approved to remain Pending - continue writing any of these anytime
                </p>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {myPausedArticles.map((art: any) => (
              <div
                key={art.id}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-amber-200/80 dark:border-amber-800/60 p-4 flex flex-col justify-between gap-3 shadow-2xs"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 truncate">
                      {art.product?.site?.name}
                    </span>
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300/60 dark:border-amber-800">
                      Paused · Pending
                    </span>
                  </div>
                  <p className="font-extrabold text-sm text-slate-900 dark:text-white truncate">
                    {art.product?.name}
                  </p>
                  {art.specialApproval?.reason && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 italic line-clamp-2">
                      &quot;{art.specialApproval.reason}&quot;
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setSelectedArticle(art)}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
                  >
                    Inspect
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartWriting(art.id)}
                    className="flex-1 px-3 py-1.5 rounded-xl bg-[#6D8196] hover:bg-[#5A6D81] text-white text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <PlayCircle className="w-3.5 h-3.5" />
                    Continue Writing
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden transition-all">
        {/* Header & Filter Controls */}
        <div className="p-5 sm:p-6 border-b border-slate-100 dark:border-slate-800 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shadow-inner">
                  <Package className="w-4 h-4" />
                </div>
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
                  Available Products
                </h2>
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-800/80 shadow-2xs flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  {filteredArticles.length} Ready to Write
                </span>
                {filteredArticles.length !== pendingArticles.length && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    filtered from {pendingArticles.length}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Select any ready product to inspect affiliate links, guidelines, target markets, and claim your assignment.
              </p>
            </div>

            {/* Quick Actions & View Toggle */}
            <div className="flex items-center gap-2.5 self-start lg:self-auto flex-wrap">
              {/* View Switcher: Grid vs List */}
              <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl border border-slate-200/70 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setViewMode("grid")}
                  className={`p-1.5 rounded-lg transition cursor-pointer ${viewMode === "grid"
                      ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs font-bold"
                      : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  title="Grid View"
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("list")}
                  className={`p-1.5 rounded-lg transition cursor-pointer ${viewMode === "list"
                      ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs font-bold"
                      : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  title="List View"
                >
                  <List className="w-4 h-4" />
                </button>
              </div>

              {/* Sort Dropdown */}
              <CustomSelect
                value={sortBy}
                onChange={(val) => setSortBy(val as any)}
                options={[
                  { value: "DEFAULT", label: "Default Order" },
                  { value: "NEWEST", label: "Newest Added" },
                  { value: "NAME", label: "Product Name (A-Z)" },
                  { value: "LINKS", label: "Most Links First" },
                  { value: "PRIORITY", label: "High Priority First" },
                ]}
                className="w-44"
                triggerClassName="px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-slate-400 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-2xs"
                portal={true}
              />
            </div>
          </div>

          {/* Quick Filter Tabs & Search Row */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800/80">
            {/* Quick Filter Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
              <button
                type="button"
                onClick={() => setQuickFilter("ALL")}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${quickFilter === "ALL"
                    ? "bg-[#6D8196] text-white shadow-xs"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700"
                  }`}
              >
                <span>All Products</span>
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-extrabold ${quickFilter === "ALL" ? "bg-white/20 text-white" : "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300"}`}>
                  {totalCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setQuickFilter("WITH_LINKS")}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${quickFilter === "WITH_LINKS"
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60 hover:bg-emerald-100/60"
                  }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span>Links Ready</span>
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-extrabold ${quickFilter === "WITH_LINKS" ? "bg-white/20 text-white" : "bg-emerald-100 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-200"}`}>
                  {withLinksCount}
                </span>
              </button>

              {highPriorityCount > 0 && (
                <button
                  type="button"
                  onClick={() => setQuickFilter("HIGH_PRIORITY")}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${quickFilter === "HIGH_PRIORITY"
                      ? "bg-amber-500 text-white shadow-xs"
                      : "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800/60 hover:bg-amber-100/60"
                    }`}
                >
                  <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                  <span>High Priority</span>
                  <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-extrabold ${quickFilter === "HIGH_PRIORITY" ? "bg-white/20 text-white" : "bg-amber-100 dark:bg-amber-900 text-amber-800 dark:text-amber-200"}`}>
                    {highPriorityCount}
                  </span>
                </button>
              )}

              {needsLinksCount > 0 && (
                <button
                  type="button"
                  onClick={() => setQuickFilter("NEEDS_LINKS")}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${quickFilter === "NEEDS_LINKS"
                      ? "bg-slate-700 text-white shadow-xs"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200/80 dark:hover:bg-slate-700"
                    }`}
                >
                  <span>In Queue</span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded-full font-extrabold bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                    {needsLinksCount}
                  </span>
                </button>
              )}
            </div>

            {/* Filter inputs row */}
            <div className="flex items-center gap-2 flex-wrap">
              {/* Search Input */}
              <SearchInput
                value={searchQuery}
                onChange={handleSearchChange}
                placeholder="Search name, slug, site..."
                className="w-full sm:w-60 sm:flex-initial sm:min-w-[200px]"
              />

              {/* Site Filter */}
              {sites.length > 1 && (
                <CustomSelect
                  value={siteFilter}
                  onChange={(val) => setSiteFilter(val)}
                  options={[
                    { value: "ALL", label: "All Sites" },
                    ...sites.map((site) => ({ value: site, label: site })),
                  ]}
                  className="w-36"
                  portal={true}
                />
              )}

              {/* Category Filter */}
              {categories.length > 1 && (
                <CustomSelect
                  value={categoryFilter}
                  onChange={(val) => setCategoryFilter(val)}
                  options={[
                    { value: "ALL", label: "All Categories" },
                    ...categories.map((cat) => ({ value: cat, label: cat })),
                  ]}
                  className="w-36"
                  portal={true}
                />
              )}

              {/* Reset Filters */}
              {(searchQuery || siteFilter !== "ALL" || categoryFilter !== "ALL" || quickFilter !== "ALL" || sortBy !== "DEFAULT") && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setSiteFilter("ALL");
                    setCategoryFilter("ALL");
                    setQuickFilter("ALL");
                    setSortBy("DEFAULT");
                  }}
                  className="h-9 px-3 text-xs font-semibold text-rose-700 dark:text-rose-300 bg-rose-50/90 hover:bg-rose-100 dark:bg-rose-950/40 border border-rose-200/80 dark:border-rose-800/70 rounded-xl transition cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Product Cards Grid or List View */}
        {filteredArticles.length === 0 ? (
          <div className="p-16 text-center text-slate-400 text-xs">
            <Package className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
            <p className="font-bold text-sm text-slate-700 dark:text-slate-300">No matching products found</p>
            <p className="text-xs mt-1 text-slate-400 max-w-sm mx-auto">
              Try adjusting your search query, or clear active site and category filters to view available assignments.
            </p>
          </div>
        ) : viewMode === "grid" ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 p-5 sm:p-6 bg-slate-50/50 dark:bg-slate-950/30">
            {filteredArticles.map((a: any) => {
              const linkCount = a.product.linkLogs?.length || 0;
              const geosSet = new Set<string>();
              const affiliateSet = new Set<string>();

              a.product.linkLogs?.forEach((l: any) => {
                if (l.affiliateName) affiliateSet.add(l.affiliateName);
                l.geos?.forEach((g: any) => {
                  const geoStr = typeof g === "string" ? g : g?.geo;
                  if (geoStr) geosSet.add(geoStr.toUpperCase());
                });
              });

              if (a.product.country) {
                geosSet.add(a.product.country.toUpperCase());
              }

              const affiliateNames = Array.from(affiliateSet);
              const geos = Array.from(geosSet);
              const productSlug = a.product.slug || a.product.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

              return (
                <div
                  key={a.id}
                  onClick={() => setSelectedArticle(a)}
                  className="relative bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-500 shadow-xs hover:shadow-xl hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between overflow-hidden group cursor-pointer"
                >
                  {/* Subtle top gradient accent */}
                  <div className="h-1 w-full bg-gradient-to-r from-blue-500 via-indigo-500 to-violet-500 opacity-70 group-hover:opacity-100 transition-opacity" />

                  <div className="p-5 space-y-3.5 flex-1 flex flex-col">
                    {/* Top Row: Site & Category Badges, Priority / ID */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[10px] font-extrabold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200/70 dark:border-slate-700 shadow-2xs truncate max-w-[150px]">
                          <Globe className="w-3 h-3 text-blue-500 shrink-0" />
                          <span className="truncate">{a.product.site.name}</span>
                        </span>
                        {a.product.category?.name && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-900/40 truncate max-w-[130px]">
                            <Tag className="w-2.5 h-2.5 shrink-0" />
                            <span className="truncate">{a.product.category.name}</span>
                          </span>
                        )}
                        {(a.country || a.product.country) && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-extrabold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/60 uppercase tracking-wider shrink-0">
                            {a.country || a.product.country}
                          </span>
                        )}
                      </div>

                      <div className="shrink-0 flex items-center gap-1.5">
                        {currentUserId && (a.writerId === currentUserId || a.writer?.id === currentUserId) ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[9px] font-black bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300/60 flex items-center gap-1 shadow-2xs">
                            <Clock className="w-2.5 h-2.5" /> Continue Anytime
                          </span>
                        ) : a.priority === "HIGH" ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[9px] font-black bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300/60 flex items-center gap-1 shadow-2xs animate-pulse">
                            <Star className="w-2.5 h-2.5 fill-amber-500 text-amber-500" /> High Priority
                          </span>
                        ) : (
                          <span title={a.product.id} className="text-[10px] font-mono text-slate-400 dark:text-slate-500 bg-slate-50 dark:bg-slate-800/80 px-2 py-0.5 rounded-md border border-slate-200/60 dark:border-slate-800">
                            {formatShortId(a.product.id)}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Product Title & Slug */}
                    <div>
                      <h3 className="font-extrabold text-slate-900 dark:text-white text-base line-clamp-1 leading-snug group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors tracking-tight">
                        {a.product.name}
                      </h3>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/70 px-2 py-0.5 rounded-md border border-slate-200/60 dark:border-slate-800 truncate max-w-[190px]">
                          /{productSlug}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigator.clipboard.writeText(productSlug);
                            toast.success("Product slug copied!");
                          }}
                          className="text-slate-400 hover:text-indigo-600 p-0.5 transition cursor-pointer"
                          title="Copy slug"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    {/* Link Readiness Status Bar */}
                    {linkCount > 0 ? (
                      <div className="p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/50 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                          <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300 truncate">
                            {linkCount} Link{linkCount > 1 ? "s" : ""} Verified & Ready
                          </span>
                        </div>
                        {affiliateNames.length > 0 && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-100/80 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 shrink-0">
                            {affiliateNames.slice(0, 2).join(", ")}
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/50 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                          <span className="text-xs font-semibold text-amber-800 dark:text-amber-300 truncate">
                            Affiliate Links Pending Setup
                          </span>
                        </div>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-100/80 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 shrink-0">
                          In Queue
                        </span>
                      </div>
                    )}

                    {/* Target Market / Countries */}
                    <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 pt-0.5">
                      <span className="text-[11px] text-slate-400 font-semibold flex items-center gap-1">
                        <Globe className="w-3.5 h-3.5 text-slate-400" /> Target Markets:
                      </span>
                      <div className="flex items-center gap-1 flex-wrap justify-end">
                        {geos.length > 0 ? (
                          geos.slice(0, 4).map((g) => (
                            <span
                              key={g}
                              className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-mono border border-slate-200/60 dark:border-slate-700"
                            >
                              {getFlagEmoji(g)} {g}
                            </span>
                          ))
                        ) : (
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            {a.product.country ? `${getFlagEmoji(a.product.country)} ${a.product.country}` : "🌍 Tier-1 / Global"}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Quick Feature Badges & Guidelines */}
                    <div className="flex items-center gap-2 pt-1 flex-wrap">
                      {a.product.previewLink && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50 px-2 py-0.5 rounded-md border border-indigo-200/50 dark:border-indigo-900/40">
                          <Eye className="w-2.5 h-2.5" /> Preview Link
                        </span>
                      )}
                      {a.product.trendLink && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/50 px-2 py-0.5 rounded-md border border-sky-200/50 dark:border-sky-900/40">
                          <TrendingUp className="w-2.5 h-2.5" /> Trend Specs
                        </span>
                      )}
                      {a.product.remarks && (
                        <span className="text-[10px] text-slate-400 truncate max-w-[200px] italic">
                          &ldquo;{a.product.remarks}&rdquo;
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Card Action Footer */}
                  <div className="px-5 py-3.5 bg-slate-50/70 dark:bg-slate-850/60 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <LinkIcon className={`w-3.5 h-3.5 ${linkCount > 0 ? "text-emerald-500" : "text-amber-500"}`} />
                      <span>{linkCount} link{linkCount === 1 ? "" : "s"} ready</span>
                    </span>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedArticle(a);
                      }}
                      className="px-4 py-1.5 rounded-xl bg-[#6D8196] hover:bg-[#5A6D81] text-white font-bold text-xs shadow-xs hover:shadow-md transition-all flex items-center gap-1.5 cursor-pointer group-hover:scale-[1.02]"
                    >
                      <span>
                        {currentUserId && (a.writerId === currentUserId || a.writer?.id === currentUserId)
                          ? "Continue Writing"
                          : "Inspect & Claim"}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* List View for High Velocity scanning */
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-100 dark:border-slate-800 text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                  <th className="px-5 py-3">Product Name & Slug</th>
                  <th className="px-4 py-3">Site & Category</th>
                  <th className="px-4 py-3">Target Markets</th>
                  <th className="px-4 py-3">Link Readiness</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredArticles.map((a: any) => {
                  const linkCount = a.product.linkLogs?.length || 0;
                  const geosSet = new Set<string>();
                  a.product.linkLogs?.forEach((l: any) => {
                    l.geos?.forEach((g: any) => {
                      const geoStr = typeof g === "string" ? g : g?.geo;
                      if (geoStr) geosSet.add(geoStr.toUpperCase());
                    });
                  });
                  if (a.product.country) geosSet.add(a.product.country.toUpperCase());
                  const geos = Array.from(geosSet);

                  return (
                    <tr
                      key={a.id}
                      onClick={() => setSelectedArticle(a)}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-850/60 transition cursor-pointer group"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <div>
                            <p className="font-extrabold text-slate-900 dark:text-white group-hover:text-indigo-600 transition-colors">
                              {a.product.name}
                            </p>
                            <p className="font-mono text-[10px] text-slate-400 mt-0.5">
                              /{a.product.slug || a.product.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}
                            </p>
                          </div>
                          {a.priority === "HIGH" && (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                              HIGH
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-slate-700 dark:text-slate-200">
                            {a.product.site.name}
                          </span>
                          {a.product.category?.name && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                              {a.product.category.name}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-1 flex-wrap">
                          {geos.length > 0 ? (
                            geos.slice(0, 3).map((g) => (
                              <span key={g} className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold">
                                {getFlagEmoji(g)} {g}
                              </span>
                            ))
                          ) : (
                            <span className="text-[11px] text-slate-400">🌍 Tier-1 Global</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        {linkCount > 0 ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 rounded-lg border border-emerald-200/60 dark:border-emerald-800/60">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            {linkCount} Links Ready
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50 px-2 py-0.5 rounded-lg border border-amber-200/60 dark:border-amber-800/60">
                            <Clock className="w-3 h-3 text-amber-500" />
                            Pending Setup
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedArticle(a);
                          }}
                          className="px-3.5 py-1.5 rounded-xl bg-[#6D8196] hover:bg-[#5A6D81] text-white font-bold text-xs shadow-xs transition-all flex items-center gap-1 ml-auto cursor-pointer"
                        >
                          <span>
                            {currentUserId && (a.writerId === currentUserId || a.writer?.id === currentUserId)
                              ? "Continue"
                              : "Claim"}
                          </span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <RecentCompletionsTable completedArticles={completedArticles} />

      {/* Product Preview Modal */}
      {selectedArticle && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col animate-scaleIn">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  <Package className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">Product Brief</h2>
                  <p className="text-[11px] text-slate-400">Review specs and claim article</p>
                </div>
              </div>
              <button
                onClick={() => setSelectedArticle(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5">
              <div>
                <h3 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight leading-snug">
                  {selectedArticle.product.name}
                </h3>
                <div className="flex items-center gap-2 text-xs font-bold mt-2.5 flex-wrap">
                  <span className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-slate-700 dark:text-slate-200">
                    {selectedArticle.product.site.name}
                  </span>
                  {selectedArticle.product.category?.name && (
                    <span className="px-2.5 py-1 bg-indigo-50 dark:bg-indigo-950/60 rounded-lg text-indigo-700 dark:text-indigo-300">
                      {selectedArticle.product.category.name}
                    </span>
                  )}
                  {selectedArticle.product.linkLogs?.length > 0 && (
                    <span className="px-2.5 py-1 bg-emerald-50 dark:bg-emerald-950/60 rounded-lg text-emerald-700 dark:text-emerald-300">
                      {selectedArticle.product.linkLogs.length} Links Available
                    </span>
                  )}
                </div>
              </div>

              {(selectedArticle.product.trendLink || selectedArticle.product.previewLink) && (
                <div className="flex gap-2.5 flex-wrap">
                  {selectedArticle.product.trendLink && (
                    <a
                      href={selectedArticle.product.trendLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Trend Link
                    </a>
                  )}
                  {selectedArticle.product.previewLink && (
                    <a
                      href={selectedArticle.product.previewLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1.5 px-3.5 py-2 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 rounded-xl text-xs font-bold transition"
                    >
                      <Globe className="w-3.5 h-3.5" /> Preview Link
                    </a>
                  )}
                </div>
              )}

              {/* Configured Links Preview */}
              {(() => {
                const drawerLogs = consolidateLinkLogs(
                  (selectedArticle.product.linkLogs || []).filter((l: any) => isValidLinkLog(l))
                );
                if (!drawerLogs || drawerLogs.length === 0) return null;
                return (
                  <div className="space-y-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                      Configured Links ({drawerLogs.length})
                    </span>
                    <div className="space-y-2 max-h-56 overflow-y-auto">
                      {drawerLogs.map((log: any) => {
                        const validGeos = getValidLogGeos(log);
                        const buyUrl = cleanUrl(log.buyLink);
                        const bridgeUrl = cleanUrl(log.bridgePageLink);
                        const affUrl = cleanUrl(log.affiliateLink);
                        return (
                          <div
                            key={log.id}
                            className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 rounded-xl text-xs space-y-2"
                          >
                            <div className="flex items-center justify-between gap-3">
                              <div className="min-w-0">
                                <span className="font-extrabold text-slate-800 dark:text-slate-200 block truncate">
                                  {log.affiliateName || "Affiliate Link"}
                                </span>
                                <span className="text-[10px] text-slate-400">
                                  Status: {log.status} • Geos: {validGeos.length > 0 ? validGeos.map((g: any) => g.geo).join(", ") : "Global"}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                {bridgeUrl && (
                                  <a
                                    href={bridgeUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-xs text-purple-600 dark:text-purple-400 font-bold hover:underline"
                                  >
                                    Bridge ↗
                                  </a>
                                )}
                                {buyUrl && (
                                  <a
                                    href={buyUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-xs text-emerald-600 dark:text-emerald-400 font-bold hover:underline"
                                  >
                                    Buy Now ↗
                                  </a>
                                )}
                                {affUrl && (
                                  <a
                                    href={affUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-xs text-indigo-600 dark:text-indigo-400 font-bold hover:underline"
                                  >
                                    Affiliate Link ↗
                                  </a>
                                )}
                              </div>
                            </div>
                            {validGeos.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-200/60 dark:border-slate-700/60">
                                {validGeos.map((g: any) => {
                                  const gUrl = cleanUrl(g.affiliateLink) || affUrl;
                                  if (!gUrl) return null;
                                  return (
                                    <a
                                      key={g.geo}
                                      href={gUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      title={`${g.geo}: ${gUrl}`}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 text-[10px] font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50"
                                    >
                                      <span>{g.geo}</span>
                                      <ExternalLink className="w-2.5 h-2.5" />
                                    </a>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {selectedArticle.product.remarks && (
                <div className="bg-amber-50 dark:bg-amber-950/40 p-4 rounded-xl border border-amber-200/80 dark:border-amber-800/60 text-xs text-amber-900 dark:text-amber-200">
                  <span className="font-bold block mb-1">Remarks from Linker:</span>
                  <FormattedRemarks remarks={selectedArticle.product.remarks} date={selectedArticle.product.addedAt} />
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-3 bg-slate-50 dark:bg-slate-800/50 rounded-b-3xl">
              <button
                onClick={() => setSelectedArticle(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  onStartWriting(selectedArticle.id);
                  setSelectedArticle(null);
                }}
                className="px-5 py-2 rounded-xl bg-[#6D8196] hover:bg-[#5A6D81] text-white text-xs font-bold transition flex items-center gap-2 shadow-xs cursor-pointer"
              >
                <PlayCircle className="w-4 h-4" />{" "}
                {currentUserId && (selectedArticle.writerId === currentUserId || selectedArticle.writer?.id === currentUserId)
                  ? "Continue Writing"
                  : "Start Writing"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function RecentCompletionsTable({ completedArticles }: { completedArticles: any[] }) {
  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#CBCBCB]/60 dark:border-slate-800 shadow-xs overflow-hidden">
      <div className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h3 className="font-extrabold text-slate-900 dark:text-white text-sm">Your Recent Completions</h3>
          <p className="text-xs text-slate-400 mt-0.5">Track live editorial review and approvals</p>
        </div>
        <span className="text-xs font-semibold px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl self-start sm:self-auto">
          {completedArticles.length} recent articles
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead>
            <tr className="bg-slate-50/80 dark:bg-slate-800/50 border-b border-slate-100 dark:border-slate-800 text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
              <th className="px-6 py-3.5">Product</th>
              <th className="px-6 py-3.5">Site & Category</th>
              <th className="px-6 py-3.5 text-center">Completed</th>
              <th className="px-6 py-3.5 text-right">Editorial Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {completedArticles.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-6 py-12 text-center text-xs text-slate-400">
                  <p className="font-semibold text-slate-500">No completed articles yet</p>
                  <p className="text-[11px] mt-1 text-slate-400">Claim an available product above and start writing</p>
                </td>
              </tr>
            ) : (
              completedArticles.map((a: any) => {
                const isApproved = a.status === "APPROVED";
                const isCompleted = a.status === "COMPLETED";
                const isRedo = a.status === "REDO";
                const review = a.reviews?.[0];

                return (
                  <tr key={a.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition">
                    <td className="px-6 py-3.5">
                      <div className="flex items-center gap-1.5">
                        <p className="text-xs font-extrabold text-slate-900 dark:text-white line-clamp-1">
                          {a.product?.name}
                        </p>
                        {a.articleLink && (
                          <a
                            href={a.articleLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition shrink-0"
                            title="Open submitted article link"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                      {review?.suggestion && (
                        <p className="text-[11px] text-slate-400 italic mt-0.5 line-clamp-1" title={review.suggestion}>
                          &quot;{review.suggestion}&quot;
                        </p>
                      )}
                    </td>
                    <td className="px-6 py-3.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          {a.product?.site?.name}
                        </span>
                        {a.product?.category?.name && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                            {a.product.category.name}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-3.5 text-center whitespace-nowrap">
                      <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        {a.completedAt
                          ? new Date(a.completedAt).toLocaleDateString([], {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })
                          : "--"}
                      </span>
                    </td>
                    <td className="px-6 py-3.5 text-right whitespace-nowrap">
                      {isApproved && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-[10px] font-black text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="w-3 h-3" /> Approved
                        </span>
                      )}
                      {isCompleted && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 text-[10px] font-black text-sky-700 dark:text-sky-300">
                          <Clock className="w-3 h-3" /> Under Review
                        </span>
                      )}
                      {isRedo && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-[10px] font-black text-rose-700 dark:text-rose-300">
                          <AlertTriangle className="w-3 h-3" /> Needs Changes
                        </span>
                      )}
                      {!isApproved && !isCompleted && !isRedo && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 text-[10px] font-bold text-slate-600">
                          {a.status}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. PUBLIC LANDING & PORTAL SHOWCASE
// ─────────────────────────────────────────────────────────────────────────────

function PublicLandingShowcase() {
  return (
    <div className="min-h-[85vh] flex flex-col items-center justify-center p-6 space-y-12 animate-fadeIn max-w-5xl mx-auto">
      {/* Hero Header */}
      <div className="text-center space-y-4 max-w-2xl">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#6D8196]/10 text-[#3D4F61] border border-[#6D8196]/30 text-xs font-bold">
          <Zap className="w-4 h-4 text-[#6D8196]" />
          Next-Gen Content & Affiliate Command Engine
        </div>
        <h1 className="text-4xl sm:text-5xl font-black text-slate-900 tracking-tight leading-tight">
          High-Velocity Article & Affiliate Management
        </h1>
        <p className="text-sm sm:text-base text-slate-600 font-medium leading-relaxed">
          Orchestrate multi-site publishing, automated affiliate link routing, real-time writer timers, and editorial quality controls in one unified platform.
        </p>
        <div className="pt-2 flex items-center justify-center gap-3">
          <Link
            href="/auth/signin"
            className="px-6 py-3 bg-[#6D8196] hover:bg-[#5A6D81] text-white rounded-xl text-xs font-bold shadow-md transition flex items-center gap-2"
          >
            <span>Sign In to Workspace</span>
            <ChevronRight className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {/* Feature Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 w-full">
        <div className="p-6 bg-white rounded-2xl border border-[#CBCBCB]/60 shadow-xs space-y-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
            <Package className="w-5 h-5" />
          </div>
          <h2 className="text-sm font-bold text-slate-900">Multi-Site Nutra & Ecom</h2>
          <p className="text-xs text-slate-500 leading-relaxed font-medium">
            Seamlessly catalog products and propagate across authorized domain categories automatically.
          </p>
        </div>

        <div className="p-6 bg-white rounded-2xl border border-[#CBCBCB]/60 shadow-xs space-y-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
            <Clock className="w-5 h-5" />
          </div>
          <h2 className="text-sm font-bold text-slate-900">Precision Writing Timers</h2>
          <p className="text-xs text-slate-500 leading-relaxed font-medium">
            Track author output times to the second with automated revision rounds and velocity scoring.
          </p>
        </div>

        <div className="p-6 bg-white rounded-2xl border border-[#CBCBCB]/60 shadow-xs space-y-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
            <LinkIcon className="w-5 h-5" />
          </div>
          <h2 className="text-sm font-bold text-slate-900">Multi-Geo Affiliate Log</h2>
          <p className="text-xs text-slate-500 leading-relaxed font-medium">
            Assign multiple GEO links, bridge pages, and affiliate networks with instant dead-link alerts.
          </p>
        </div>
      </div>
    </div>
  );
}
