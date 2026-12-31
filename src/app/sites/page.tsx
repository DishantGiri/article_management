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
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ArrowUpRight,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Info,
  LayoutGrid,
  Link2,
  List,
  Moon,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sun,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { useTheme } from "@/context/ThemeContext";
import { slugifySite } from "@/lib/siteUtils";
import {
  BridgeTabKey,
  SiteCategory,
  SiteData,
  SiteSortKey,
  SitesViewMode,
  computeSitesAggregations,
  extractHostname,
  getMemberInitials,
  getValidSiteCategories,
  parseBridgeUrls,
} from "@/lib/sitesBoard";
import SiteLogo from "@/components/SiteLogo";
import CustomSelect from "@/components/CustomSelect";
import ConfirmDialog from "@/components/ConfirmDialog";
import SiteFormDrawer from "@/components/sites/SiteFormDrawer";
import SiteDetailDrawer from "@/components/sites/SiteDetailDrawer";

const BRIDGE_TABS: { key: BridgeTabKey; label: string }[] = [
  { key: "all", label: "All sites" },
  { key: "with_bridge", label: "With bridge" },
  { key: "no_bridge", label: "No bridge" },
];

export default function SitesPage() {
  const { data: session } = useSession();
  const { resolvedTheme, toggleTheme } = useTheme();
  const prefersReducedMotion = useReducedMotion();

  const userId = session?.user?.id ? String(session.user.id) : "anon";
  const isAdmin =
    session?.user?.role === "SUPER_ADMIN" ||
    session?.user?.role === "ADMIN" ||
    session?.user?.role === "LINKER";

  const [sites, setSites] = useState<SiteData[]>([]);
  const [allCategories, setAllCategories] = useState<SiteCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [hasEnteredOnce, setHasEnteredOnce] = useState(false);

  // Filters & View State
  const [searchQuery, setSearchQuery] = useState("");
  const [productTypeId, setProductTypeId] = useState("ALL");
  const [bridgeTab, setBridgeTab] = useState<BridgeTabKey>("all");
  const [sortBy, setSortBy] = useState<SiteSortKey>("name_asc");
  const [viewMode, setViewMode] = useState<SitesViewMode>(() => {
    if (typeof window === "undefined") return "grid";
    const saved = localStorage.getItem(`pref_sites_view:${userId}`);
    return saved === "table" ? "table" : "grid";
  });

  // Sync persisted view mode when userId resolves
  const [prefUserId, setPrefUserId] = useState(userId);
  if (prefUserId !== userId) {
    setPrefUserId(userId);
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem(`pref_sites_view:${userId}`);
      if (saved === "table" || saved === "grid") {
        setViewMode(saved);
      }
    }
  }

  const handleViewModeChange = (next: SitesViewMode) => {
    setViewMode(next);
    try {
      localStorage.setItem(`pref_sites_view:${userId}`, next);
    } catch {
      // ignore storage errors
    }
  };

  // Drawers & Menus
  const [formDrawerOpen, setFormDrawerOpen] = useState(false);
  const [editingSite, setEditingSite] = useState<SiteData | null>(null);
  const [formFocusField, setFormFocusField] = useState<"name" | "bridge">("name");
  const [detailSite, setDetailSite] = useState<SiteData | null>(null);
  const [detailSection, setDetailSection] = useState<"overview" | "team">("overview");
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SiteData | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const tabListRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Map<BridgeTabKey, HTMLButtonElement>>(new Map());
  const [underlineStyle, setUnderlineStyle] = useState<{ left: number; width: number }>({
    left: 0,
    width: 0,
  });

  const loadSites = useCallback(async (opts?: { silent?: boolean }) => {
    try {
      if (!opts?.silent) {
        setLoading(true);
        setFetchError(null);
      }
      const res = await fetch("/api/sites", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok || !Array.isArray(data)) {
        throw new Error(data?.error || "Failed to load sites");
      }
      setSites(data);
      setFetchError(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load sites";
      if (!opts?.silent) setFetchError(msg);
    } finally {
      if (!opts?.silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/sites", { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok || !Array.isArray(data)) {
          throw new Error(data?.error || "Failed to load sites");
        }
        return data as SiteData[];
      })
      .then((data) => {
        if (!cancelled) {
          setSites(data);
          setFetchError(null);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setFetchError(err instanceof Error ? err.message : "Failed to load sites");
          setLoading(false);
        }
      });

    fetch("/api/categories")
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled && Array.isArray(data)) {
          setAllCategories(
            data.filter(
              (c: SiteCategory) =>
                c && c.name && !/^(n\/?a|none|null|na)$/i.test(c.name.trim())
            )
          );
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!loading && !hasEnteredOnce) {
      const t = setTimeout(() => setHasEnteredOnce(true), 400);
      return () => clearTimeout(t);
    }
  }, [loading, hasEnteredOnce]);

  // Slash focuses search outside inputs & dialogs; Escape closes overflow menu
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditing =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (
        e.key === "/" &&
        !isEditing &&
        !formDrawerOpen &&
        !detailSite &&
        !deleteTarget &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if (e.key === "Escape" && openMenuId) {
        setOpenMenuId(null);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [formDrawerOpen, detailSite, deleteTarget, openMenuId]);

  // Close overflow menu on outside click
  useEffect(() => {
    if (!openMenuId) return;
    const onClick = () => setOpenMenuId(null);
    window.addEventListener("click", onClick);
    return () => window.removeEventListener("click", onClick);
  }, [openMenuId]);

  const { totalAuthorizedCount, tabCounts, filteredSites } = useMemo(
    () =>
      computeSitesAggregations(sites, {
        search: searchQuery,
        productTypeId,
        bridgeTab,
        sort: sortBy,
      }),
    [sites, searchQuery, productTypeId, bridgeTab, sortBy]
  );

  const updateUnderline = useCallback(() => {
    const el = tabRefs.current.get(bridgeTab);
    if (!el) return;
    setUnderlineStyle({ left: el.offsetLeft, width: el.offsetWidth });
  }, [bridgeTab]);

  useLayoutEffect(() => {
    updateUnderline();
  }, [bridgeTab, tabCounts, updateUnderline]);

  useEffect(() => {
    window.addEventListener("resize", updateUnderline);
    return () => window.removeEventListener("resize", updateUnderline);
  }, [updateUnderline]);

  const availableProductTypes = useMemo(() => {
    if (allCategories.length > 0) return allCategories;
    const map = new Map<string, SiteCategory>();
    for (const s of sites) {
      for (const c of getValidSiteCategories(s.categories)) {
        map.set(c.id, c);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [allCategories, sites]);

  const openAddDrawer = () => {
    setEditingSite(null);
    setFormFocusField("name");
    setFormDrawerOpen(true);
  };

  const openEditDrawer = (site: SiteData, focusField: "name" | "bridge" = "name") => {
    setOpenMenuId(null);
    setDetailSite(null);
    setEditingSite(site);
    setFormFocusField(focusField);
    setFormDrawerOpen(true);
  };

  const openDetailsDrawer = (site: SiteData, section: "overview" | "team" = "overview") => {
    setOpenMenuId(null);
    setDetailSection(section);
    setDetailSite(site);
  };

  const handleCopyUrl = async (id: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      toast.success("Domain copied");
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      toast.error("Failed to copy");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    try {
      const res = await fetch(`/api/sites/${target.id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to delete site");
      toast.success(`Deleted ${target.name}`);
      setSites((prev) => prev.filter((s) => s.id !== target.id));
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to delete site");
    }
  };

  const handleClearFilters = () => {
    setSearchQuery("");
    setProductTypeId("ALL");
    setBridgeTab("all");
  };

  const hasActiveFilters =
    Boolean(searchQuery.trim()) || productTypeId !== "ALL" || bridgeTab !== "all";

  return (
    <div className="min-h-screen bg-[#F6F7FB] dark:bg-[#10131D] text-[#171C30] dark:text-[#F1F3FA]">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Header */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[#171C30] dark:text-[#F1F3FA]">
                Sites
              </h1>
              {!loading && !fetchError && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E] text-[#5D6980] dark:text-[#A8B3C8] tabular-nums">
                  {totalAuthorizedCount}
                </span>
              )}
            </div>
            <p className="text-sm text-[#5D6980] dark:text-[#A8B3C8]">
              Manage domains, bridge links and team access.
            </p>
          </div>

          <div className="flex items-center gap-2.5 self-start sm:self-auto">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${resolvedTheme === "dark" ? "light" : "dark"} mode`}
              className="min-w-[42px] min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E] text-[#171C30] dark:text-[#F1F3FA] inline-flex items-center justify-center hover:border-[#4751D7] transition cursor-pointer"
            >
              {resolvedTheme === "dark" ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-[#4751D7]" />
              )}
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={openAddDrawer}
                className="min-h-[42px] px-4 rounded-xl bg-[#4751D7] hover:bg-[#3A43BE] text-white text-sm font-semibold inline-flex items-center gap-2 shadow-xs transition active:scale-[0.98] cursor-pointer"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>Add site</span>
              </button>
            )}
          </div>
        </header>

        {/* Bridge Tabs with Sliding Underline */}
        <div className="border-b border-[#E1E5EE] dark:border-[#30384E]">
          <div
            ref={tabListRef}
            role="tablist"
            aria-label="Bridge domain filter"
            className="relative flex items-center gap-1 overflow-x-auto no-scrollbar"
          >
            {BRIDGE_TABS.map((tab) => {
              const active = bridgeTab === tab.key;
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
                  onClick={() => setBridgeTab(tab.key)}
                  className={`relative shrink-0 min-h-[44px] px-3.5 py-2.5 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4751D7] ${
                    active
                      ? "text-[#4751D7] dark:text-[#A8AEFF]"
                      : "text-[#5D6980] hover:text-[#171C30] dark:text-[#A8B3C8] dark:hover:text-[#F1F3FA]"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[11px] font-semibold tabular-nums ${
                      active
                        ? "bg-indigo-50 text-[#4751D7] dark:bg-indigo-950/70 dark:text-[#A8AEFF]"
                        : "bg-slate-200/70 text-[#5D6980] dark:bg-[#191D2B] dark:text-[#A8B3C8]"
                    }`}
                  >
                    {tabCounts[tab.key]}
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
                  : { duration: 0.24, ease: [0.22, 1, 0.36, 1] }
              }
            />
          </div>
        </div>

        {/* Search, Filters, Sort & View Switch */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 min-w-0 lg:max-w-md">
            <Search
              aria-hidden="true"
              className="w-4 h-4 text-[#5D6980] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape" && searchQuery) {
                  e.preventDefault();
                  e.stopPropagation();
                  setSearchQuery("");
                }
              }}
              aria-label="Search sites, domains, product types, or team members"
              placeholder="Search site, domain, bridge, or member…"
              className="w-full h-11 min-h-[44px] pl-10 pr-16 text-sm rounded-xl bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E] text-[#171C30] dark:text-[#F1F3FA] placeholder:text-[#5D6980] focus:outline-none focus:border-[#4751D7] focus:ring-2 focus:ring-[#4751D7]/20"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  searchInputRef.current?.focus();
                }}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 min-w-[32px] min-h-[32px] rounded-lg flex items-center justify-center text-[#5D6980] hover:text-[#171C30] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            ) : (
              <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold text-[#5D6980] bg-[#F6F7FB] dark:bg-[#10131D] border border-[#E1E5EE] dark:border-[#30384E] rounded absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                /
              </kbd>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <CustomSelect
              value={productTypeId}
              onChange={(v) => setProductTypeId(v)}
              options={[
                { value: "ALL", label: "All product types" },
                ...availableProductTypes.map((c) => ({ value: c.id, label: c.name })),
              ]}
              className="w-44 shrink-0"
              portal={true}
            />

            <CustomSelect
              value={sortBy}
              onChange={(v) => setSortBy(v as SiteSortKey)}
              options={[
                { value: "name_asc", label: "Name A–Z" },
                { value: "name_desc", label: "Name Z–A" },
                { value: "most_articles", label: "Most articles" },
                { value: "most_links", label: "Most links" },
              ]}
              className="w-40 shrink-0"
              portal={true}
            />

            {/* Grid / Table Toggle */}
            <div
              role="group"
              aria-label="Sites layout view"
              className="inline-flex items-center p-1 rounded-xl bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E]"
            >
              <button
                type="button"
                aria-label="Grid view"
                aria-pressed={viewMode === "grid"}
                onClick={() => handleViewModeChange("grid")}
                className={`min-w-[38px] min-h-[36px] px-2.5 rounded-lg inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition cursor-pointer ${
                  viewMode === "grid"
                    ? "bg-[#4751D7] text-white"
                    : "text-[#5D6980] hover:text-[#171C30] dark:text-[#A8B3C8] dark:hover:text-white"
                }`}
              >
                <LayoutGrid className="w-4 h-4" />
                <span className="hidden sm:inline">Grid</span>
              </button>
              <button
                type="button"
                aria-label="Table view"
                aria-pressed={viewMode === "table"}
                onClick={() => handleViewModeChange("table")}
                className={`min-w-[38px] min-h-[36px] px-2.5 rounded-lg inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition cursor-pointer ${
                  viewMode === "table"
                    ? "bg-[#4751D7] text-white"
                    : "text-[#5D6980] hover:text-[#171C30] dark:text-[#A8B3C8] dark:hover:text-white"
                }`}
              >
                <List className="w-4 h-4" />
                <span className="hidden sm:inline">Table</span>
              </button>
            </div>
          </div>
        </div>

        {/* Content States */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E] rounded-2xl p-5 space-y-4 animate-pulse"
              >
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-slate-200 dark:bg-slate-800" />
                  <div className="space-y-2 flex-1">
                    <div className="h-4 w-2/3 rounded bg-slate-200 dark:bg-slate-800" />
                    <div className="h-3 w-1/2 rounded bg-slate-100 dark:bg-slate-800/70" />
                  </div>
                </div>
                <div className="h-9 rounded-xl bg-slate-100 dark:bg-slate-800/60" />
                <div className="h-9 rounded-xl bg-slate-100 dark:bg-slate-800/60" />
              </div>
            ))}
          </div>
        ) : fetchError ? (
          <div className="bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E] rounded-2xl p-12 text-center space-y-3">
            <Globe className="w-10 h-10 text-rose-500 mx-auto" />
            <h2 className="text-base font-bold">Couldn’t load sites</h2>
            <p className="text-sm text-[#5D6980] dark:text-[#A8B3C8]">{fetchError}</p>
            <button
              type="button"
              onClick={() => loadSites()}
              className="min-h-[42px] px-4 rounded-xl bg-[#4751D7] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Retry
            </button>
          </div>
        ) : sites.length === 0 ? (
          <div className="bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E] rounded-2xl p-12 text-center space-y-3">
            <Globe className="w-10 h-10 text-[#4751D7] dark:text-[#A8AEFF] mx-auto" />
            <h2 className="text-base font-bold">
              {isAdmin ? "No sites configured yet" : "No sites assigned"}
            </h2>
            <p className="text-sm text-[#5D6980] dark:text-[#A8B3C8]">
              {isAdmin
                ? "Create your first website configuration to start managing articles and links."
                : "You do not have site assignments yet. Contact an administrator."}
            </p>
            {isAdmin && (
              <button
                type="button"
                onClick={openAddDrawer}
                className="min-h-[42px] px-4 rounded-xl bg-[#4751D7] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add site
              </button>
            )}
          </div>
        ) : filteredSites.length === 0 ? (
          <div className="bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E] rounded-2xl p-12 text-center space-y-3">
            <Search className="w-10 h-10 text-[#5D6980] mx-auto" />
            <h2 className="text-base font-bold">No matching sites</h2>
            <p className="text-sm text-[#5D6980] dark:text-[#A8B3C8]">
              Try adjusting your search query, product type, or bridge tab.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="min-h-[42px] px-4 rounded-xl border border-[#E1E5EE] dark:border-[#30384E] bg-[#F6F7FB] dark:bg-[#10131D] text-sm font-semibold cursor-pointer"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <AnimatePresence mode="wait" initial={false}>
            {viewMode === "grid" ? (
              <motion.div
                key="sites-grid"
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: prefersReducedMotion ? 0 : 0.16 }}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
              >
                {filteredSites.map((site, idx) => {
                  const bridges = parseBridgeUrls(site.bridgeUrl);
                  const categories = getValidSiteCategories(site.categories);
                  const members = site.teamMembers || [];
                  const primaryHost = extractHostname(site.url);
                  const siteHref = `/sites/${site.slug || slugifySite(site.name)}`;
                  const stagger =
                    !hasEnteredOnce && !prefersReducedMotion && idx < 8 ? idx * 0.025 : 0;

                  return (
                    <motion.article
                      key={site.id}
                      initial={
                        !hasEnteredOnce && !prefersReducedMotion
                          ? { opacity: 0, y: 7 }
                          : false
                      }
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: prefersReducedMotion ? 0 : 0.24,
                        delay: stagger,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      className="group bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E] hover:border-[#4751D7]/55 dark:hover:border-[#A8AEFF]/50 hover:-translate-y-0.5 rounded-2xl p-5 shadow-2xs hover:shadow-md transition-all duration-180 flex flex-col justify-between gap-4 relative"
                    >
                      <div className="space-y-3.5">
                        {/* 1. Identity */}
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex items-start gap-3 min-w-0 flex-1">
                            <SiteLogo
                              url={site.url}
                              name={site.name}
                              className="w-11 h-11 shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <Link
                                href={siteHref}
                                className="text-[15px] font-bold text-[#171C30] dark:text-[#F1F3FA] hover:text-[#4751D7] dark:hover:text-[#A8AEFF] leading-snug break-words block"
                              >
                                {site.name}
                              </Link>

                              {site.url ? (
                                <div className="flex items-center gap-1 mt-0.5 min-w-0">
                                  <a
                                    href={site.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title={site.url}
                                    className="text-xs font-medium text-[#4751D7] dark:text-[#A8AEFF] hover:underline inline-flex items-center gap-1 truncate max-w-[165px]"
                                  >
                                    <span className="truncate">{primaryHost}</span>
                                    <ExternalLink className="w-3 h-3 shrink-0" />
                                  </a>
                                  <button
                                    type="button"
                                    onClick={() => handleCopyUrl(site.id, site.url!)}
                                    aria-label={`Copy ${site.url}`}
                                    className="p-1 rounded text-[#5D6980] hover:text-[#171C30] dark:hover:text-white cursor-pointer shrink-0"
                                  >
                                    {copiedId === site.id ? (
                                      <Check className="w-3 h-3 text-emerald-600" />
                                    ) : (
                                      <Copy className="w-3 h-3" />
                                    )}
                                  </button>
                                </div>
                              ) : isAdmin ? (
                                <button
                                  type="button"
                                  onClick={() => openEditDrawer(site, "name")}
                                  className="text-xs font-medium text-[#4751D7] dark:text-[#A8AEFF] hover:underline mt-0.5 cursor-pointer"
                                >
                                  + Add primary domain
                                </button>
                              ) : (
                                <span className="text-xs text-[#5D6980] dark:text-[#A8B3C8] mt-0.5 block">
                                  No primary domain
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Overflow Menu */}
                          <div className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              aria-label={`More actions for ${site.name}`}
                              aria-expanded={openMenuId === site.id}
                              onClick={() =>
                                setOpenMenuId((prev) => (prev === site.id ? null : site.id))
                              }
                              className="min-w-[34px] min-h-[34px] rounded-xl text-[#5D6980] hover:text-[#171C30] dark:text-[#A8B3C8] dark:hover:text-white hover:bg-[#F6F7FB] dark:hover:bg-[#10131D] flex items-center justify-center cursor-pointer"
                            >
                              <MoreHorizontal className="w-4 h-4" />
                            </button>

                            <AnimatePresence>
                              {openMenuId === site.id && (
                                <motion.div
                                  initial={
                                    prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -5 }
                                  }
                                  animate={{ opacity: 1, y: 0 }}
                                  exit={{ opacity: 0 }}
                                  transition={{ duration: 0.15 }}
                                  className="absolute right-0 mt-1 w-44 rounded-xl bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E] shadow-xl py-1.5 z-30"
                                >
                                  <button
                                    type="button"
                                    onClick={() => openDetailsDrawer(site, "overview")}
                                    className="w-full px-3.5 py-2 text-left text-xs font-semibold text-[#171C30] dark:text-[#F1F3FA] hover:bg-[#F6F7FB] dark:hover:bg-[#10131D] flex items-center gap-2 cursor-pointer"
                                  >
                                    <Info className="w-3.5 h-3.5 text-[#5D6980]" />
                                    Site details
                                  </button>
                                  {isAdmin && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => openEditDrawer(site, "name")}
                                        className="w-full px-3.5 py-2 text-left text-xs font-semibold text-[#171C30] dark:text-[#F1F3FA] hover:bg-[#F6F7FB] dark:hover:bg-[#10131D] flex items-center gap-2 cursor-pointer"
                                      >
                                        <Pencil className="w-3.5 h-3.5 text-[#5D6980]" />
                                        Edit site
                                      </button>
                                      <div className="my-1 border-t border-[#E1E5EE] dark:border-[#30384E]" />
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setOpenMenuId(null);
                                          setDeleteTarget(site);
                                        }}
                                        className="w-full px-3.5 py-2 text-left text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2 cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                        Delete site
                                      </button>
                                    </>
                                  )}
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        </div>

                        {/* 2. Bridge Row */}
                        <div className="px-3 py-2 rounded-xl bg-[#F6F7FB] dark:bg-[#10131D] border border-[#E1E5EE]/80 dark:border-[#30384E]/80 flex items-center justify-between gap-2 text-xs">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-[#5D6980] dark:text-[#A8B3C8] shrink-0">
                            <Link2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            Bridge
                          </span>
                          {bridges.length > 0 ? (
                            <div className="flex items-center gap-1.5 min-w-0">
                              <a
                                href={bridges[0]}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={bridges[0]}
                                className="font-semibold text-emerald-700 dark:text-emerald-300 hover:underline truncate max-w-[140px]"
                              >
                                {extractHostname(bridges[0])}
                              </a>
                              {bridges.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => openDetailsDrawer(site, "overview")}
                                  className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold cursor-pointer shrink-0"
                                >
                                  +{bridges.length - 1}
                                </button>
                              )}
                            </div>
                          ) : isAdmin ? (
                            <button
                              type="button"
                              onClick={() => openEditDrawer(site, "bridge")}
                              className="font-semibold text-[#4751D7] dark:text-[#A8AEFF] hover:underline cursor-pointer"
                            >
                              Add bridge
                            </button>
                          ) : (
                            <span className="text-[#5D6980] dark:text-[#A8B3C8]">No bridge</span>
                          )}
                        </div>

                        {/* 3. Product Types & Team */}
                        <div className="space-y-2.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {categories.length === 0 ? (
                              <span className="text-xs text-[#5D6980] dark:text-[#A8B3C8]">
                                No product types
                              </span>
                            ) : (
                              <>
                                {categories.slice(0, 3).map((cat) => (
                                  <span
                                    key={cat.id}
                                    className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#F6F7FB] dark:bg-[#10131D] border border-[#E1E5EE] dark:border-[#30384E] text-[#171C30] dark:text-[#F1F3FA]"
                                  >
                                    {cat.name}
                                  </span>
                                ))}
                                {categories.length > 3 && (
                                  <button
                                    type="button"
                                    onClick={() => openDetailsDrawer(site, "overview")}
                                    className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-indigo-50 text-[#4751D7] dark:bg-indigo-950/50 dark:text-[#A8AEFF] cursor-pointer"
                                  >
                                    +{categories.length - 3}
                                  </button>
                                )}
                              </>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => openDetailsDrawer(site, "team")}
                              className="inline-flex items-center gap-2 text-xs text-[#5D6980] dark:text-[#A8B3C8] hover:text-[#171C30] dark:hover:text-white cursor-pointer"
                            >
                              {members.length > 0 ? (
                                <>
                                  <span className="flex -space-x-1.5">
                                    {members.slice(0, 3).map((m) =>
                                      m.image ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img
                                          key={m.id}
                                          src={m.image}
                                          alt={m.name}
                                          className="w-6 h-6 rounded-full object-cover ring-2 ring-white dark:ring-[#191D2B]"
                                        />
                                      ) : (
                                        <span
                                          key={m.id}
                                          className="w-6 h-6 rounded-full bg-indigo-100 dark:bg-indigo-950/70 text-[#4751D7] dark:text-[#A8AEFF] text-[10px] font-bold flex items-center justify-center ring-2 ring-white dark:ring-[#191D2B]"
                                        >
                                          {getMemberInitials(m.name)}
                                        </span>
                                      )
                                    )}
                                  </span>
                                  <span className="font-medium">
                                    {members.length > 3
                                      ? `+${members.length - 3} more`
                                      : `${members.length} ${members.length === 1 ? "member" : "members"}`}
                                  </span>
                                </>
                              ) : (
                                <span className="inline-flex items-center gap-1">
                                  <Users className="w-3.5 h-3.5" />
                                  <span>No assigned members</span>
                                </span>
                              )}
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* 4. Footer */}
                      <div className="pt-3 border-t border-[#E1E5EE] dark:border-[#30384E] flex items-center justify-between gap-2">
                        <div className="flex items-center gap-3 text-xs text-[#5D6980] dark:text-[#A8B3C8] tabular-nums">
                          <span>
                            <strong className="text-[#171C30] dark:text-[#F1F3FA]">
                              {site.productsCount ?? 0}
                            </strong>{" "}
                            {(site.productsCount ?? 0) === 1 ? "article" : "articles"}
                          </span>
                          <Link
                            href={`/links?search=${encodeURIComponent(site.name)}`}
                            className="hover:text-[#4751D7] dark:hover:text-[#A8AEFF] hover:underline"
                          >
                            <strong className="text-[#171C30] dark:text-[#F1F3FA]">
                              {site.linksCount ?? 0}
                            </strong>{" "}
                            {(site.linksCount ?? 0) === 1 ? "link" : "links"}
                          </Link>
                        </div>

                        <Link
                          href={siteHref}
                          className="min-h-[36px] px-3 rounded-xl bg-[#F6F7FB] dark:bg-[#10131D] hover:bg-[#4751D7] text-[#171C30] dark:text-[#F1F3FA] hover:text-white border border-[#E1E5EE] dark:border-[#30384E] hover:border-[#4751D7] text-xs font-semibold inline-flex items-center gap-1 transition"
                        >
                          <span>View articles</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </motion.article>
                  );
                })}
              </motion.div>
            ) : (
              <motion.div
                key="sites-table"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: prefersReducedMotion ? 0 : 0.16 }}
              >
                {/* Desktop Semantic Table */}
                <div className="hidden md:block bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E] rounded-2xl overflow-visible shadow-2xs">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#E1E5EE] dark:border-[#30384E] bg-[#F6F7FB]/70 dark:bg-[#10131D]/60 text-[11px] font-semibold uppercase tracking-wider text-[#5D6980] dark:text-[#A8B3C8]">
                        <th className="px-4 py-3">Site</th>
                        <th className="px-4 py-3">Bridge domain</th>
                        <th className="px-4 py-3">Product types</th>
                        <th className="px-4 py-3">Team</th>
                        <th className="px-4 py-3 text-right">Articles</th>
                        <th className="px-4 py-3 text-right">Links</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E1E5EE] dark:divide-[#30384E] text-sm">
                      {filteredSites.map((site) => {
                        const bridges = parseBridgeUrls(site.bridgeUrl);
                        const categories = getValidSiteCategories(site.categories);
                        const members = site.teamMembers || [];
                        const siteHref = `/sites/${site.slug || slugifySite(site.name)}`;
                        return (
                          <tr
                            key={site.id}
                            className="hover:bg-[#F6F7FB]/60 dark:hover:bg-[#10131D]/40 transition-colors"
                          >
                            <td className="px-4 py-3.5">
                              <div className="flex items-center gap-3 min-w-0">
                                <SiteLogo
                                  url={site.url}
                                  name={site.name}
                                  className="w-9 h-9 shrink-0"
                                />
                                <div className="min-w-0">
                                  <Link
                                    href={siteHref}
                                    className="font-semibold text-[#171C30] dark:text-[#F1F3FA] hover:text-[#4751D7] dark:hover:text-[#A8AEFF] block truncate max-w-[210px]"
                                  >
                                    {site.name}
                                  </Link>
                                  {site.url ? (
                                    <a
                                      href={site.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-xs text-[#4751D7] dark:text-[#A8AEFF] hover:underline inline-flex items-center gap-1"
                                    >
                                      <span>{extractHostname(site.url)}</span>
                                      <ExternalLink className="w-2.5 h-2.5" />
                                    </a>
                                  ) : (
                                    <span className="text-xs text-[#5D6980] dark:text-[#A8B3C8]">
                                      No primary domain
                                    </span>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3.5 text-xs">
                              {bridges.length > 0 ? (
                                <a
                                  href={bridges[0]}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-emerald-700 dark:text-emerald-300 font-medium hover:underline inline-flex items-center gap-1"
                                >
                                  <span>{extractHostname(bridges[0])}</span>
                                  {bridges.length > 1 && <span>+{bridges.length - 1}</span>}
                                </a>
                              ) : isAdmin ? (
                                <button
                                  type="button"
                                  onClick={() => openEditDrawer(site, "bridge")}
                                  className="font-semibold text-[#4751D7] dark:text-[#A8AEFF] hover:underline cursor-pointer"
                                >
                                  Add bridge
                                </button>
                              ) : (
                                <span className="text-[#5D6980] dark:text-[#A8B3C8]">
                                  No bridge
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="flex flex-wrap gap-1">
                                {categories.slice(0, 2).map((c) => (
                                  <span
                                    key={c.id}
                                    className="px-2 py-0.5 rounded text-[11px] font-medium bg-[#F6F7FB] dark:bg-[#10131D] border border-[#E1E5EE] dark:border-[#30384E]"
                                  >
                                    {c.name}
                                  </span>
                                ))}
                                {categories.length > 2 && (
                                  <button
                                    type="button"
                                    onClick={() => openDetailsDrawer(site, "overview")}
                                    className="px-1.5 py-0.5 rounded text-[11px] font-semibold text-[#4751D7] dark:text-[#A8AEFF] cursor-pointer"
                                  >
                                    +{categories.length - 2}
                                  </button>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3.5 text-xs">
                              <button
                                type="button"
                                onClick={() => openDetailsDrawer(site, "team")}
                                className="inline-flex items-center gap-1.5 text-[#5D6980] dark:text-[#A8B3C8] hover:text-[#171C30] dark:hover:text-white cursor-pointer"
                              >
                                <Users className="w-3.5 h-3.5" />
                                <span>{members.length}</span>
                              </button>
                            </td>
                            <td className="px-4 py-3.5 text-right font-semibold tabular-nums">
                              {site.productsCount ?? 0}
                            </td>
                            <td className="px-4 py-3.5 text-right font-semibold tabular-nums">
                              <Link
                                href={`/links?search=${encodeURIComponent(site.name)}`}
                                className="hover:text-[#4751D7] dark:hover:text-[#A8AEFF]"
                              >
                                {site.linksCount ?? 0}
                              </Link>
                            </td>
                            <td className="px-4 py-3.5 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <Link
                                  href={siteHref}
                                  className="px-2.5 py-1.5 rounded-lg bg-[#F6F7FB] dark:bg-[#10131D] border border-[#E1E5EE] dark:border-[#30384E] text-xs font-semibold hover:border-[#4751D7]"
                                >
                                  Articles
                                </Link>
                                <button
                                  type="button"
                                  onClick={() => openDetailsDrawer(site, "overview")}
                                  aria-label={`Details for ${site.name}`}
                                  className="p-1.5 rounded-lg text-[#5D6980] hover:text-[#171C30] dark:hover:text-white cursor-pointer"
                                >
                                  <Info className="w-4 h-4" />
                                </button>
                                {isAdmin && (
                                  <button
                                    type="button"
                                    onClick={() => openEditDrawer(site, "name")}
                                    aria-label={`Edit ${site.name}`}
                                    className="p-1.5 rounded-lg text-[#5D6980] hover:text-[#4751D7] cursor-pointer"
                                  >
                                    <Pencil className="w-4 h-4" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Compact Labeled List */}
                <div className="md:hidden space-y-3">
                  {filteredSites.map((site) => {
                    const bridges = parseBridgeUrls(site.bridgeUrl);
                    const siteHref = `/sites/${site.slug || slugifySite(site.name)}`;
                    return (
                      <div
                        key={site.id}
                        className="bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E] rounded-2xl p-4 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <SiteLogo url={site.url} name={site.name} className="w-9 h-9" />
                            <Link
                              href={siteHref}
                              className="font-bold text-sm truncate"
                            >
                              {site.name}
                            </Link>
                          </div>
                          <button
                            type="button"
                            onClick={() => openDetailsDrawer(site, "overview")}
                            className="text-xs font-semibold text-[#4751D7] dark:text-[#A8AEFF] cursor-pointer"
                          >
                            Details
                          </button>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-xs text-[#5D6980] dark:text-[#A8B3C8]">
                          <div>
                            <span className="block text-[10px] uppercase">Bridge</span>
                            <span className="font-medium text-[#171C30] dark:text-[#F1F3FA]">
                              {bridges.length > 0 ? extractHostname(bridges[0]) : "No bridge"}
                            </span>
                          </div>
                          <div>
                            <span className="block text-[10px] uppercase">Counts</span>
                            <span className="font-medium text-[#171C30] dark:text-[#F1F3FA]">
                              {site.productsCount ?? 0} articles · {site.linksCount ?? 0} links
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        )}
      </div>

      {/* Add / Edit Site Drawer */}
      <SiteFormDrawer
        isOpen={formDrawerOpen}
        editingSite={editingSite}
        focusField={formFocusField}
        allCategories={availableProductTypes}
        onClose={() => {
          setFormDrawerOpen(false);
          setEditingSite(null);
        }}
        onSaved={(saved, isEdit) => {
          setFormDrawerOpen(false);
          setEditingSite(null);
          loadSites({ silent: true });

          // If edited site no longer matches active filters, notify user with Clear filters option
          if (isEdit && hasActiveFilters) {
            const check = computeSitesAggregations([saved], {
              search: searchQuery,
              productTypeId,
              bridgeTab,
              sort: sortBy,
            });
            if (check.filteredSites.length === 0) {
              toast(
                `${saved.name} was updated and no longer matches your current filter.`,
                { duration: 4000 }
              );
            }
          }
        }}
      />

      {/* Site Details & Team Drawer */}
      <SiteDetailDrawer
        site={detailSite}
        isAdmin={isAdmin}
        initialSection={detailSection}
        onClose={() => setDetailSite(null)}
        onEdit={(s, field) => openEditDrawer(s, field)}
      />

      {/* Delete Site Confirmation */}
      <ConfirmDialog
        isOpen={deleteTarget !== null}
        title="Delete Site"
        message={
          deleteTarget
            ? `Are you sure you want to delete "${deleteTarget.name}"? All associated products and data will be lost.`
            : ""
        }
        confirmLabel="Delete Site"
        cancelLabel="Cancel"
        variant="danger"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
