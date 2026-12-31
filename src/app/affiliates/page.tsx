"use client";

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ChevronDown,
  ChevronRight,
  Download,
  Edit2,
  ExternalLink,
  LayoutGrid,
  List,
  Moon,
  Package,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sun,
  Trash2,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { useTheme } from "@/context/ThemeContext";
import {
  AffiliateData,
  AffiliateOwnerData,
  AffiliateSortKey,
  AffiliatesTabKey,
  AffiliatesViewMode,
  LinkerSummary,
  ProductItem,
  SiteItem,
  StatsSummary,
  TimePeriod,
  buildAffiliatesCsv,
  computeAffiliatesBoard,
  computePeriodRange,
  formatAuditDate,
  formatSharePercent,
  getLastModifiedDisplay,
  getNetworkInitials,
  validateCustomDateRange,
} from "@/lib/affiliatesBoard";
import CustomSelect from "@/components/CustomSelect";
import ConfirmDialog from "@/components/ConfirmDialog";
import AffiliateProductDrawer from "@/components/affiliates/AffiliateProductDrawer";
import {
  AffiliateNetworkModal,
  AffiliateOwnerModal,
  OwnerOption,
} from "@/components/affiliates/AffiliateModals";

const PERIOD_LABELS: Record<TimePeriod, string> = {
  all: "All time",
  today: "Today",
  yesterday: "Yesterday",
  this_week: "This week",
  this_month: "This month",
  last_month: "Last month",
  custom: "Custom range",
};

