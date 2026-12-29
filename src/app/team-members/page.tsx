"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  AlertCircle,
  LayoutGrid,
  PenLine,
  RefreshCw,
  SlidersHorizontal,
  Table as TableIcon,
  Users,
  X,
} from "lucide-react";
import LoadingScreen from "@/components/LoadingScreen";
import CustomSelect from "@/components/CustomSelect";
import SearchInput from "@/components/SearchInput";
import SearchFilterBar, { FilterResetButton } from "@/components/SearchFilterBar";
import {
  TeamMemberCards,
  TeamMemberTable,
} from "@/components/team-members/TeamMemberViews";
import {
  computeTeamAnalyticsSummary,
  filterAndSortTeamMembers,
  formatTurnaroundTime,
  getMemberTeamLeads,
  type TeamMemberRecord,
} from "@/lib/team-members-helpers";

type ViewMode = "grid" | "list";

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

function getStorageKey(userId?: string | null) {
  return `ams_team_members_view_mode_${userId || "default"}`;
}

function readViewMode(userId?: string | null): ViewMode {
  if (typeof window === "undefined") return "grid";
  try {
    const val = window.localStorage.getItem(getStorageKey(userId));
    if (val === "list" || val === "grid") return val;
  } catch {
    // Ignore storage errors
  }
  return "grid";
}

function writeViewMode(userId: string | null | undefined, mode: ViewMode) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(getStorageKey(userId), mode);
    window.dispatchEvent(new Event("team-members-view-mode-change"));
  } catch {
    // Ignore storage errors
  }
}

function subscribeViewMode(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", cb);
  window.addEventListener("team-members-view-mode-change", cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener("team-members-view-mode-change", cb);
  };
}

