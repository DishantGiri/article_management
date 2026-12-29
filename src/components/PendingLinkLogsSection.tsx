"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Globe,
  Layers,
  LayoutGrid,
  List,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  X,
} from "lucide-react";
import SearchInput from "@/components/SearchInput";
import { formatShortId } from "@/lib/utils";
import {
  computePendingSiteCounts,
  filterPendingProductsBySearch,
  filterPendingProductsBySite,
  getSiteSummaryForGroup,
  getUniquePendingSites,
  getValidPendingProducts,
  groupPendingProducts,
  paginatePendingItems,
  resolveSelectedRecordForGroup,
  type GroupedPendingProduct,
  type PendingProduct,
} from "@/lib/pending-link-logs";

export type { PendingProduct, GroupedPendingProduct };

export interface PendingLinkLogsSectionProps {
  products: PendingProduct[];
  onAddLink?: (productId: string) => void;
  title?: string;
  subtitle?: string;
  isLoading?: boolean;
  isRefreshing?: boolean;
  error?: string | null;
  onRetry?: () => void;
  hasRestrictedAccess?: boolean;
}

type ViewMode = "list" | "grid";
type GroupingMode = "grouped" | "flat";

const VIEW_MODE_STORAGE_KEY = "ams_pending_links_view_mode";
const EASE_OUT = [0.22, 1, 0.36, 1] as const;

function readStoredViewMode(): ViewMode {
  if (typeof window === "undefined") return "list";
  try {
    const saved = window.localStorage.getItem(VIEW_MODE_STORAGE_KEY);
    if (saved === "grid" || saved === "list") return saved;
  } catch {
    // Ignore storage errors (private mode / restricted storage)
  }
  return "list";
}

function subscribeViewMode(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === VIEW_MODE_STORAGE_KEY) callback();
  };
  const onCustom = () => callback();
  window.addEventListener("storage", onStorage);
  window.addEventListener("pending-links-view-mode-change", onCustom);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("pending-links-view-mode-change", onCustom);
  };
}

function getServerViewMode(): ViewMode {
  return "list";
}

function writeStoredViewMode(mode: ViewMode) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode);
    window.dispatchEvent(new Event("pending-links-view-mode-change"));
  } catch {
    // Ignore storage errors
  }
}

function formatCount(n: number): string {
  return new Intl.NumberFormat().format(n);
}

/* ─── Site Selector Dropdown (Desktop + Keyboard) / Inline List ──────────────── */
interface RecordSiteSelectorProps {
  items: PendingProduct[];
  selectedRecord: PendingProduct;
  onSelectRecord: (recordId: string) => void;
  compact?: boolean;
  disabled?: boolean;
}