export default function AffiliatesPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const { resolvedTheme, toggleTheme } = useTheme();
  const prefersReducedMotion = useReducedMotion();

  const userId = session?.user?.id ? String(session.user.id) : "anon";
  const userRole = session?.user?.role || "USER";
  const canAccess =
    userRole === "SUPER_ADMIN" || userRole === "ADMIN" || userRole === "LINKER";

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [summary, setSummary] = useState<StatsSummary | null>(null);
  const [affiliates, setAffiliates] = useState<AffiliateData[]>([]);
  const [owners, setOwners] = useState<AffiliateOwnerData[]>([]);
  const [allOwners, setAllOwners] = useState<OwnerOption[]>([]);
  const [linkers, setLinkers] = useState<LinkerSummary[]>([]);
  const [sites, setSites] = useState<SiteItem[]>([]);

  // Controls
  const [activeTab, setActiveTab] = useState<AffiliatesTabKey>("affiliates");
  const [search, setSearch] = useState("");
  const [selectedSiteId, setSelectedSiteId] = useState("all");
  const [sortBy, setSortBy] = useState<AffiliateSortKey>("most_products");
  const [viewMode, setViewMode] = useState<AffiliatesViewMode>(() => {
    if (typeof window === "undefined") return "list";
    return localStorage.getItem(`pref_affiliates_view:${userId}`) === "grid"
      ? "grid"
      : "list";
  });

  // Period state (Asia/Kathmandu boundaries)
  const [timePeriod, setTimePeriod] = useState<TimePeriod>("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [customEditorOpen, setCustomEditorOpen] = useState(false);
  const [draftCustomStart, setDraftCustomStart] = useState("");
  const [draftCustomEnd, setDraftCustomEnd] = useState("");
  const [customDateError, setCustomDateError] = useState<string | null>(null);

  // List expansion & disclosures
  const [expandedNetworks, setExpandedNetworks] = useState<Record<string, boolean>>({});
  const [manualToggleIds, setManualToggleIds] = useState<Record<string, boolean>>({});
  const [expandedContributors, setExpandedContributors] = useState<Record<string, boolean>>({});
  const [showZeroNetworks, setShowZeroNetworks] = useState(false);

  // Drawers & Modals
  const [drawerState, setDrawerState] = useState<{
    isOpen: boolean;
    title: string;
    subtitle: string;
    products: ProductItem[];
  }>({ isOpen: false, title: "", subtitle: "", products: [] });

  const [networkModalOpen, setNetworkModalOpen] = useState(false);
  const [editingAffiliate, setEditingAffiliate] = useState<AffiliateData | null>(null);
  const [ownerModalOpen, setOwnerModalOpen] = useState(false);
  const [editingOwner, setEditingOwner] = useState<OwnerOption | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{
    id: string;
    name: string;
    kind: "affiliate" | "owner";
  } | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const tabRefs = useRef<Map<AffiliatesTabKey, HTMLButtonElement>>(new Map());
  const [underlineStyle, setUnderlineStyle] = useState<{ left: number; width: number }>({
    left: 0,
    width: 0,
  });
  const abortRef = useRef<AbortController | null>(null);
  const hasAutoExpandedRef = useRef(false);

  const handleViewModeChange = (next: AffiliatesViewMode) => {
    setViewMode(next);
    try {
      localStorage.setItem(`pref_affiliates_view:${userId}`, next);
    } catch {
      // ignore storage errors
    }
  };

  const loadStats = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (status !== "authenticated" || !canAccess) return;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      if (!opts?.silent) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }
      setFetchError(null);

      try {
        const url = new URL("/api/affiliates/stats", window.location.origin);
        if (selectedSiteId && selectedSiteId !== "all") {
          url.searchParams.set("siteId", selectedSiteId);
        }
        if (startDate) url.searchParams.set("startDate", startDate);
        if (endDate) url.searchParams.set("endDate", endDate);

        const res = await fetch(url.toString(), {
          cache: "no-store",
          signal: controller.signal,
        });
        if (res.status === 401 || res.status === 403) {
          toast.error("You do not have permission to view affiliate insights.");
          router.push("/");
          return;
        }
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load affiliate insights");

        setSummary(data.summary);
        const nextAffiliates: AffiliateData[] = data.affiliates || [];
        setAffiliates(nextAffiliates);
        setOwners(data.owners || []);
        setAllOwners(data.allOwners || []);
        setLinkers(data.linkers || []);
        setSites(data.sites || []);

        // Auto-expand if only 1 network has results & list is small on initial load
        if (!hasAutoExpandedRef.current) {
          hasAutoExpandedRef.current = true;
          const active = nextAffiliates.filter((a) => a.productCount > 0);
          if (active.length === 1 && active[0].products.length <= 6) {
            setExpandedNetworks((prev) =>
              manualToggleIds[active[0].id] ? prev : { ...prev, [active[0].id]: true }
            );
          }
        }
      } catch (err: unknown) {
        if ((err as { name?: string })?.name === "AbortError") return;
        const msg = err instanceof Error ? err.message : "Failed to load affiliate insights";
        setFetchError(msg);
      } finally {
        if (abortRef.current === controller) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [status, canAccess, selectedSiteId, startDate, endDate, router, manualToggleIds]
  );

  useEffect(() => {
    if (status === "loading") return;
    if (!canAccess) {
      router.push("/");
      return;
    }
    const controller = new AbortController();
    const url = new URL("/api/affiliates/stats", window.location.origin);
    if (selectedSiteId && selectedSiteId !== "all") {
      url.searchParams.set("siteId", selectedSiteId);
    }
    if (startDate) url.searchParams.set("startDate", startDate);
    if (endDate) url.searchParams.set("endDate", endDate);

    fetch(url.toString(), { cache: "no-store", signal: controller.signal })
      .then(async (res) => {
        if (res.status === 401 || res.status === 403) {
          toast.error("You do not have permission to view affiliate statistics.");
          router.push("/");
          return null;
        }
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load affiliate insights");
        return data;
      })
      .then((data) => {
        if (!data) return;
        setSummary(data.summary);
        const nextAffiliates: AffiliateData[] = data.affiliates || [];
        setAffiliates(nextAffiliates);
        setOwners(data.owners || []);
        setAllOwners(data.allOwners || []);
        setLinkers(data.linkers || []);
        setSites(data.sites || []);
        setFetchError(null);
        setLoading(false);
        setRefreshing(false);
        if (!hasAutoExpandedRef.current) {
          hasAutoExpandedRef.current = true;
          const active = nextAffiliates.filter((a) => a.productCount > 0);
          if (active.length === 1 && active[0].products.length <= 6) {
            setExpandedNetworks((prev) =>
              manualToggleIds[active[0].id] ? prev : { ...prev, [active[0].id]: true }
            );
          }
        }
      })
      .catch((err: unknown) => {
        if ((err as { name?: string })?.name === "AbortError") return;
        setFetchError(
          err instanceof Error ? err.message : "Failed to load affiliate insights"
        );
        setLoading(false);
        setRefreshing(false);
      });

    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, canAccess, selectedSiteId, startDate, endDate]);

  // Ctrl/Cmd+K focuses search when no modal/drawer is open
  useEffect(() => {
    const anyModalOpen =
      drawerState.isOpen ||
      networkModalOpen ||
      ownerModalOpen ||
      Boolean(pendingDelete) ||
      customEditorOpen;

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k" && !anyModalOpen) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [drawerState.isOpen, networkModalOpen, ownerModalOpen, pendingDelete, customEditorOpen]);

  const handlePeriodSelect = (next: TimePeriod) => {
    if (next === "custom") {
      setDraftCustomStart(startDate || computePeriodRange("today").startDate);
      setDraftCustomEnd(endDate || computePeriodRange("today").endDate);
      setCustomDateError(null);
      setCustomEditorOpen(true);
      return;
    }
    setCustomEditorOpen(false);
    setTimePeriod(next);
    const range = computePeriodRange(next);
    setStartDate(range.startDate);
    setEndDate(range.endDate);
  };

  const handleApplyCustomRange = (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateCustomDateRange(draftCustomStart, draftCustomEnd);
    if (err) {
      setCustomDateError(err);
      return;
    }
    setCustomDateError(null);
    setTimePeriod("custom");
    setStartDate(draftCustomStart);
    setEndDate(draftCustomEnd || draftCustomStart);
    setCustomEditorOpen(false);
  };

  const handleClearCustomRange = () => {
    setCustomEditorOpen(false);
    setTimePeriod("all");
    setStartDate("");
    setEndDate("");
  };

  const board = useMemo(
    () =>
      computeAffiliatesBoard({
        affiliates,
        owners,
        linkers,
        search,
        sort: sortBy,
      }),
    [affiliates, owners, linkers, search, sortBy]
  );

  const updateUnderline = useCallback(() => {
    const el = tabRefs.current.get(activeTab);
    if (!el) return;
    setUnderlineStyle({ left: el.offsetLeft, width: el.offsetWidth });
  }, [activeTab]);

  useLayoutEffect(() => {
    updateUnderline();
  }, [activeTab, affiliates.length, owners.length, linkers.length, updateUnderline]);

  useEffect(() => {
    window.addEventListener("resize", updateUnderline);
    return () => window.removeEventListener("resize", updateUnderline);
  }, [updateUnderline]);

  const totalVolume = summary?.totalAffiliateProducts ?? 0;
  const singleContributor =
    linkers.filter((l) => l.affiliateProductsCount > 0).length === 1
      ? linkers.find((l) => l.affiliateProductsCount > 0)?.userName
      : null;

  const handleExportCsv = () => {
    const csv = buildAffiliatesCsv({
      tab: activeTab,
      affiliates: board.filteredAffiliates,
      owners: board.filteredOwners,
      linkers: board.filteredLinkers,
      totalAffiliateProducts: totalVolume,
    });
    const suffix = startDate ? `_${startDate}_to_${endDate || startDate}` : "_all_time";
    const filename =
      activeTab === "affiliates"
        ? `affiliate_networks${suffix}.csv`
        : activeTab === "owners"
          ? `affiliate_owners${suffix}.csv`
          : `affiliate_linkers${suffix}.csv`;

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filename}`);
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setPendingDelete(null);
    try {
      const endpoint =
        target.kind === "owner"
          ? `/api/affiliate-owners/${target.id}`
          : `/api/affiliates/${target.id}`;
      const res = await fetch(endpoint, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to delete");
      toast.success(`Deleted "${target.name}"`);
      void loadStats({ silent: true });
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to delete");
    }
  };

  const toggleNetworkExpand = (id: string) => {
    setManualToggleIds((prev) => ({ ...prev, [id]: true }));
    setExpandedNetworks((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const isSearching = Boolean(search.trim());
  const visibleZeroNetworks = isSearching
    ? board.emptyNetworks
    : showZeroNetworks
      ? board.emptyNetworks
      : [];

  return (
    <div className="min-h-screen bg-[#F6F7FB] dark:bg-[#10131D] text-[#171C30] dark:text-[#F1F3FA]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Header */}
        <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-[28px] sm:text-[32px] font-bold tracking-tight text-[#171C30] dark:text-[#F1F3FA]">
              Affiliate insights
            </h1>
            <p className="text-sm sm:text-[15px] text-[#5D6980] dark:text-[#A8B3C8]">
              Track products, network ownership and linker activity.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${resolvedTheme === "dark" ? "light" : "dark"} mode`}
              className="min-w-[40px] min-h-[40px] px-2.5 rounded-xl bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E] inline-flex items-center justify-center hover:border-[#4751D7] cursor-pointer"
            >
              {resolvedTheme === "dark" ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-[#4751D7]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => loadStats({ silent: true })}
              disabled={refreshing || loading}
              className="min-h-[40px] px-3.5 rounded-xl bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E] text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#4751D7] cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={loading || Boolean(fetchError)}
              className="min-h-[40px] px-3.5 rounded-xl bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E] text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#4751D7] cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingOwner(null);
                setOwnerModalOpen(true);
              }}
              className="min-h-[40px] px-3.5 rounded-xl bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E] text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#4751D7] cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>Add owner</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingAffiliate(null);
                setNetworkModalOpen(true);
              }}
              className="min-h-[40px] px-4 rounded-xl bg-[#4751D7] hover:bg-[#3A43BE] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Add affiliate</span>
            </button>
          </div>
        </header>

        {/* 4-Section Summary Strip */}
        <section
          aria-label="Affiliate summary"
          className="bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E] rounded-2xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-[#E1E5EE] dark:divide-[#30384E] overflow-hidden shadow-2xs"
        >
          <div className="p-4 sm:p-5 space-y-1">
            <span className="text-xs font-medium text-[#5D6980] dark:text-[#A8B3C8] block">
              Affiliate products
            </span>
            <div className="text-xl sm:text-2xl font-bold tabular-nums">
              {loading ? "—" : totalVolume}
            </div>
            <p className="text-xs text-[#5D6980] dark:text-[#A8B3C8] tabular-nums">
              {loading
                ? "Loading…"
                : `${summary?.activeAffiliatesCount ?? 0} contributing ${(summary?.activeAffiliatesCount ?? 0) === 1 ? "network" : "networks"}`}
            </p>
          </div>

          <div className="p-4 sm:p-5 space-y-1">
            <span className="text-xs font-medium text-[#5D6980] dark:text-[#A8B3C8] block">
              Top network
            </span>
            <div className="text-xl sm:text-2xl font-bold truncate">
              {loading
                ? "—"
                : summary?.topAffiliate
                  ? summary.topAffiliate.name
                  : "No products"}
            </div>
            <p className="text-xs text-[#5D6980] dark:text-[#A8B3C8] tabular-nums">
              {loading
                ? "Loading…"
                : summary?.topAffiliate
                  ? `${summary.topAffiliate.count} products (${formatSharePercent(summary.topAffiliate.count, totalVolume)}%)`
                  : "0% share in selected scope"}
            </p>
          </div>

          <div className="p-4 sm:p-5 space-y-1">
            <span className="text-xs font-medium text-[#5D6980] dark:text-[#A8B3C8] block">
              Registered networks
            </span>
            <div className="text-xl sm:text-2xl font-bold tabular-nums">
              {loading ? "—" : summary?.totalAffiliates ?? 0}
            </div>
            <p className="text-xs text-[#5D6980] dark:text-[#A8B3C8] tabular-nums">
              {loading
                ? "Loading…"
                : `${summary?.activeAffiliatesCount ?? 0} with products`}
            </p>
          </div>

          <div className="p-4 sm:p-5 space-y-1">
            <span className="text-xs font-medium text-[#5D6980] dark:text-[#A8B3C8] block">
              Contributing linkers
            </span>
            <div className="text-xl sm:text-2xl font-bold tabular-nums">
              {loading ? "—" : summary?.totalContributingLinkers ?? 0}
            </div>
            <p className="text-xs text-[#5D6980] dark:text-[#A8B3C8] truncate">
              {loading
                ? "Loading…"
                : singleContributor
                  ? singleContributor
                  : `${summary?.unownedAffiliatesCount ?? 0} networks need owner`}
            </p>
          </div>
        </section>

        {/* Tabs */}
        <div className="border-b border-[#E1E5EE] dark:border-[#30384E]">
          <div role="tablist" aria-label="Affiliate views" className="relative flex items-center gap-1 overflow-x-auto no-scrollbar">
            {[
              { key: "affiliates" as const, label: "Networks", count: affiliates.length },
              { key: "owners" as const, label: "Owners", count: owners.length },
              { key: "linkers" as const, label: "Linkers", count: linkers.length },
            ].map((t) => {
              const active = activeTab === t.key;
              return (
                <button
                  key={t.key}
                  ref={(el) => {
                    if (el) tabRefs.current.set(t.key, el);
                    else tabRefs.current.delete(t.key);
                  }}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(t.key)}
                  className={`relative shrink-0 min-h-[44px] px-3.5 py-2.5 text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4751D7] ${
                    active
                      ? "text-[#4751D7] dark:text-[#A8AEFF]"
                      : "text-[#5D6980] hover:text-[#171C30] dark:text-[#A8B3C8] dark:hover:text-[#F1F3FA]"
                  }`}
                >
                  <span>{t.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[11px] font-semibold tabular-nums ${
                      active
                        ? "bg-indigo-50 text-[#4751D7] dark:bg-indigo-950/70 dark:text-[#A8AEFF]"
                        : "bg-slate-200/70 text-[#5D6980] dark:bg-[#191D2B] dark:text-[#A8B3C8]"
                    }`}
                  >
                    {t.count}
                  </span>
                </button>
              );
            })}

            <motion.span
              aria-hidden="true"
              className="absolute bottom-0 h-[2.5px] rounded-full bg-[#4751D7] dark:bg-[#A8AEFF] pointer-events-none"
              animate={{ left: underlineStyle.left, width: underlineStyle.width }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { duration: 0.18, ease: [0.22, 1, 0.36, 1] }
              }
            />
          </div>
        </div>

        {/* Consolidated Toolbar */}
        <div className="space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-1 min-w-0">
              <div className="relative flex-1 min-w-0 lg:max-w-md">
                <Search className="w-4 h-4 text-[#5D6980] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape" && search) {
                      e.preventDefault();
                      e.stopPropagation();
                      setSearch("");
                    }
                  }}
                  aria-label="Search networks, owners, linkers, or products"
                  placeholder="Search networks, products, owners, or linkers…"
                  className="w-full h-11 min-h-[44px] pl-10 pr-16 text-sm rounded-xl bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E] focus:outline-none focus:border-[#4751D7]"
                />
                {search ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch("");
                      searchInputRef.current?.focus();
                    }}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 min-w-[32px] min-h-[32px] rounded-lg flex items-center justify-center text-[#5D6980] hover:text-[#171C30] dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                ) : (
                  <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold text-[#5D6980] bg-[#F6F7FB] dark:bg-[#10131D] border border-[#E1E5EE] dark:border-[#30384E] rounded absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                    Ctrl+K
                  </kbd>
                )}
              </div>

              {activeTab === "affiliates" && (
                <div
                  role="group"
                  aria-label="Network view mode"
                  className="inline-flex items-center p-1 rounded-xl bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E] shrink-0 lg:hidden"
                >
                  <button
                    type="button"
                    aria-label="List view"
                    aria-pressed={viewMode === "list"}
                    onClick={() => handleViewModeChange("list")}
                    className={`min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center cursor-pointer ${
                      viewMode === "list"
                        ? "bg-[#4751D7] text-white"
                        : "text-[#5D6980] dark:text-[#A8B3C8]"
                    }`}
                  >
                    <List className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Grid view"
                    aria-pressed={viewMode === "grid"}
                    onClick={() => handleViewModeChange("grid")}
                    className={`min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center cursor-pointer ${
                      viewMode === "grid"
                        ? "bg-[#4751D7] text-white"
                        : "text-[#5D6980] dark:text-[#A8B3C8]"
                    }`}
                  >
                    <LayoutGrid className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <CustomSelect
                value={timePeriod}
                onChange={(v) => handlePeriodSelect(v as TimePeriod)}
                options={[
                  { value: "all", label: "All time" },
                  { value: "today", label: "Today" },
                  { value: "yesterday", label: "Yesterday" },
                  { value: "this_week", label: "This week" },
                  { value: "this_month", label: "This month" },
                  { value: "last_month", label: "Last month" },
                  { value: "custom", label: "Custom range…" },
                ]}
                className="w-40 shrink-0"
                portal={true}
              />

              <CustomSelect
                value={selectedSiteId}
                onChange={(v) => setSelectedSiteId(v)}
                options={[
                  { value: "all", label: "All sites" },
                  ...sites.map((s) => ({ value: s.id, label: s.name })),
                ]}
                className="w-40 shrink-0"
                portal={true}
              />

              <CustomSelect
                value={sortBy}
                onChange={(v) => setSortBy(v as AffiliateSortKey)}
                options={[
                  { value: "most_products", label: "Most products" },
                  { value: "fewest_products", label: "Fewest products" },
                  { value: "name_asc", label: "Name A–Z" },
                  { value: "name_desc", label: "Name Z–A" },
                ]}
                className="w-40 shrink-0"
                portal={true}
              />

              {activeTab === "affiliates" && (
                <div
                  role="group"
                  aria-label="Network view mode"
                  className="hidden lg:inline-flex items-center p-1 rounded-xl bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E] shrink-0"
                >
                  <button
                    type="button"
                    aria-label="List view"
                    aria-pressed={viewMode === "list"}
                    onClick={() => handleViewModeChange("list")}
                    className={`min-h-[34px] px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer ${
                      viewMode === "list"
                        ? "bg-[#4751D7] text-white"
                        : "text-[#5D6980] dark:text-[#A8B3C8]"
                    }`}
                  >
                    <List className="w-3.5 h-3.5" />
                    <span>List</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Grid view"
                    aria-pressed={viewMode === "grid"}
                    onClick={() => handleViewModeChange("grid")}
                    className={`min-h-[34px] px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer ${
                      viewMode === "grid"
                        ? "bg-[#4751D7] text-white"
                        : "text-[#5D6980] dark:text-[#A8B3C8]"
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span>Grid</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Applied Custom Range Pill or Inline Date Editor */}
          {timePeriod === "custom" && !customEditorOpen && startDate && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#5D6980] dark:text-[#A8B3C8]">
              <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E] font-medium text-[#171C30] dark:text-[#F1F3FA]">
                Custom range: {startDate} to {endDate || startDate} (Asia/Kathmandu)
              </span>
              <button
                type="button"
                onClick={() => {
                  setDraftCustomStart(startDate);
                  setDraftCustomEnd(endDate || startDate);
                  setCustomEditorOpen(true);
                }}
                className="font-semibold text-[#4751D7] dark:text-[#A8AEFF] hover:underline cursor-pointer"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={handleClearCustomRange}
                className="font-semibold hover:text-rose-600 cursor-pointer"
              >
                Clear
              </button>
            </div>
          )}

          {customEditorOpen && (
            <form
              onSubmit={handleApplyCustomRange}
              className="p-3.5 rounded-xl bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E] flex flex-wrap items-end gap-3"
            >
              <div>
                <label className="block text-[11px] font-semibold text-[#5D6980] dark:text-[#A8B3C8] mb-1">
                  Start date (Asia/Kathmandu)
                </label>
                <input
                  type="date"
                  value={draftCustomStart}
                  onChange={(e) => setDraftCustomStart(e.target.value)}
                  className="h-9 px-3 rounded-lg border border-[#E1E5EE] dark:border-[#30384E] bg-[#F6F7FB] dark:bg-[#10131D] text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#5D6980] dark:text-[#A8B3C8] mb-1">
                  End date (inclusive)
                </label>
                <input
                  type="date"
                  value={draftCustomEnd}
                  onChange={(e) => setDraftCustomEnd(e.target.value)}
                  className="h-9 px-3 rounded-lg border border-[#E1E5EE] dark:border-[#30384E] bg-[#F6F7FB] dark:bg-[#10131D] text-xs"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="h-9 px-3.5 rounded-lg bg-[#4751D7] text-white text-xs font-semibold cursor-pointer"
                >
                  Apply
                </button>
                <button
                  type="button"
                  onClick={() => setCustomEditorOpen(false)}
                  className="h-9 px-3 rounded-lg border border-[#E1E5EE] dark:border-[#30384E] text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              {customDateError && (
                <p className="w-full text-xs font-medium text-rose-600">{customDateError}</p>
              )}
            </form>
          )}

          <p className="text-[11px] text-[#5D6980] dark:text-[#A8B3C8]">
            Date basis: product created timestamp in Asia/Kathmandu ({PERIOD_LABELS[timePeriod]}).
          </p>
        </div>

        {/* Main Content */}
        {loading ? (
          <div className="bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E] rounded-2xl divide-y divide-[#E1E5EE] dark:divide-[#30384E]">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="p-5 animate-pulse flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-slate-200 dark:bg-slate-800" />
                  <div className="space-y-2">
                    <div className="h-4 w-36 rounded bg-slate-200 dark:bg-slate-800" />
                    <div className="h-3 w-24 rounded bg-slate-100 dark:bg-slate-800/70" />
                  </div>
                </div>
                <div className="h-4 w-32 rounded bg-slate-200 dark:bg-slate-800" />
              </div>
            ))}
          </div>
        ) : fetchError ? (
          <div className="bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E] rounded-2xl p-12 text-center space-y-3">
            <Package className="w-9 h-9 text-rose-500 mx-auto" />
            <h2 className="text-base font-bold">Couldn’t load affiliate insights</h2>
            <p className="text-sm text-[#5D6980] dark:text-[#A8B3C8]">{fetchError}</p>
            <button
              type="button"
              onClick={() => loadStats()}
              className="min-h-[40px] px-4 rounded-xl bg-[#4751D7] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Retry
            </button>
          </div>
        ) : (
          <AnimatePresence mode="wait" initial={false}>
            {activeTab === "affiliates" && (
              <motion.div
                key={`affiliates-${viewMode}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: prefersReducedMotion ? 0 : 0.16 }}
                className="space-y-6"
              >
                {board.activeNetworks.length === 0 && board.emptyNetworks.length === 0 ? (
                  <div className="bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E] rounded-2xl p-12 text-center space-y-3">
                    <Search className="w-9 h-9 text-[#5D6980] mx-auto" />
                    <h2 className="text-base font-bold">No matching networks</h2>
                    <p className="text-sm text-[#5D6980] dark:text-[#A8B3C8]">
                      No networks matched your search or filter.
                    </p>
                    {search && (
                      <button
                        type="button"
                        onClick={() => setSearch("")}
                        className="min-h-[40px] px-4 rounded-xl border border-[#E1E5EE] dark:border-[#30384E] text-xs font-semibold cursor-pointer"
                      >
                        Clear search
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    {/* Active Networks */}
                    {board.activeNetworks.length > 0 &&
                      (viewMode === "list" ? (
                        <div className="bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E] rounded-2xl divide-y divide-[#E1E5EE] dark:divide-[#30384E] overflow-hidden shadow-2xs">
                          {board.activeNetworks.map((aff) => {
                            const share = formatSharePercent(aff.productCount, totalVolume);
                            const expanded = Boolean(expandedNetworks[aff.id]);
                            const showAllContribs = Boolean(expandedContributors[aff.id]);
                            const isRegistered = !aff.id.startsWith("unregistered:");

                            return (
                              <div key={aff.id} className="divide-y divide-[#E1E5EE]/60 dark:divide-[#30384E]/60">
                                <div className="p-4 sm:px-6 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                                  {/* Left: Identity + Owner */}
                                  <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
                                    <span className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-[#4751D7] dark:text-[#A8AEFF] font-bold text-xs flex items-center justify-center shrink-0">
                                      {getNetworkInitials(aff.name)}
                                    </span>
                                    <div className="min-w-0 space-y-1">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-sm sm:text-[15px] font-bold text-[#171C30] dark:text-[#F1F3FA]">
                                          {aff.name}
                                        </span>
                                        {aff.ownerName ? (
                                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#F6F7FB] dark:bg-[#10131D] border border-[#E1E5EE] dark:border-[#30384E] text-[#5D6980] dark:text-[#A8B3C8]">
                                            Owner: {aff.ownerName}
                                          </span>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setEditingAffiliate(aff);
                                              setNetworkModalOpen(true);
                                            }}
                                            className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60 hover:bg-amber-100 cursor-pointer"
                                          >
                                            Assign owner
                                          </button>
                                        )}
                                      </div>

                                      {/* Contributors */}
                                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#5D6980] dark:text-[#A8B3C8]">
                                        {(showAllContribs ? aff.linkers : aff.linkers.slice(0, 2)).map((l) => (
                                          <span
                                            key={l.userId}
                                            className="px-2 py-0.5 rounded-md bg-[#F6F7FB] dark:bg-[#10131D] text-[11px] font-medium"
                                          >
                                            {l.userName} ({l.count})
                                          </span>
                                        ))}
                                        {!showAllContribs && aff.linkers.length > 2 && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setExpandedContributors((p) => ({
                                                ...p,
                                                [aff.id]: true,
                                              }))
                                            }
                                            className="text-[11px] font-semibold text-[#4751D7] dark:text-[#A8AEFF] cursor-pointer"
                                          >
                                            +{aff.linkers.length - 2} more
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  </div>

                                  {/* Middle: Count & Share Bar */}
                                  <div className="flex items-center gap-4 lg:w-64 shrink-0">
                                    <div className="flex-1 space-y-1">
                                      <div className="flex items-center justify-between text-xs tabular-nums">
                                        <span className="font-bold text-[#171C30] dark:text-[#F1F3FA]">
                                          {aff.productCount}{" "}
                                          {aff.productCount === 1 ? "product" : "products"}
                                        </span>
                                        <span className="text-[#5D6980] dark:text-[#A8B3C8] font-semibold">
                                          {share}%
                                        </span>
                                      </div>
                                      <div className="h-1.5 rounded-full bg-slate-100 dark:bg-[#10131D] overflow-hidden">
                                        <div
                                          className="h-full rounded-full bg-[#4751D7] dark:bg-[#A8AEFF] transition-all duration-300"
                                          style={{ width: `${Math.min(100, share)}%` }}
                                        />
                                      </div>
                                    </div>
                                  </div>

                                  {/* Right: Actions */}
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => toggleNetworkExpand(aff.id)}
                                      aria-expanded={expanded}
                                      className="min-h-[38px] px-3 rounded-xl bg-[#F6F7FB] dark:bg-[#10131D] border border-[#E1E5EE] dark:border-[#30384E] text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#4751D7] cursor-pointer"
                                    >
                                      {expanded ? (
                                        <ChevronDown className="w-3.5 h-3.5" />
                                      ) : (
                                        <ChevronRight className="w-3.5 h-3.5" />
                                      )}
                                      <span>View products</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingAffiliate(aff);
                                        setNetworkModalOpen(true);
                                      }}
                                      aria-label={`Edit ${aff.name}`}
                                      className="min-w-[36px] min-h-[36px] rounded-xl text-[#5D6980] hover:text-[#4751D7] flex items-center justify-center cursor-pointer"
                                    >
                                      <Edit2 className="w-4 h-4" />
                                    </button>
                                    {isRegistered && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setPendingDelete({
                                            id: aff.id,
                                            name: aff.name,
                                            kind: "affiliate",
                                          })
                                        }
                                        aria-label={`Delete ${aff.name}`}
                                        className="min-w-[36px] min-h-[36px] rounded-xl text-[#5D6980] hover:text-rose-600 flex items-center justify-center cursor-pointer"
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {/* Inline Expanded Product Table */}
                                {expanded && (
                                  <div className="bg-[#F6F7FB]/70 dark:bg-[#10131D]/60 px-4 py-3 sm:px-6">
                                    <div className="hidden md:block overflow-x-auto">
                                      <table className="w-full text-left text-xs">
                                        <thead>
                                          <tr className="text-[11px] uppercase tracking-wider text-[#5D6980] dark:text-[#A8B3C8] border-b border-[#E1E5EE] dark:border-[#30384E]">
                                            <th className="py-2 pr-3">Product</th>
                                            <th className="py-2 px-3">Site</th>
                                            <th className="py-2 px-3">Added by</th>
                                            <th className="py-2 px-3">Last modified by</th>
                                            <th className="py-2 pl-3 text-right">Inspect</th>
                                          </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#E1E5EE]/70 dark:divide-[#30384E]/70">
                                          {aff.products.map((p) => {
                                            const mod = getLastModifiedDisplay(p);
                                            return (
                                              <tr key={p.id}>
                                                <td className="py-2.5 pr-3 font-semibold text-[#171C30] dark:text-[#F1F3FA]">
                                                  {p.name}
                                                </td>
                                                <td className="py-2.5 px-3 text-[#5D6980] dark:text-[#A8B3C8]">
                                                  {p.siteName}
                                                </td>
                                                <td className="py-2.5 px-3">
                                                  <span className="font-medium text-[#171C30] dark:text-[#F1F3FA]">
                                                    {p.addedByName}
                                                  </span>
                                                  <span className="text-[11px] text-[#5D6980] dark:text-[#A8B3C8] block">
                                                    {formatAuditDate(p.addedAt)}
                                                  </span>
                                                </td>
                                                <td className="py-2.5 px-3">
                                                  {mod.status === "edited" ? (
                                                    <>
                                                      <span className="font-medium text-[#171C30] dark:text-[#F1F3FA]">
                                                        {mod.actor}
                                                      </span>
                                                      <span className="text-[11px] text-[#5D6980] dark:text-[#A8B3C8] block">
                                                        {mod.dateLabel}
                                                      </span>
                                                    </>
                                                  ) : mod.status === "no_edits" ? (
                                                    <span className="text-[#5D6980] dark:text-[#A8B3C8] italic">
                                                      No edits yet
                                                    </span>
                                                  ) : (
                                                    <span className="text-[#5D6980] dark:text-[#A8B3C8] italic">
                                                      Unavailable
                                                    </span>
                                                  )}
                                                </td>
                                                <td className="py-2.5 pl-3 text-right">
                                                  <Link
                                                    href={`/products?search=${encodeURIComponent(p.name)}`}
                                                    className="inline-flex items-center gap-1 font-semibold text-[#4751D7] dark:text-[#A8AEFF] hover:underline"
                                                  >
                                                    Open <ExternalLink className="w-3 h-3" />
                                                  </Link>
                                                </td>
                                              </tr>
                                            );
                                          })}
                                        </tbody>
                                      </table>
                                    </div>

                                    {/* Mobile Stacked Product Cards */}
                                    <div className="md:hidden space-y-2.5">
                                      {aff.products.map((p) => {
                                        const mod = getLastModifiedDisplay(p);
                                        return (
                                          <div
                                            key={p.id}
                                            className="p-3 rounded-xl bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E] space-y-1.5 text-xs"
                                          >
                                            <div className="flex items-center justify-between gap-2">
                                              <span className="font-bold">{p.name}</span>
                                              <span className="text-[11px] text-[#5D6980] dark:text-[#A8B3C8]">
                                                {p.siteName}
                                              </span>
                                            </div>
                                            <div className="text-[#5D6980] dark:text-[#A8B3C8]">
                                              <strong className="text-[#171C30] dark:text-[#F1F3FA]">
                                                Added by:
                                              </strong>{" "}
                                              {p.addedByName} · {formatAuditDate(p.addedAt)}
                                            </div>
                                            <div className="text-[#5D6980] dark:text-[#A8B3C8]">
                                              <strong className="text-[#171C30] dark:text-[#F1F3FA]">
                                                Last modified:
                                              </strong>{" "}
                                              {mod.status === "edited"
                                                ? `${mod.actor} · ${mod.dateLabel}`
                                                : mod.status === "no_edits"
                                                  ? "No edits yet"
                                                  : "Unavailable"}
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        /* Grid Mode */
                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                          {board.activeNetworks.map((aff) => {
                            const share = formatSharePercent(aff.productCount, totalVolume);
                            return (
                              <div
                                key={aff.id}
                                className="bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E] rounded-2xl p-5 flex flex-col justify-between gap-4 shadow-2xs"
                              >
                                <div className="space-y-3">
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="flex items-center gap-3 min-w-0">
                                      <span className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-[#4751D7] dark:text-[#A8AEFF] font-bold text-xs flex items-center justify-center shrink-0">
                                        {getNetworkInitials(aff.name)}
                                      </span>
                                      <div className="min-w-0">
                                        <h3 className="font-bold text-sm truncate">{aff.name}</h3>
                                        <span className="text-xs text-[#5D6980] dark:text-[#A8B3C8]">
                                          {aff.ownerName || "Unassigned owner"}
                                        </span>
                                      </div>
                                    </div>
                                    <span className="text-xs font-bold tabular-nums text-[#4751D7] dark:text-[#A8AEFF]">
                                      {share}%
                                    </span>
                                  </div>

                                  <div className="h-1.5 rounded-full bg-slate-100 dark:bg-[#10131D] overflow-hidden">
                                    <div
                                      className="h-full rounded-full bg-[#4751D7] dark:bg-[#A8AEFF]"
                                      style={{ width: `${Math.min(100, share)}%` }}
                                    />
                                  </div>

                                  <div className="flex flex-wrap gap-1.5 text-xs">
                                    {aff.linkers.map((l) => (
                                      <span
                                        key={l.userId}
                                        className="px-2 py-0.5 rounded bg-[#F6F7FB] dark:bg-[#10131D] text-[11px]"
                                      >
                                        {l.userName} ({l.count})
                                      </span>
                                    ))}
                                  </div>
                                </div>

                                <div className="pt-3 border-t border-[#E1E5EE] dark:border-[#30384E] flex items-center justify-between">
                                  <span className="text-xs font-semibold tabular-nums">
                                    {aff.productCount}{" "}
                                    {aff.productCount === 1 ? "product" : "products"}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDrawerState({
                                        isOpen: true,
                                        title: aff.name,
                                        subtitle: `${aff.productCount} products · ${aff.ownerName || "No owner"}`,
                                        products: aff.products,
                                      })
                                    }
                                    className="px-3 py-1.5 rounded-xl bg-[#4751D7] text-white text-xs font-semibold cursor-pointer"
                                  >
                                    View products
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ))}

                    {/* Networks without products in this scope */}
                    {board.emptyNetworks.length > 0 && (
                      <div className="bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E] rounded-2xl overflow-hidden">
                        <div className="px-5 py-3.5 flex items-center justify-between gap-3 bg-[#F6F7FB]/60 dark:bg-[#10131D]/40">
                          <div>
                            <h3 className="text-xs sm:text-sm font-semibold text-[#171C30] dark:text-[#F1F3FA]">
                              Networks without products ({board.emptyNetworks.length})
                            </h3>
                            <p className="text-[11px] text-[#5D6980] dark:text-[#A8B3C8]">
                              Zero products in the selected period and site.
                            </p>
                          </div>
                          {!isSearching && (
                            <button
                              type="button"
                              onClick={() => setShowZeroNetworks((v) => !v)}
                              className="min-h-[34px] px-3 rounded-xl border border-[#E1E5EE] dark:border-[#30384E] bg-white dark:bg-[#191D2B] text-xs font-semibold cursor-pointer"
                            >
                              {showZeroNetworks ? "Hide" : "Show all"}
                            </button>
                          )}
                        </div>

                        {visibleZeroNetworks.length > 0 && (
                          <div className="divide-y divide-[#E1E5EE] dark:divide-[#30384E]">
                            {visibleZeroNetworks.map((aff) => (
                              <div
                                key={aff.id}
                                className="px-5 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <span className="w-8 h-8 rounded-lg bg-[#F6F7FB] dark:bg-[#10131D] text-[#5D6980] font-bold text-[11px] flex items-center justify-center shrink-0">
                                    {getNetworkInitials(aff.name)}
                                  </span>
                                  <div className="min-w-0">
                                    <span className="font-semibold block truncate">
                                      {aff.name}
                                    </span>
                                    <span className="text-xs text-[#5D6980] dark:text-[#A8B3C8]">
                                      {aff.ownerName || "No owner assigned"}
                                    </span>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingAffiliate(aff);
                                      setNetworkModalOpen(true);
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg border border-[#E1E5EE] dark:border-[#30384E] text-xs font-semibold cursor-pointer"
                                  >
                                    {aff.ownerName ? "Edit" : "Assign owner"}
                                  </button>
                                  {!aff.id.startsWith("unregistered:") && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPendingDelete({
                                          id: aff.id,
                                          name: aff.name,
                                          kind: "affiliate",
                                        })
                                      }
                                      aria-label={`Delete ${aff.name}`}
                                      className="p-1.5 rounded-lg text-[#5D6980] hover:text-rose-600 cursor-pointer"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
              </motion.div>
            )}

            {activeTab === "owners" && (
              <motion.div
                key="owners"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: prefersReducedMotion ? 0 : 0.16 }}
              >
                {board.filteredOwners.length === 0 ? (
                  <div className="bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E] rounded-2xl p-12 text-center space-y-3">
                    <UserCheck className="w-9 h-9 text-[#4751D7] dark:text-[#A8AEFF] mx-auto" />
                    <h2 className="text-base font-bold">No affiliate owners yet</h2>
                    <p className="text-sm text-[#5D6980] dark:text-[#A8B3C8]">
                      Add an owner to group networks and track portfolio volume.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingOwner(null);
                        setOwnerModalOpen(true);
                      }}
                      className="min-h-[40px] px-4 rounded-xl bg-[#4751D7] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      Add owner
                    </button>
                  </div>
                ) : (
                  <div className="bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E] rounded-2xl divide-y divide-[#E1E5EE] dark:divide-[#30384E]">
                    {board.filteredOwners.map((owner) => (
                      <div
                        key={owner.id}
                        className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm">{owner.ownerName}</span>
                            <span className="text-xs text-[#5D6980] dark:text-[#A8B3C8]">
                              {owner.affiliatesCount}{" "}
                              {owner.affiliatesCount === 1 ? "network" : "networks"}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {owner.affiliates.map((a) => (
                              <span
                                key={a.id}
                                className="px-2 py-0.5 rounded bg-[#F6F7FB] dark:bg-[#10131D] text-[11px] font-medium"
                              >
                                {a.name} ({a.productCount})
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs font-bold tabular-nums mr-2">
                            {owner.productCount} products (
                            {formatSharePercent(owner.productCount, totalVolume)}%)
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setDrawerState({
                                isOpen: true,
                                title: owner.ownerName,
                                subtitle: `${owner.productCount} products across ${owner.affiliatesCount} networks`,
                                products: owner.products,
                              })
                            }
                            className="px-3 py-1.5 rounded-xl bg-[#F6F7FB] dark:bg-[#10131D] border border-[#E1E5EE] dark:border-[#30384E] text-xs font-semibold cursor-pointer"
                          >
                            View products
                          </button>
                          {!owner.id.startsWith("legacy:") && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingOwner({ id: owner.id, name: owner.ownerName });
                                  setOwnerModalOpen(true);
                                }}
                                aria-label={`Edit ${owner.ownerName}`}
                                className="p-1.5 rounded-lg text-[#5D6980] hover:text-[#4751D7] cursor-pointer"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingDelete({
                                    id: owner.id,
                                    name: owner.ownerName,
                                    kind: "owner",
                                  })
                                }
                                aria-label={`Delete ${owner.ownerName}`}
                                className="p-1.5 rounded-lg text-[#5D6980] hover:text-rose-600 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </motion.div>
            )}

            {activeTab === "linkers" && (
              <motion.div
                key="linkers"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: prefersReducedMotion ? 0 : 0.16 }}
              >
                {board.filteredLinkers.length === 0 ? (
                  <div className="bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E] rounded-2xl p-12 text-center space-y-2">
                    <Users className="w-9 h-9 text-[#5D6980] mx-auto" />
                    <h2 className="text-base font-bold">No linker contributions</h2>
                    <p className="text-sm text-[#5D6980] dark:text-[#A8B3C8]">
                      No matching linker contributions in this period.
                    </p>
                  </div>
                ) : (
                  <div className="bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E] rounded-2xl divide-y divide-[#E1E5EE] dark:divide-[#30384E]">
                    {board.filteredLinkers.map((linker) => (
                      <div
                        key={linker.userId}
                        className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm">{linker.userName}</span>
                            <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#F6F7FB] dark:bg-[#10131D] border border-[#E1E5EE] dark:border-[#30384E] text-[#5D6980] dark:text-[#A8B3C8]">
                              {linker.userRole}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {linker.affiliates.map((a) => (
                              <span
                                key={a.name}
                                className="px-2 py-0.5 rounded bg-[#F6F7FB] dark:bg-[#10131D] text-[11px] font-medium"
                              >
                                {a.name} ({a.count})
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="text-xs sm:text-right shrink-0 tabular-nums">
                          <div className="font-bold text-[#171C30] dark:text-[#F1F3FA]">
                            {linker.affiliateProductsCount} affiliate products
                          </div>
                          <div className="text-[#5D6980] dark:text-[#A8B3C8]">
                            {linker.totalProducts} total products
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        )}
      </div>

      {/* Product Inspection Drawer */}
      <AffiliateProductDrawer
        isOpen={drawerState.isOpen}
        title={drawerState.title}
        subtitle={drawerState.subtitle}
        products={drawerState.products}
        onClose={() => setDrawerState((p) => ({ ...p, isOpen: false }))}
      />

      {/* Network Add/Edit Modal */}
      <AffiliateNetworkModal
        isOpen={networkModalOpen}
        editingAffiliate={editingAffiliate}
        allOwners={allOwners}
        onClose={() => {
          setNetworkModalOpen(false);
          setEditingAffiliate(null);
        }}
        onOwnerCreated={(created) =>
          setAllOwners((prev) =>
            [...prev, created].sort((a, b) => a.name.localeCompare(b.name))
          )
        }
        onSaved={() => {
          setNetworkModalOpen(false);
          setEditingAffiliate(null);
          void loadStats({ silent: true });
        }}
      />

      {/* Standalone Owner Modal */}
      <AffiliateOwnerModal
        isOpen={ownerModalOpen}
        editingOwner={editingOwner}
        onClose={() => {
          setOwnerModalOpen(false);
          setEditingOwner(null);
        }}
        onSaved={() => {
          setOwnerModalOpen(false);
          setEditingOwner(null);
          void loadStats({ silent: true });
        }}
      />

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={pendingDelete !== null}
        title={
          pendingDelete?.kind === "owner"
            ? "Delete Affiliate Owner"
            : "Delete Affiliate Network"
        }
        message={
          pendingDelete
            ? `Are you sure you want to delete "${pendingDelete.name}"?`
            : ""
        }
        confirmLabel="Delete"
        cancelLabel="Cancel"
        variant="danger"
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