export default function TeamMembersPage() {
  const { data: session } = useSession();
  const router = useRouter();
  const prefersReducedMotion = Boolean(useReducedMotion());

  const [members, setMembers] = useState<TeamMemberRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [sortBy, setSortBy] = useState<string>("articles_desc");
  const [teamLeads, setTeamLeads] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedTlId, setSelectedTlId] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const viewMode = useSyncExternalStore(
    subscribeViewMode,
    () => readViewMode(session?.user?.id),
    () => "grid" as ViewMode
  );

  const handleViewModeChange = useCallback(
    (next: ViewMode) => {
      writeViewMode(session?.user?.id, next);
    },
    [session?.user?.id]
  );

  const sessionUserId = session?.user?.id;
  const sessionUserRole = session?.user?.role;
  const isAdminOrSuperAdmin =
    sessionUserRole === "ADMIN" || sessionUserRole === "SUPER_ADMIN";

  const fetchTeamData = useCallback(
    (signal?: AbortSignal) => {
      if (!sessionUserId) return;

      if (
        sessionUserRole !== "TEAM_LEAD" &&
        sessionUserRole !== "ADMIN" &&
        sessionUserRole !== "SUPER_ADMIN"
      ) {
        router.push("/");
        return;
      }

      const endpoint =
        sessionUserRole === "ADMIN" || sessionUserRole === "SUPER_ADMIN"
          ? "/api/team-members"
          : `/api/team-members?userId=${sessionUserId}`;

      fetch(endpoint, { signal, cache: "no-store" })
        .then(async (r) => {
          const data = await r.json();
          if (!r.ok || data.error) {
            throw new Error(data.error || "Failed to fetch team member statistics");
          }
          setError("");
          setMembers(Array.isArray(data) ? data : []);
        })
        .catch((err) => {
          if (err?.name === "AbortError") return;
          setError(err?.message || "Failed to fetch team member statistics");
        })
        .finally(() => {
          if (!signal?.aborted) setLoading(false);
        });

      if (sessionUserRole === "ADMIN" || sessionUserRole === "SUPER_ADMIN") {
        fetch("/api/users", { signal, cache: "no-store" })
          .then((r) => (r.ok ? r.json() : []))
          .then((data) => {
            if (Array.isArray(data)) {
              const tls = data
                .filter((u: { role?: string }) => u.role === "TEAM_LEAD")
                .map((u: { id: string; name: string }) => ({ id: u.id, name: u.name }));
              setTeamLeads(tls);
            }
          })
          .catch(() => {});
      }
    },
    [sessionUserId, sessionUserRole, router]
  );

  const handleRetry = useCallback(() => {
    setLoading(true);
    setError("");
    fetchTeamData();
  }, [fetchTeamData]);

  useEffect(() => {
    const controller = new AbortController();
    fetchTeamData(controller.signal);
    return () => controller.abort();
  }, [fetchTeamData]);

  const availableTeamLeads = useMemo(() => {
    const map = new Map<string, string>();
    teamLeads.forEach((tl) => map.set(tl.id, tl.name));
    members.forEach((m) => {
      getMemberTeamLeads(m).forEach((tl) => map.set(tl.id, tl.name));
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [teamLeads, members]);

  const selectedTlName = useMemo(() => {
    if (selectedTlId === "all") return null;
    return availableTeamLeads.find((tl) => String(tl.id) === selectedTlId)?.name ?? null;
  }, [selectedTlId, availableTeamLeads]);

  // Cohort scoped by Team Lead (never paginated, never narrowed by directory search)
  const membersForMetrics = useMemo(() => {
    if (selectedTlId === "all") return members;
    return members.filter((m) =>
      getMemberTeamLeads(m).some((tl) => String(tl.id) === selectedTlId)
    );
  }, [members, selectedTlId]);

  const summary = useMemo(
    () => computeTeamAnalyticsSummary(membersForMetrics),
    [membersForMetrics]
  );

  const filteredAndSortedMembers = useMemo(
    () => filterAndSortTeamMembers(members, { searchTerm, selectedTlId, sortBy }),
    [members, searchTerm, selectedTlId, sortBy]
  );

  const itemsPerPage = viewMode === "grid" ? 12 : 10;
  const totalPages = Math.max(1, Math.ceil(filteredAndSortedMembers.length / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedMembers = useMemo(() => {
    const start = (safePage - 1) * itemsPerPage;
    return filteredAndSortedMembers.slice(start, start + itemsPerPage);
  }, [filteredAndSortedMembers, safePage, itemsPerPage]);

  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (selectedTlId !== "all") count++;
    if (sortBy !== "articles_desc") count++;
    return count;
  }, [selectedTlId, sortBy]);

  const hasSearchOrFilter = Boolean(searchTerm.trim()) || selectedTlId !== "all";

  const handleToggleExpand = useCallback((memberId: string) => {
    setExpandedIds((prev) => ({ ...prev, [memberId]: !prev[memberId] }));
  }, []);

  const handleResetFilters = useCallback(() => {
    setSearchTerm("");
    setSelectedTlId("all");
    setSortBy("articles_desc");
    setCurrentPage(1);
  }, []);

  const scopeLabel = isAdminOrSuperAdmin
    ? selectedTlName
      ? `Team Lead: ${selectedTlName}`
      : "Company-wide"
    : "Your squad";

  if (loading && members.length === 0) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F7FA] dark:bg-slate-950">
        <LoadingScreen
          message="Loading writer performance..."
          subtext="Aggregating writer analytics, turnaround times & recent work"
          size="md"
        />
      </div>
    );
  }

  if (error && members.length === 0) {
    return (
      <div className="p-5 sm:p-8 max-w-lg mx-3 sm:mx-auto my-8 sm:my-20 text-center bg-white dark:bg-slate-900 rounded-2xl border border-rose-200 dark:border-rose-900/60 shadow-sm space-y-3">
        <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          Unable to load team analytics
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">{error}</p>
        <button
          type="button"
          onClick={handleRetry}
          className="min-h-[40px] px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto min-h-screen bg-[#F5F7FA] dark:bg-slate-950 text-slate-900 dark:text-slate-100 space-y-5 pb-24 sm:pb-10">
      {/* ─── Header ─────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200/80 dark:border-indigo-800/60 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
            <PenLine className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Writer performance
            </h1>
            <p className="text-xs sm:text-[13px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">
              Team analytics · {scopeLabel} · All time
            </p>
          </div>
        </div>

        <div className="inline-flex items-center gap-2 self-start sm:self-center px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
          <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
          <span>{summary.currentlyDraftingCount} Currently Drafting</span>
        </div>
      </div>

      {/* ─── Summary Strip (One Bordered Surface, 4 Aligned Cells) ─ */}
      <section
        aria-label={`Team analytics summary (${scopeLabel}, All time)`}
        className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-2xs overflow-hidden"
      >
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-100 dark:divide-slate-800 tabular-nums">
          {/* Cell 1: Active writers */}
          <div className="p-4 sm:p-5 border-r lg:border-r-0 border-slate-100 dark:border-slate-800">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
              Active writers
            </span>
            <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
              {summary.activeWritersCount}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {scopeLabel} active roster
            </p>
          </div>

          {/* Cell 2: Completed articles */}
          <div className="p-4 sm:p-5">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
              Completed articles
            </span>
            <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
              {summary.completedArticlesCount}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Completed &amp; approved (All time)
            </p>
          </div>

          {/* Cell 3: Avg. turnaround */}
          <div className="p-4 sm:p-5 border-r lg:border-r-0 border-slate-100 dark:border-slate-800">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
              Avg. turnaround
            </span>
            <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
              {formatTurnaroundTime(summary.avgTurnaroundMin)}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {summary.completedArticlesCount === 0
                ? "Unavailable until an article is completed"
                : summary.avgTurnaroundMin === null
                  ? "No timed articles yet"
                  : `Across ${summary.timedArticlesCount} timed articles`}
            </p>
          </div>

          {/* Cell 4: Top producer */}
          <div className="p-4 sm:p-5">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
              Top producer
            </span>
            {summary.topProducer.kind === "none" ? (
              <>
                <p className="text-lg font-bold text-slate-700 dark:text-slate-200 mt-1.5">
                  None yet
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  No completions recorded
                </p>
              </>
            ) : summary.topProducer.kind === "single" ? (
              <>
                <p
                  title={summary.topProducer.member.name}
                  className="text-lg font-bold text-slate-900 dark:text-white truncate mt-1.5"
                >
                  {summary.topProducer.member.name}
                </p>
                <p className="text-[11px] text-indigo-600 dark:text-indigo-400 font-semibold mt-0.5">
                  {summary.topProducer.count} completed articles
                </p>
              </>
            ) : (
              <>
                <p
                  title={summary.topProducer.members.map((m) => m.name).join(", ")}
                  className="text-lg font-bold text-slate-900 dark:text-white mt-1.5"
                >
                  {summary.topProducer.members.length} writers tied
                </p>
                <p
                  className="text-[11px] text-indigo-600 dark:text-indigo-400 font-semibold truncate mt-0.5"
                  title={summary.topProducer.members.map((m) => m.name).join(", ")}
                >
                  {summary.topProducer.count} each:{" "}
                  {summary.topProducer.members.map((m) => m.name).join(", ")}
                </p>
              </>
            )}
          </div>
        </div>

        {summary.completedArticlesCount === 0 && (
          <div className="px-4 sm:px-5 py-2.5 bg-slate-50/80 dark:bg-slate-800/40 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            No articles have been completed in this reporting period yet. Active writers remain available for assignment below.
          </div>
        )}
      </section>

      {/* ─── Directory Toolbar ──────────────────────────────────── */}
      <SearchFilterBar>
        <div className="flex items-center justify-between gap-3 w-full lg:w-auto">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Writers
            </h2>
            <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
              {filteredAndSortedMembers.length}
            </span>
          </div>

          {/* Cards / Table Segmented Switch */}
          <div
            role="group"
            aria-label="Writer directory view"
            className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
          >
            {(["grid", "list"] as const).map((mode) => {
              const active = viewMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleViewModeChange(mode)}
                  className={`relative min-h-[34px] px-3 rounded-lg text-xs font-semibold transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                    active
                      ? "text-white"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="team-members-view-pill"
                      transition={{
                        duration: prefersReducedMotion ? 0 : 0.16,
                        ease: EASE_OUT,
                      }}
                      className="absolute inset-0 rounded-lg bg-indigo-600 shadow-2xs"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-1.5">
                    {mode === "grid" ? (
                      <>
                        <LayoutGrid className="w-3.5 h-3.5" />
                        <span>Cards</span>
                      </>
                    ) : (
                      <>
                        <TableIcon className="w-3.5 h-3.5" />
                        <span>Table</span>
                      </>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Search + Mobile Filters Button */}
        <div className="flex items-center gap-2 w-full lg:flex-1 lg:max-w-md">
          <SearchInput
            value={searchTerm}
            onChange={(val) => {
              setSearchTerm(val);
              setCurrentPage(1);
            }}
            placeholder="Search by writer, email or team lead..."
            className="flex-1"
            inputClassName="w-full h-11 sm:h-9 pl-9 pr-8 text-[16px] sm:text-xs font-medium bg-slate-50/90 dark:bg-slate-800/80 border border-slate-200/90 dark:border-slate-700/80 rounded-xl text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500 transition"
          />

          <button
            type="button"
            onClick={() => setMobileFiltersOpen(true)}
            className="sm:hidden min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>Filters</span>
            {activeFiltersCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-bold">
                {activeFiltersCount}
              </span>
            )}
          </button>
        </div>

        {/* Desktop & Tablet Filters */}
        <div className="hidden sm:flex flex-wrap items-center gap-2">
          {isAdminOrSuperAdmin && (
            <CustomSelect
              value={selectedTlId}
              onChange={(val) => {
                setSelectedTlId(val);
                setCurrentPage(1);
              }}
              options={[
                { value: "all", label: "All team leads" },
                ...availableTeamLeads.map((tl) => ({
                  value: String(tl.id),
                  label: tl.name,
                })),
              ]}
              searchable={availableTeamLeads.length > 5}
              searchPlaceholder="Search team lead..."
              className="w-44 shrink-0"
              portal={true}
            />
          )}

          <CustomSelect
            value={sortBy}
            onChange={(val) => {
              setSortBy(val);
              setCurrentPage(1);
            }}
            highlightActive={false}
            options={[
              { value: "articles_desc", label: "Most articles" },
              { value: "articles_asc", label: "Fewest articles" },
              { value: "speed_fastest", label: "Fastest turnaround" },
              { value: "daily_pace", label: "Per active day" },
              { value: "weekly_pace", label: "Per week" },
              { value: "name_asc", label: "Name (A–Z)" },
              { value: "joined_desc", label: "Newest joined" },
            ]}
            className="w-44 shrink-0"
            portal={true}
          />

          {hasSearchOrFilter && <FilterResetButton onClick={handleResetFilters} />}
        </div>
      </SearchFilterBar>

      {/* Mobile Filters Bottom Sheet */}
      <AnimatePresence>
        {mobileFiltersOpen && (
          <div className="sm:hidden fixed inset-0 z-[105] flex flex-col justify-end">
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
              onClick={() => setMobileFiltersOpen(false)}
              className="fixed inset-0 bg-slate-950/50"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Filter and sort writers"
              initial={prefersReducedMotion ? false : { y: "100%" }}
              animate={{ y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { y: "100%" }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.22, ease: EASE_OUT }}
              className="relative z-10 bg-white dark:bg-slate-900 rounded-t-2xl border-t border-slate-200 dark:border-slate-800 p-4 space-y-3 pb-[calc(1rem+env(safe-area-inset-bottom))]"
            >
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  Filters &amp; Sort
                </span>
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen(false)}
                  aria-label="Close filters"
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-2.5">
                {isAdminOrSuperAdmin && (
                  <CustomSelect
                    value={selectedTlId}
                    onChange={(val) => {
                      setSelectedTlId(val);
                      setCurrentPage(1);
                    }}
                    options={[
                      { value: "all", label: "All team leads" },
                      ...availableTeamLeads.map((tl) => ({
                        value: String(tl.id),
                        label: tl.name,
                      })),
                    ]}
                    className="w-full"
                  />
                )}
                <CustomSelect
                  value={sortBy}
                  onChange={(val) => {
                    setSortBy(val);
                    setCurrentPage(1);
                  }}
                  highlightActive={false}
                  options={[
                    { value: "articles_desc", label: "Most articles" },
                    { value: "articles_asc", label: "Fewest articles" },
                    { value: "speed_fastest", label: "Fastest turnaround" },
                    { value: "daily_pace", label: "Per active day" },
                    { value: "weekly_pace", label: "Per week" },
                    { value: "name_asc", label: "Name (A–Z)" },
                    { value: "joined_desc", label: "Newest joined" },
                  ]}
                  className="w-full"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen(false)}
                  className="flex-1 min-h-[44px] rounded-xl bg-indigo-600 text-white text-xs font-semibold"
                >
                  Apply ({filteredAndSortedMembers.length})
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ─── Directory Body (Cards or Table) ────────────────────── */}
      {filteredAndSortedMembers.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-12 text-center shadow-2xs space-y-3">
          <Users className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
            {hasSearchOrFilter
              ? "No writers match these filters"
              : "No active writers in this team"}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
            {hasSearchOrFilter
              ? "Try clearing your search or selecting a different team lead."
              : "No writers have been assigned to this scope yet."}
          </p>
          {hasSearchOrFilter && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="min-h-[38px] px-4 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-semibold cursor-pointer"
            >
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={viewMode}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0 }}
            transition={{
              duration: prefersReducedMotion ? 0 : 0.18,
              ease: EASE_OUT,
            }}
          >
            {viewMode === "grid" ? (
              <TeamMemberCards
                members={paginatedMembers}
                cohortMaxArticles={summary.cohortMaxArticles}
                sortBy={sortBy}
                onSortChange={(s) => {
                  setSortBy(s);
                  setCurrentPage(1);
                }}
                expandedIds={expandedIds}
                onToggleExpand={handleToggleExpand}
                isAdminOrSuperAdmin={isAdminOrSuperAdmin}
              />
            ) : (
              <TeamMemberTable
                members={paginatedMembers}
                cohortMaxArticles={summary.cohortMaxArticles}
                sortBy={sortBy}
                onSortChange={(s) => {
                  setSortBy(s);
                  setCurrentPage(1);
                }}
                expandedIds={expandedIds}
                onToggleExpand={handleToggleExpand}
                isAdminOrSuperAdmin={isAdminOrSuperAdmin}
              />
            )}

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mt-5 py-3 px-2 border-t border-slate-200 dark:border-slate-800 text-xs">
                <p className="font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                  Showing {(safePage - 1) * itemsPerPage + 1}–
                  {Math.min(safePage * itemsPerPage, filteredAndSortedMembers.length)} of{" "}
                  {filteredAndSortedMembers.length} writers
                </p>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="min-h-[34px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    Previous
                  </button>
                  <span className="px-2 font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                    Page {safePage} of {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="min-h-[34px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      )}
    </div>
  );
}