function RecordSiteSelector({
  items,
  selectedRecord,
  onSelectRecord,
  compact = false,
  disabled = false,
}: RecordSiteSelectorProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const hasMultiple = items.length > 1 && !disabled;

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [open]);

  const siteName = selectedRecord.site?.name || "Unknown Site";

  if (!hasMultiple) {
    return (
      <div
        className={`flex items-center justify-between gap-2 rounded-lg border border-[#DCE0EB] dark:border-slate-700/80 bg-[#F8FAFC] dark:bg-slate-800/60 text-[#10132C] dark:text-slate-100 ${
          compact ? "px-2.5 py-2 text-[13px]" : "px-3 py-2 text-[13px]"
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Globe className="w-3.5 h-3.5 text-[#565D73] dark:text-slate-400 shrink-0" />
          <span className="font-medium truncate">{siteName}</span>
        </div>
        {compact && (
          <span className="font-mono text-[12px] text-[#565D73] dark:text-slate-400 shrink-0">
            #{formatShortId(selectedRecord.id)}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Select pending site for ${selectedRecord.name}, currently ${siteName}`}
        className={`w-full flex items-center justify-between gap-2 rounded-lg border transition-colors duration-150 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] ${
          open
            ? "border-[#4F46E5] bg-[#EEF0FF]/50 dark:bg-indigo-950/30 dark:border-indigo-500"
            : "border-[#DCE0EB] dark:border-slate-700 bg-white dark:bg-slate-800/80 hover:border-[#4F46E5]/60 dark:hover:border-indigo-500/60"
        } ${compact ? "px-2.5 py-2 min-h-[40px] text-[13px]" : "px-3 py-1.5 min-h-[38px] text-[13px]"}`}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <Globe className="w-3.5 h-3.5 text-[#4F46E5] dark:text-indigo-400 shrink-0" />
          <span className="font-medium text-[#10132C] dark:text-slate-100 truncate">
            {siteName}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {compact && (
            <span className="font-mono text-[12px] text-[#565D73] dark:text-slate-400">
              #{formatShortId(selectedRecord.id)}
            </span>
          )}
          <ChevronDown
            className={`w-3.5 h-3.5 text-[#565D73] dark:text-slate-400 transition-transform duration-150 ${
              open ? "rotate-180 text-[#4F46E5]" : ""
            }`}
          />
        </div>
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Pending sites and records"
          className="absolute left-0 right-0 mt-1.5 z-40 rounded-xl border border-[#DCE0EB] dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg py-1 max-h-56 overflow-y-auto"
        >
          {items.map((item, idx) => {
            const isSelected = item.id === selectedRecord.id;
            const itemSite = item.site?.name || "Unknown Site";
            return (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onSelectRecord(item.id);
                  setOpen(false);
                }}
                className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-[13px] transition-colors cursor-pointer ${
                  isSelected
                    ? "bg-[#EEF0FF] dark:bg-indigo-950/60 text-[#4338CA] dark:text-indigo-300 font-semibold"
                    : "text-[#10132C] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70"
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Globe className="w-3.5 h-3.5 shrink-0 opacity-75" />
                  <span className="truncate">{itemSite}</span>
                  <span className="text-[11px] font-mono text-[#565D73] dark:text-slate-400 shrink-0">
                    #{formatShortId(item.id)}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {items.filter((x) => x.site?.name === item.site?.name).length > 1 && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[#565D73] dark:text-slate-400">
                      #{idx + 1}
                    </span>
                  )}
                  {isSelected && <Check className="w-3.5 h-3.5 text-[#4F46E5] dark:text-indigo-400" />}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface SiteFilterOptionsListProps {
  inputRef: React.RefObject<HTMLInputElement | null>;
  siteSearch: string;
  onSiteSearchChange: (val: string) => void;
  filteredSites: string[];
  siteCounts: Record<string, number>;
  totalCount: number;
  selectedSite: string;
  onPick: (site: string) => void;
  isMobile?: boolean;
}

function SiteFilterOptionsList({
  inputRef,
  siteSearch,
  onSiteSearchChange,
  filteredSites,
  siteCounts,
  totalCount,
  selectedSite,
  onPick,
  isMobile = false,
}: SiteFilterOptionsListProps) {
  return (
    <>
      <div className="p-2 border-b border-[#DCE0EB] dark:border-slate-800">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#565D73] dark:text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={inputRef}
            type="text"
            value={siteSearch}
            onChange={(e) => onSiteSearchChange(e.target.value)}
            placeholder="Filter sites..."
            aria-label="Filter sites"
            className={`w-full pl-8 pr-7 rounded-lg border border-[#DCE0EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 text-[#10132C] dark:text-slate-100 placeholder:text-[#565D73] dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#4F46E5] ${
              isMobile ? "h-11 text-[16px]" : "h-9 text-[13px]"
            }`}
          />
          {siteSearch && (
            <button
              type="button"
              onClick={() => onSiteSearchChange("")}
              aria-label="Clear site filter search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#565D73] hover:text-[#10132C] dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div
        role="listbox"
        aria-label="Filter by site"
        className={`overflow-y-auto py-1 ${isMobile ? "max-h-[55dvh]" : "max-h-64"}`}
      >
        <button
          type="button"
          role="option"
          aria-selected={selectedSite === "ALL"}
          onClick={() => onPick("ALL")}
          className={`w-full px-3.5 ${isMobile ? "min-h-[44px]" : "py-2"} flex items-center justify-between text-[13px] transition-colors cursor-pointer ${
            selectedSite === "ALL"
              ? "bg-[#EEF0FF] dark:bg-indigo-950/60 text-[#4338CA] dark:text-indigo-300 font-semibold"
              : "text-[#10132C] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70"
          }`}
        >
          <span>All sites</span>
          <span className="text-xs font-semibold tabular-nums px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[#565D73] dark:text-slate-300">
            {formatCount(totalCount)}
          </span>
        </button>

        {filteredSites.length === 0 ? (
          <div className="px-4 py-6 text-center text-xs text-[#565D73] dark:text-slate-400">
            No sites match &ldquo;{siteSearch}&rdquo;
          </div>
        ) : (
          filteredSites.map((site) => {
            const count = siteCounts[site] ?? 0;
            const isActive = selectedSite === site;
            return (
              <button
                key={site}
                type="button"
                role="option"
                aria-selected={isActive}
                onClick={() => onPick(site)}
                className={`w-full px-3.5 ${isMobile ? "min-h-[44px]" : "py-2"} flex items-center justify-between gap-2 text-[13px] transition-colors cursor-pointer ${
                  isActive
                    ? "bg-[#EEF0FF] dark:bg-indigo-950/60 text-[#4338CA] dark:text-indigo-300 font-semibold"
                    : "text-[#10132C] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70"
                }`}
              >
                <span className="truncate flex items-center gap-2">
                  <Globe className="w-3.5 h-3.5 shrink-0 opacity-70" />
                  <span className="truncate">{site}</span>
                </span>
                <span
                  className={`text-xs font-semibold tabular-nums px-2 py-0.5 rounded-full shrink-0 ${
                    isActive
                      ? "bg-[#4F46E5] text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-[#565D73] dark:text-slate-300"
                  }`}
                >
                  {formatCount(count)}
                </span>
              </button>
            );
          })
        )}
      </div>
    </>
  );
}

/* ─── Global Site Filter Dropdown + Mobile Searchable Bottom Sheet ───────────── */
interface GlobalSiteFilterProps {
  allUniqueSites: string[];
  siteCounts: Record<string, number>;
  totalCount: number;
  selectedSite: string;
  onSelectSite: (site: string) => void;
  reducedMotion: boolean;
}

function GlobalSiteFilter({
  allUniqueSites,
  siteCounts,
  totalCount,
  selectedSite,
  onSelectSite,
  reducedMotion,
}: GlobalSiteFilterProps) {
  const [desktopOpen, setDesktopOpen] = useState(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [siteSearch, setSiteSearch] = useState("");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const filteredSites = useMemo(() => {
    const q = siteSearch.trim().toLowerCase();
    if (!q) return allUniqueSites;
    return allUniqueSites.filter((site) => site.toLowerCase().includes(q));
  }, [allUniqueSites, siteSearch]);

  useEffect(() => {
    if (!desktopOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setDesktopOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDesktopOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [desktopOpen]);

  useEffect(() => {
    if (!mobileSheetOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileSheetOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("keydown", handleEsc);
    return () => document.removeEventListener("keydown", handleEsc);
  }, [mobileSheetOpen]);

  useEffect(() => {
    if (desktopOpen || mobileSheetOpen) {
      const t = setTimeout(() => searchInputRef.current?.focus(), 40);
      return () => clearTimeout(t);
    }
  }, [desktopOpen, mobileSheetOpen]);

  const closeDesktop = useCallback(() => {
    setDesktopOpen(false);
    setSiteSearch("");
  }, []);

  const closeMobileSheet = useCallback(() => {
    setMobileSheetOpen(false);
    setSiteSearch("");
    triggerRef.current?.focus();
  }, []);

  const handleOpen = () => {
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      setSiteSearch("");
      setMobileSheetOpen(true);
    } else {
      setDesktopOpen((prev) => {
        if (prev) setSiteSearch("");
        return !prev;
      });
    }
  };

  const handlePickDesktop = useCallback(
    (site: string) => {
      onSelectSite(site);
      closeDesktop();
    },
    [onSelectSite, closeDesktop]
  );

  const handlePickMobile = useCallback(
    (site: string) => {
      onSelectSite(site);
      closeMobileSheet();
    },
    [onSelectSite, closeMobileSheet]
  );

  const activeLabel =
    selectedSite === "ALL"
      ? `All sites (${formatCount(totalCount)})`
      : `${selectedSite} (${formatCount(siteCounts[selectedSite] ?? 0)})`;

  return (
    <div className="relative" ref={containerRef}>
      <div className="flex items-center gap-1.5">
        <button
          ref={triggerRef}
          type="button"
          onClick={handleOpen}
          aria-haspopup="listbox"
          aria-expanded={desktopOpen || mobileSheetOpen}
          className={`w-full sm:w-auto min-w-[180px] min-h-[44px] sm:min-h-[40px] px-3.5 rounded-xl border text-[13px] sm:text-[14px] font-medium flex items-center justify-between gap-2.5 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] ${
            selectedSite !== "ALL"
              ? "border-[#4F46E5] bg-[#EEF0FF] dark:bg-indigo-950/50 text-[#4338CA] dark:text-indigo-300"
              : "border-[#DCE0EB] dark:border-slate-700 bg-white dark:bg-slate-800/80 text-[#10132C] dark:text-slate-100 hover:border-[#4F46E5]/50"
          }`}
        >
          <span className="flex items-center gap-2 truncate">
            <Globe className="w-4 h-4 shrink-0 text-[#4F46E5] dark:text-indigo-400" />
            <span className="truncate">{activeLabel}</span>
          </span>
          <ChevronDown
            className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
              desktopOpen ? "rotate-180" : ""
            }`}
          />
        </button>

        {selectedSite !== "ALL" && (
          <button
            type="button"
            onClick={() => onSelectSite("ALL")}
            aria-label={`Clear site filter ${selectedSite}`}
            title="Clear site filter"
            className="min-h-[44px] sm:min-h-[40px] px-2.5 rounded-xl border border-[#DCE0EB] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#565D73] hover:text-[#10132C] dark:text-slate-400 dark:hover:text-slate-100 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Desktop Dropdown */}
      {desktopOpen && (
        <div className="hidden md:block absolute right-0 mt-2 w-72 z-50 rounded-xl border border-[#DCE0EB] dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl overflow-hidden">
          <SiteFilterOptionsList
            inputRef={searchInputRef}
            siteSearch={siteSearch}
            onSiteSearchChange={setSiteSearch}
            filteredSites={filteredSites}
            siteCounts={siteCounts}
            totalCount={totalCount}
            selectedSite={selectedSite}
            onPick={handlePickDesktop}
          />
        </div>
      )}

      {/* Mobile Searchable Bottom Sheet */}
      <AnimatePresence>
        {mobileSheetOpen && (
          <div className="md:hidden fixed inset-0 z-[100] flex flex-col justify-end">
            <motion.div
              initial={reducedMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reducedMotion ? 0 : 0.2 }}
              onClick={closeMobileSheet}
              className="fixed inset-0 bg-slate-950/50"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Filter pending products by site"
              initial={reducedMotion ? false : { y: "100%" }}
              animate={{ y: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { y: "100%" }}
              transition={{ duration: reducedMotion ? 0 : 0.24, ease: EASE_OUT }}
              className="relative z-10 w-full rounded-t-2xl bg-white dark:bg-slate-900 border-t border-[#DCE0EB] dark:border-slate-800 shadow-2xl pb-[env(safe-area-inset-bottom)]"
            >
              <div className="flex items-center justify-between px-4 py-3 border-b border-[#DCE0EB] dark:border-slate-800">
                <span className="text-sm font-semibold text-[#10132C] dark:text-slate-100">
                  Filter by site
                </span>
                <button
                  type="button"
                  onClick={closeMobileSheet}
                  aria-label="Close site filter"
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#565D73] hover:text-[#10132C] dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <SiteFilterOptionsList
                inputRef={searchInputRef}
                siteSearch={siteSearch}
                onSiteSearchChange={setSiteSearch}
                filteredSites={filteredSites}
                siteCounts={siteCounts}
                totalCount={totalCount}
                selectedSite={selectedSite}
                onPick={handlePickMobile}
                isMobile
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ─── Expanded Site Details Panel (Shared by List & Grid) ───────────────────── */
interface ExpandedSiteDetailsProps {
  items: PendingProduct[];
  selectedRecordId: string;
  onSelectRecord: (recordId: string) => void;
  onAddLink?: (productId: string) => void;
  inFlightIds: Record<string, boolean>;
}

function ExpandedSiteDetails({
  items,
  selectedRecordId,
  onSelectRecord,
  onAddLink,
  inFlightIds,
}: ExpandedSiteDetailsProps) {
  const siteGroups = useMemo(() => getSiteSummaryForGroup(items), [items]);

  return (
    <div className="space-y-2 pt-1">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-[#565D73] dark:text-slate-400">
        Pending records ({items.length}) across {siteGroups.length}{" "}
        {siteGroups.length === 1 ? "site" : "sites"}
      </div>
      <div className="grid grid-cols-1 gap-1.5">
        {items.map((item) => {
          const isSelected = item.id === selectedRecordId;
          const siteName = item.site?.name || "Unknown Site";
          const isBusy = Boolean(inFlightIds[item.id]);

          return (
            <div
              key={item.id}
              className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs transition-colors ${
                isSelected
                  ? "border-[#4F46E5]/50 bg-[#EEF0FF]/70 dark:bg-indigo-950/40 dark:border-indigo-500/50"
                  : "border-[#DCE0EB] dark:border-slate-800 bg-white dark:bg-slate-900"
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectRecord(item.id)}
                className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] rounded"
              >
                <Globe className="w-3.5 h-3.5 text-[#4F46E5] dark:text-indigo-400 shrink-0" />
                <span className="font-medium text-[#10132C] dark:text-slate-100 truncate">
                  {siteName}
                </span>
                <span className="font-mono text-[11px] text-[#565D73] dark:text-slate-400 shrink-0">
                  #{formatShortId(item.id)}
                </span>
              </button>

              {onAddLink && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => onAddLink(item.id)}
                  aria-label={`Add link for ${item.name} on ${siteName}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[12px] font-semibold bg-[#EEF0FF] text-[#4338CA] hover:bg-[#4F46E5] hover:text-white dark:bg-indigo-950/70 dark:text-indigo-300 dark:hover:bg-indigo-600 dark:hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-3 h-3" />
                  Add link
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ─── Main Section Component ────────────────────────────────────────────────── */
export default function PendingLinkLogsSection({
  products,
  onAddLink,
  title = "Products Pending Link Logs",
  subtitle = "Newly added products requiring link logs",
  isLoading = false,
  isRefreshing = false,
  error = null,
  onRetry,
  hasRestrictedAccess = false,
}: PendingLinkLogsSectionProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());

  // Shared UI state lifted above List & Grid renderers
  const [groupingMode, setGroupingMode] = useState<GroupingMode>("grouped");
  const viewMode = useSyncExternalStore(
    subscribeViewMode,
    readStoredViewMode,
    getServerViewMode
  );
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSite, setSelectedSite] = useState<string>("ALL");
  const [displayLimit, setDisplayLimit] = useState<number>(12);
  const [renderChunkLimit, setRenderChunkLimit] = useState<number>(80);

  // Per-group state preserved across List <-> Grid, collapse, and resize
  const [selectedByGroup, setSelectedByGroup] = useState<Record<string, string>>({});
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [inFlightIds, setInFlightIds] = useState<Record<string, boolean>>({});

  const handleViewModeChange = useCallback((next: ViewMode) => {
    writeStoredViewMode(next);
  }, []);

  const handleGroupingModeChange = useCallback((next: GroupingMode) => {
    setGroupingMode(next);
    setDisplayLimit(12);
    setRenderChunkLimit(80);
  }, []);

  const handleSearchChange = useCallback((next: string) => {
    setSearchQuery(next);
    setDisplayLimit(12);
    setRenderChunkLimit(80);
  }, []);

  const handleSiteChange = useCallback((next: string) => {
    setSelectedSite(next);
    setDisplayLimit(12);
    setRenderChunkLimit(80);
  }, []);

  // Derive ordered data via pure helpers
  const validProducts = useMemo(() => getValidPendingProducts(products), [products]);
  const allUniqueSites = useMemo(() => getUniquePendingSites(validProducts), [validProducts]);
  const globalGroupedCount = useMemo(
    () => groupPendingProducts(validProducts).length,
    [validProducts]
  );

  const searchFilteredProducts = useMemo(
    () => filterPendingProductsBySearch(validProducts, searchQuery),
    [validProducts, searchQuery]
  );

  const siteCounts = useMemo(
    () => computePendingSiteCounts(allUniqueSites, searchFilteredProducts),
    [allUniqueSites, searchFilteredProducts]
  );

  const filteredProducts = useMemo(
    () => filterPendingProductsBySite(searchFilteredProducts, selectedSite),
    [searchFilteredProducts, selectedSite]
  );

  const groupedProducts = useMemo(
    () => groupPendingProducts(filteredProducts),
    [filteredProducts]
  );

  const totalMatchingItems =
    groupingMode === "grouped" ? groupedProducts.length : filteredProducts.length;

  // Incremental rendering when Show all is active on large datasets (thousands of items)
  useEffect(() => {
    if (displayLimit !== -1 || renderChunkLimit >= totalMatchingItems) return;

    const rafId = window.requestAnimationFrame(() => {
      setRenderChunkLimit((prev) => Math.min(totalMatchingItems, prev + 160));
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [displayLimit, renderChunkLimit, totalMatchingItems]);

  const displayedGroups = useMemo(() => {
    const paginated = paginatePendingItems(groupedProducts, displayLimit);
    return displayLimit === -1 ? paginated.slice(0, renderChunkLimit) : paginated;
  }, [groupedProducts, displayLimit, renderChunkLimit]);

  const displayedFlat = useMemo(() => {
    const paginated = paginatePendingItems(filteredProducts, displayLimit);
    return displayLimit === -1 ? paginated.slice(0, renderChunkLimit) : paginated;
  }, [filteredProducts, displayLimit, renderChunkLimit]);

  const handleSelectRecordForGroup = useCallback((groupKey: string, recordId: string) => {
    setSelectedByGroup((prev) => ({ ...prev, [groupKey]: recordId }));
  }, []);

  const handleToggleExpandGroup = useCallback((groupKey: string) => {
    setExpandedGroups((prev) => ({ ...prev, [groupKey]: !prev[groupKey] }));
  }, []);

  const handleSafeAddLink = useCallback(
    (productId: string) => {
      if (!onAddLink || inFlightIds[productId]) return;
      setInFlightIds((prev) => ({ ...prev, [productId]: true }));
      try {
        onAddLink(productId);
      } finally {
        window.setTimeout(() => {
          setInFlightIds((prev) => {
            const next = { ...prev };
            delete next[productId];
            return next;
          });
        }, 450);
      }
    },
    [onAddLink, inFlightIds]
  );

  // If no valid products and not loading/error/restricted, preserve original empty collapse
  if (
    !isLoading &&
    !error &&
    !hasRestrictedAccess &&
    validProducts.length === 0
  ) {
    return null;
  }

  const isFiltered = Boolean(searchQuery.trim()) || selectedSite !== "ALL";
  const showingCount =
    groupingMode === "grouped" ? displayedGroups.length : displayedFlat.length;

  return (
    <section
      aria-labelledby="pending-link-logs-heading"
      className="mb-6 rounded-2xl border border-[#DCE0EB] dark:border-slate-800 bg-[#FFFFFF] dark:bg-slate-900 shadow-xs transition-colors"
    >
      {/* ─── Header ─────────────────────────────────────────────── */}
      <div className="p-4 sm:p-5 lg:p-6 flex flex-col gap-4 border-b border-[#DCE0EB]/70 dark:border-slate-800/80">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3.5">
          {/* Left: Amber warning tile + Title + Help text + Live totals */}
          <div className="flex items-start gap-3 min-w-0">
            <div
              aria-hidden="true"
              className="w-10 h-10 rounded-xl bg-[#FFF7E0] dark:bg-amber-950/50 border border-amber-200/80 dark:border-amber-800/60 flex items-center justify-center text-[#92400E] dark:text-amber-300 shrink-0 mt-0.5"
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="pending-link-logs-heading"
                  className="text-[20px] sm:text-[22px] lg:text-[24px] font-semibold tracking-tight text-[#10132C] dark:text-slate-100 leading-tight"
                >
                  {title}
                </h2>
                {isRefreshing && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#EEF0FF] text-[#4338CA] dark:bg-indigo-950/60 dark:text-indigo-300">
                    <RefreshCw className="w-3 h-3 animate-spin" />
                    Updating
                  </span>
                )}
              </div>
              <p className="text-[13px] sm:text-[14px] text-[#565D73] dark:text-slate-400 mt-0.5">
                {subtitle}
              </p>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1.5 text-[13px] font-medium text-[#565D73] dark:text-slate-400 tabular-nums">
                {isFiltered ? (
                  <>
                    <span className="text-[#4338CA] dark:text-indigo-300 font-semibold">
                      {formatCount(filteredProducts.length)} matching
                    </span>
                    <span aria-hidden="true">·</span>
                  </>
                ) : null}
                <span>{formatCount(globalGroupedCount)} products</span>
                <span aria-hidden="true">·</span>
                <span>{formatCount(validProducts.length)} pending links</span>
              </div>
            </div>
          </div>

          {/* Right: Grouped/Flat + Grid/List + Collapse */}
          <div className="flex flex-wrap items-center gap-2 self-start md:self-center">
            {/* Grouped / Flat Segmented Control */}
            <div
              role="group"
              aria-label="Organization mode"
              className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-[#DCE0EB] dark:border-slate-700"
            >
              {(["grouped", "flat"] as const).map((mode) => {
                const active = groupingMode === mode;
                const label = mode === "grouped" ? "Grouped" : "Flat";
                return (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleGroupingModeChange(mode)}
                    className={`relative min-h-[36px] px-3 rounded-lg text-[13px] font-semibold transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] ${
                      active
                        ? "text-white"
                        : "text-[#10132C] dark:text-slate-300 hover:text-[#4338CA] dark:hover:text-white"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="pending-grouping-pill"
                        transition={{
                          duration: prefersReducedMotion ? 0 : 0.18,
                          ease: EASE_OUT,
                        }}
                        className="absolute inset-0 rounded-lg bg-[#4F46E5] shadow-xs"
                      />
                    )}
                    <span className="relative z-10 flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5" />
                      {label}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* List / Grid View Switch (Available on all screen sizes) */}
            <div
              role="group"
              aria-label="Layout view"
              className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-[#DCE0EB] dark:border-slate-700"
            >
              <button
                type="button"
                aria-label="List view"
                aria-pressed={viewMode === "list"}
                title="List view"
                onClick={() => handleViewModeChange("list")}
                className={`min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] ${
                  viewMode === "list"
                    ? "bg-[#4F46E5] text-white shadow-xs"
                    : "text-[#10132C] dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-700"
                }`}
              >
                <List className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Grid view"
                aria-pressed={viewMode === "grid"}
                title="Grid view"
                onClick={() => handleViewModeChange("grid")}
                className={`min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] ${
                  viewMode === "grid"
                    ? "bg-[#4F46E5] text-white shadow-xs"
                    : "text-[#10132C] dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-700"
                }`}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
            </div>

            {/* Collapse / Expand Button */}
            <button
              type="button"
              aria-expanded={!isCollapsed}
              onClick={() => setIsCollapsed((prev) => !prev)}
              className="min-h-[44px] sm:min-h-[40px] px-3 rounded-xl border border-[#DCE0EB] dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 text-[13px] font-semibold text-[#10132C] dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]"
            >
              <span>{isCollapsed ? "Expand" : "Collapse"}</span>
              <ChevronUp
                className={`w-4 h-4 transition-transform duration-200 ${
                  isCollapsed ? "rotate-180" : ""
                }`}
              />
            </button>
          </div>
        </div>

        {/* ─── Toolbar (Search + All Sites Filter) ───────────────── */}
        {!isCollapsed && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="flex-1 min-w-0">
              <SearchInput
                value={searchQuery}
                onChange={handleSearchChange}
                placeholder="Search pending products..."
                ariaLabel="Search pending products"
                inputClassName="w-full h-11 sm:h-10 pl-9 pr-8 text-[16px] sm:text-[14px] font-medium bg-[#F8FAFC] dark:bg-slate-800/80 border border-[#DCE0EB] dark:border-slate-700 hover:border-[#4F46E5]/50 focus:bg-white dark:focus:bg-slate-900 rounded-xl text-[#10132C] dark:text-slate-100 placeholder:text-[#565D73] dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/25 focus:border-[#4F46E5] transition"
              />
            </div>

            <GlobalSiteFilter
              allUniqueSites={allUniqueSites}
              siteCounts={siteCounts}
              totalCount={searchFilteredProducts.length}
              selectedSite={selectedSite}
              onSelectSite={handleSiteChange}
              reducedMotion={prefersReducedMotion}
            />
          </div>
        )}
      </div>

      {/* ─── Collapsible Body ───────────────────────────────────── */}
      <AnimatePresence initial={false}>
        {!isCollapsed && (
          <motion.div
            key="pending-body"
            initial={prefersReducedMotion ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.2, ease: EASE_OUT }}
            className="overflow-hidden"
          >
            {/* Distinct State: Restricted Access */}
            {hasRestrictedAccess ? (
              <div className="p-8 text-center flex flex-col items-center gap-2">
                <ShieldAlert className="w-8 h-8 text-amber-500" />
                <p className="text-sm font-semibold text-[#10132C] dark:text-slate-100">
                  Restricted access
                </p>
                <p className="text-xs text-[#565D73] dark:text-slate-400">
                  You do not have permission to view pending link logs.
                </p>
              </div>
            ) : error ? (
              /* Distinct State: Error with Retry */
              <div className="p-8 text-center flex flex-col items-center gap-3">
                <AlertTriangle className="w-8 h-8 text-rose-500" />
                <div>
                  <p className="text-sm font-semibold text-[#10132C] dark:text-slate-100">
                    Unable to load pending link logs
                  </p>
                  <p className="text-xs text-[#565D73] dark:text-slate-400 mt-0.5">
                    {error}
                  </p>
                </div>
                {onRetry && (
                  <button
                    type="button"
                    onClick={onRetry}
                    className="min-h-[40px] px-4 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Retry
                  </button>
                )}
              </div>
            ) : isLoading && validProducts.length === 0 ? (
              /* Distinct State: Initial Loading Skeleton */
              <div className="p-4 sm:p-5 space-y-2.5" aria-busy="true">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-14 rounded-xl bg-slate-100 dark:bg-slate-800/70 animate-pulse"
                  />
                ))}
              </div>
            ) : totalMatchingItems === 0 ? (
              /* Distinct State: No Filter Matches */
              <div className="p-8 text-center flex flex-col items-center gap-2.5">
                <Search className="w-7 h-7 text-[#565D73] dark:text-slate-500" />
                <div>
                  <p className="text-sm font-semibold text-[#10132C] dark:text-slate-100">
                    No matching pending products
                  </p>
                  <p className="text-xs text-[#565D73] dark:text-slate-400 mt-0.5">
                    Try adjusting your search query or site filter.
                  </p>
                </div>
                {isFiltered && (
                  <button
                    type="button"
                    onClick={() => {
                      handleSearchChange("");
                      handleSiteChange("ALL");
                    }}
                    className="min-h-[38px] px-3.5 rounded-xl bg-[#EEF0FF] text-[#4338CA] hover:bg-[#4F46E5] hover:text-white dark:bg-indigo-950/60 dark:text-indigo-300 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Reset filters
                  </button>
                )}
              </div>
            ) : (
              /* ─── Active View Renderer (List or Grid) ──────────── */
              <AnimatePresence mode="wait" initial={false}>
                {viewMode === "list" ? (
                  <motion.div
                    key={`list-${groupingMode}`}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0 }}
                    transition={{
                      duration: prefersReducedMotion ? 0 : 0.16,
                      ease: EASE_OUT,
                    }}
                  >
                    {/* Desktop 5-Column Semantic Table (md+) */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full border-collapse text-left">
                        <thead className="bg-[#F8FAFC] dark:bg-slate-800/60 border-b border-[#DCE0EB] dark:border-slate-800 text-[12px] font-semibold uppercase tracking-wider text-[#565D73] dark:text-slate-400">
                          <tr>
                            <th scope="col" className="py-3 pl-5 pr-3 w-[33%]">
                              Product
                            </th>
                            <th scope="col" className="py-3 px-3 w-[14%]">
                              {groupingMode === "grouped" ? "Pending sites" : "Type"}
                            </th>
                            <th scope="col" className="py-3 px-3 w-[25%]">
                              {groupingMode === "grouped" ? "Selected site" : "Site"}
                            </th>
                            <th scope="col" className="py-3 px-3 w-[13%]">
                              Link ID
                            </th>
                            <th scope="col" className="py-3 pl-3 pr-5 w-[15%] text-right">
                              Action
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#DCE0EB]/70 dark:divide-slate-800">
                          {groupingMode === "grouped"
                            ? displayedGroups.map((group) => {
                                const selectedRecord = resolveSelectedRecordForGroup(
                                  group,
                                  selectedByGroup[group.name]
                                );
                                if (!selectedRecord) return null;
                                const isExpanded = Boolean(expandedGroups[group.name]);
                                const siteGroups = getSiteSummaryForGroup(group.items);
                                const siteName = selectedRecord.site?.name || "Unknown Site";
                                const isBusy = Boolean(inFlightIds[selectedRecord.id]);

                                return (
                                  <React.Fragment key={group.name}>
                                    <tr className="group transition-colors duration-150 hover:bg-[#EEF0FF]/45 focus-within:bg-[#EEF0FF]/45 dark:hover:bg-indigo-950/25 dark:focus-within:bg-indigo-950/25">
                                      <td className="py-3.5 pl-5 pr-3 align-middle">
                                        <span className="text-[14px] sm:text-[15px] font-semibold text-[#10132C] dark:text-slate-100 break-words">
                                          {group.name}
                                        </span>
                                      </td>

                                      <td className="py-3.5 px-3 align-middle">
                                        <button
                                          type="button"
                                          aria-expanded={isExpanded}
                                          onClick={() => handleToggleExpandGroup(group.name)}
                                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFF7E0] dark:bg-amber-950/60 text-[#92400E] dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/50 text-[12px] font-semibold hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]"
                                        >
                                          <span>
                                            {siteGroups.length}{" "}
                                            {siteGroups.length === 1 ? "site" : "sites"}
                                            {group.items.length > siteGroups.length
                                              ? ` (${group.items.length})`
                                              : ""}
                                          </span>
                                          <ChevronDown
                                            className={`w-3.5 h-3.5 transition-transform duration-200 ${
                                              isExpanded ? "rotate-180" : ""
                                            }`}
                                          />
                                        </button>
                                      </td>

                                      <td className="py-3.5 px-3 align-middle">
                                        <RecordSiteSelector
                                          items={group.items}
                                          selectedRecord={selectedRecord}
                                          onSelectRecord={(id) =>
                                            handleSelectRecordForGroup(group.name, id)
                                          }
                                        />
                                      </td>

                                      <td className="py-3.5 px-3 align-middle">
                                        <span className="font-mono text-[12px] sm:text-[13px] text-[#565D73] dark:text-slate-400">
                                          #{formatShortId(selectedRecord.id)}
                                        </span>
                                      </td>

                                      <td className="py-3.5 pl-3 pr-5 align-middle text-right">
                                        {onAddLink && (
                                          <button
                                            type="button"
                                            disabled={isBusy}
                                            onClick={() => handleSafeAddLink(selectedRecord.id)}
                                            aria-label={`Add link for ${group.name} on ${siteName}`}
                                            className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3.5 rounded-lg text-[13px] font-semibold bg-[#EEF0FF] text-[#4338CA] group-hover:bg-[#4F46E5] group-hover:text-white group-focus-within:bg-[#4F46E5] group-focus-within:text-white hover:bg-[#4338CA] dark:bg-indigo-950/70 dark:text-indigo-300 dark:group-hover:bg-indigo-600 dark:group-hover:text-white transition-colors duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]"
                                          >
                                            <Plus className="w-3.5 h-3.5" />
                                            Add link
                                          </button>
                                        )}
                                      </td>
                                    </tr>

                                    {isExpanded && (
                                      <tr className="bg-[#F8FAFC]/80 dark:bg-slate-800/30">
                                        <td colSpan={5} className="px-5 py-3">
                                          <ExpandedSiteDetails
                                            items={group.items}
                                            selectedRecordId={selectedRecord.id}
                                            onSelectRecord={(id) =>
                                              handleSelectRecordForGroup(group.name, id)
                                            }
                                            onAddLink={
                                              onAddLink ? handleSafeAddLink : undefined
                                            }
                                            inFlightIds={inFlightIds}
                                          />
                                        </td>
                                      </tr>
                                    )}
                                  </React.Fragment>
                                );
                              })
                            : displayedFlat.map((item) => {
                                const siteName = item.site?.name || "Unknown Site";
                                const isBusy = Boolean(inFlightIds[item.id]);
                                return (
                                  <tr
                                    key={item.id}
                                    className="group transition-colors duration-150 hover:bg-[#EEF0FF]/45 focus-within:bg-[#EEF0FF]/45 dark:hover:bg-indigo-950/25 dark:focus-within:bg-indigo-950/25"
                                  >
                                    <td className="py-3.5 pl-5 pr-3 align-middle">
                                      <span className="text-[14px] sm:text-[15px] font-semibold text-[#10132C] dark:text-slate-100 break-words">
                                        {item.name}
                                      </span>
                                    </td>
                                    <td className="py-3.5 px-3 align-middle">
                                      <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-[#FFF7E0] dark:bg-amber-950/60 text-[#92400E] dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/50 text-[12px] font-semibold">
                                        1 record
                                      </span>
                                    </td>
                                    <td className="py-3.5 px-3 align-middle">
                                      <div className="flex items-center gap-2 text-[13px] font-medium text-[#10132C] dark:text-slate-200">
                                        <Globe className="w-3.5 h-3.5 text-[#565D73] dark:text-slate-400 shrink-0" />
                                        <span className="truncate">{siteName}</span>
                                      </div>
                                    </td>
                                    <td className="py-3.5 px-3 align-middle">
                                      <span className="font-mono text-[12px] sm:text-[13px] text-[#565D73] dark:text-slate-400">
                                        #{formatShortId(item.id)}
                                      </span>
                                    </td>
                                    <td className="py-3.5 pl-3 pr-5 align-middle text-right">
                                      {onAddLink && (
                                        <button
                                          type="button"
                                          disabled={isBusy}
                                          onClick={() => handleSafeAddLink(item.id)}
                                          aria-label={`Add link for ${item.name} on ${siteName}`}
                                          className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3.5 rounded-lg text-[13px] font-semibold bg-[#EEF0FF] text-[#4338CA] group-hover:bg-[#4F46E5] group-hover:text-white group-focus-within:bg-[#4F46E5] group-focus-within:text-white hover:bg-[#4338CA] dark:bg-indigo-950/70 dark:text-indigo-300 dark:group-hover:bg-indigo-600 dark:group-hover:text-white transition-colors duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]"
                                        >
                                          <Plus className="w-3.5 h-3.5" />
                                          Add link
                                        </button>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                        </tbody>
                      </table>
                    </div>

                    {/* Mobile Compact Separated List Rows (< 768px) */}
                    <div className="md:hidden divide-y divide-[#DCE0EB] dark:divide-slate-800">
                      {groupingMode === "grouped"
                        ? displayedGroups.map((group) => {
                            const selectedRecord = resolveSelectedRecordForGroup(
                              group,
                              selectedByGroup[group.name]
                            );
                            if (!selectedRecord) return null;
                            const isExpanded = Boolean(expandedGroups[group.name]);
                            const siteGroups = getSiteSummaryForGroup(group.items);
                            const siteName = selectedRecord.site?.name || "Unknown Site";
                            const isBusy = Boolean(inFlightIds[selectedRecord.id]);

                            return (
                              <div key={group.name} className="p-3.5 space-y-2.5">
                                <div className="flex items-start justify-between gap-2">
                                  <span className="text-[15px] font-semibold text-[#10132C] dark:text-slate-100 leading-snug break-words">
                                    {group.name}
                                  </span>
                                  <button
                                    type="button"
                                    aria-expanded={isExpanded}
                                    onClick={() => handleToggleExpandGroup(group.name)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFF7E0] dark:bg-amber-950/60 text-[#92400E] dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/50 text-[12px] font-semibold shrink-0 cursor-pointer"
                                  >
                                    <span>
                                      {siteGroups.length}{" "}
                                      {siteGroups.length === 1 ? "site" : "sites"}
                                    </span>
                                    <ChevronDown
                                      className={`w-3.5 h-3.5 transition-transform duration-200 ${
                                        isExpanded ? "rotate-180" : ""
                                      }`}
                                    />
                                  </button>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex-1 min-w-[180px]">
                                    <RecordSiteSelector
                                      items={group.items}
                                      selectedRecord={selectedRecord}
                                      onSelectRecord={(id) =>
                                        handleSelectRecordForGroup(group.name, id)
                                      }
                                      compact
                                    />
                                  </div>

                                  {onAddLink && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleSafeAddLink(selectedRecord.id)}
                                      aria-label={`Add link for ${group.name} on ${siteName}`}
                                      className="w-full min-[380px]:w-auto min-h-[44px] px-4 rounded-xl text-[13px] font-semibold bg-[#EEF0FF] text-[#4338CA] active:bg-[#4F46E5] active:text-white dark:bg-indigo-950/70 dark:text-indigo-300 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                                    >
                                      <Plus className="w-4 h-4" />
                                      Add link
                                    </button>
                                  )}
                                </div>

                                {isExpanded && (
                                  <div className="pt-1">
                                    <ExpandedSiteDetails
                                      items={group.items}
                                      selectedRecordId={selectedRecord.id}
                                      onSelectRecord={(id) =>
                                        handleSelectRecordForGroup(group.name, id)
                                      }
                                      onAddLink={onAddLink ? handleSafeAddLink : undefined}
                                      inFlightIds={inFlightIds}
                                    />
                                  </div>
                                )}
                              </div>
                            );
                          })
                        : displayedFlat.map((item) => {
                            const siteName = item.site?.name || "Unknown Site";
                            const isBusy = Boolean(inFlightIds[item.id]);
                            return (
                              <div key={item.id} className="p-3.5 space-y-2.5">
                                <div className="flex items-start justify-between gap-2">
                                  <span className="text-[15px] font-semibold text-[#10132C] dark:text-slate-100 leading-snug break-words">
                                    {item.name}
                                  </span>
                                  <span className="font-mono text-[12px] text-[#565D73] dark:text-slate-400 shrink-0">
                                    #{formatShortId(item.id)}
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5 text-[13px] font-medium text-[#565D73] dark:text-slate-300">
                                    <Globe className="w-3.5 h-3.5 text-[#4F46E5] dark:text-indigo-400 shrink-0" />
                                    <span>{siteName}</span>
                                  </div>
                                  {onAddLink && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleSafeAddLink(item.id)}
                                      aria-label={`Add link for ${item.name} on ${siteName}`}
                                      className="w-full min-[380px]:w-auto min-h-[44px] px-4 rounded-xl text-[13px] font-semibold bg-[#EEF0FF] text-[#4338CA] active:bg-[#4F46E5] active:text-white dark:bg-indigo-950/70 dark:text-indigo-300 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                                    >
                                      <Plus className="w-4 h-4" />
                                      Add link
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                    </div>
                  </motion.div>
                ) : (
                  /* ─── Grid View (4 / 3 / 2 / 1 columns) ──────────────── */
                  <motion.div
                    key={`grid-${groupingMode}`}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0 }}
                    transition={{
                      duration: prefersReducedMotion ? 0 : 0.16,
                      ease: EASE_OUT,
                    }}
                    className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4"
                  >
                    {groupingMode === "grouped"
                      ? displayedGroups.map((group) => {
                          const selectedRecord = resolveSelectedRecordForGroup(
                            group,
                            selectedByGroup[group.name]
                          );
                          if (!selectedRecord) return null;
                          const isExpanded = Boolean(expandedGroups[group.name]);
                          const siteGroups = getSiteSummaryForGroup(group.items);
                          const siteName = selectedRecord.site?.name || "Unknown Site";
                          const isBusy = Boolean(inFlightIds[selectedRecord.id]);

                          return (
                            <article
                              key={group.name}
                              className="group flex flex-col justify-between rounded-[14px] border border-[#DCE0EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 transition-colors duration-150 hover:border-[#4F46E5]/60 focus-within:border-[#4F46E5] dark:hover:border-indigo-500/60"
                            >
                              <div className="space-y-3">
                                <h3 className="text-[15px] font-semibold text-[#10132C] dark:text-slate-100 leading-snug break-words">
                                  {group.name}
                                </h3>

                                <RecordSiteSelector
                                  items={group.items}
                                  selectedRecord={selectedRecord}
                                  onSelectRecord={(id) =>
                                    handleSelectRecordForGroup(group.name, id)
                                  }
                                  compact
                                />
                              </div>

                              <div className="pt-3.5 mt-3.5 border-t border-[#DCE0EB]/70 dark:border-slate-800 flex flex-col gap-2.5">
                                <div className="flex items-center justify-between gap-2">
                                  <button
                                    type="button"
                                    aria-expanded={isExpanded}
                                    onClick={() => handleToggleExpandGroup(group.name)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FFF7E0] dark:bg-amber-950/60 text-[#92400E] dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/50 text-[12px] font-semibold hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]"
                                  >
                                    <span>
                                      View {siteGroups.length}{" "}
                                      {siteGroups.length === 1 ? "site" : "sites"}
                                    </span>
                                    <ChevronDown
                                      className={`w-3.5 h-3.5 transition-transform duration-200 ${
                                        isExpanded ? "rotate-180" : ""
                                      }`}
                                    />
                                  </button>

                                  {onAddLink && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleSafeAddLink(selectedRecord.id)}
                                      aria-label={`Add link for ${group.name} on ${siteName}`}
                                      className="inline-flex items-center justify-center gap-1 min-h-[44px] sm:min-h-[36px] px-3 rounded-lg text-[13px] font-semibold bg-[#EEF0FF] text-[#4338CA] group-hover:bg-[#4F46E5] group-hover:text-white group-focus-within:bg-[#4F46E5] group-focus-within:text-white hover:bg-[#4338CA] dark:bg-indigo-950/70 dark:text-indigo-300 dark:group-hover:bg-indigo-600 dark:group-hover:text-white transition-colors duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]"
                                    >
                                      <Plus className="w-3.5 h-3.5" />
                                      Add link
                                    </button>
                                  )}
                                </div>

                                {isExpanded && (
                                  <ExpandedSiteDetails
                                    items={group.items}
                                    selectedRecordId={selectedRecord.id}
                                    onSelectRecord={(id) =>
                                      handleSelectRecordForGroup(group.name, id)
                                    }
                                    onAddLink={onAddLink ? handleSafeAddLink : undefined}
                                    inFlightIds={inFlightIds}
                                  />
                                )}
                              </div>
                            </article>
                          );
                        })
                      : displayedFlat.map((item) => {
                          const siteName = item.site?.name || "Unknown Site";
                          const isBusy = Boolean(inFlightIds[item.id]);
                          return (
                            <article
                              key={item.id}
                              className="group flex flex-col justify-between rounded-[14px] border border-[#DCE0EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 transition-colors duration-150 hover:border-[#4F46E5]/60 focus-within:border-[#4F46E5] dark:hover:border-indigo-500/60"
                            >
                              <div className="space-y-3">
                                <h3 className="text-[15px] font-semibold text-[#10132C] dark:text-slate-100 leading-snug break-words">
                                  {item.name}
                                </h3>
                                <RecordSiteSelector
                                  items={[item]}
                                  selectedRecord={item}
                                  onSelectRecord={() => {}}
                                  compact
                                  disabled
                                />
                              </div>

                              <div className="pt-3.5 mt-3.5 border-t border-[#DCE0EB]/70 dark:border-slate-800 flex items-center justify-between gap-2">
                                <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-[#FFF7E0] dark:bg-amber-950/60 text-[#92400E] dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/50 text-[12px] font-semibold">
                                  1 pending link
                                </span>

                                {onAddLink && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleSafeAddLink(item.id)}
                                    aria-label={`Add link for ${item.name} on ${siteName}`}
                                    className="inline-flex items-center justify-center gap-1 min-h-[44px] sm:min-h-[36px] px-3 rounded-lg text-[13px] font-semibold bg-[#EEF0FF] text-[#4338CA] group-hover:bg-[#4F46E5] group-hover:text-white group-focus-within:bg-[#4F46E5] group-focus-within:text-white hover:bg-[#4338CA] dark:bg-indigo-950/70 dark:text-indigo-300 dark:group-hover:bg-indigo-600 dark:group-hover:text-white transition-colors duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                    Add link
                                  </button>
                                )}
                              </div>
                            </article>
                          );
                        })}
                  </motion.div>
                )}
              </AnimatePresence>
            )}

            {/* ─── Footer ─────────────────────────────────────────── */}
            {totalMatchingItems > 0 && (
              <div className="px-4 sm:px-5 py-3.5 border-t border-[#DCE0EB] dark:border-slate-800 bg-[#F8FAFC]/70 dark:bg-slate-800/30 flex flex-wrap items-center justify-between gap-3 text-[13px]">
                <p className="text-[#565D73] dark:text-slate-400 font-medium tabular-nums">
                  {groupingMode === "grouped" ? (
                    <>
                      Showing{" "}
                      <span className="font-semibold text-[#10132C] dark:text-slate-100">
                        {formatCount(showingCount)}
                      </span>{" "}
                      of{" "}
                      <span className="font-semibold text-[#10132C] dark:text-slate-100">
                        {formatCount(groupedProducts.length)}
                      </span>{" "}
                      unique products ·{" "}
                      <span className="font-semibold text-[#10132C] dark:text-slate-100">
                        {formatCount(filteredProducts.length)}
                      </span>{" "}
                      pending links
                    </>
                  ) : (
                    <>
                      Showing{" "}
                      <span className="font-semibold text-[#10132C] dark:text-slate-100">
                        {formatCount(showingCount)}
                      </span>{" "}
                      of{" "}
                      <span className="font-semibold text-[#10132C] dark:text-slate-100">
                        {formatCount(filteredProducts.length)}
                      </span>{" "}
                      pending links
                    </>
                  )}
                </p>

                {totalMatchingItems > 12 && (
                  <button
                    type="button"
                    onClick={() =>
                      setDisplayLimit((prev) => {
                        const next = prev === -1 ? 12 : -1;
                        setRenderChunkLimit(80);
                        return next;
                      })
                    }
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg text-[13px] font-semibold text-[#4338CA] hover:bg-[#EEF0FF] dark:text-indigo-300 dark:hover:bg-indigo-950/60 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]"
                  >
                    {displayLimit === -1 ? (
                      <>Show less</>
                    ) : (
                      <>
                        Show all ({formatCount(totalMatchingItems)})
                        <ArrowRight className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
