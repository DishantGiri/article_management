/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState, useCallback, Suspense } from "react";
import { Search, Plus, Download, Tag, Globe, MoreHorizontal, ExternalLink, AlertTriangle, Network, Edit, Trash2, Clock, Info, X, ChevronDown, Copy, Check, GitCompare, Users, Link2 } from "lucide-react";
import dynamic from "next/dynamic";
import { toast } from "react-hot-toast";
import FormattedRemarks from "@/components/FormattedRemarks";
import DateRangePicker from "@/components/DateRangePicker";
import CustomSelect from "@/components/CustomSelect";
import PendingLinkLogsSection from "@/components/PendingLinkLogsSection";
import ConfirmDialog from "@/components/ConfirmDialog";
import LoadingScreen from "@/components/LoadingScreen";
import SearchInput from "@/components/SearchInput";
import SearchFilterBar, { FilterResetButton } from "@/components/SearchFilterBar";
import SiteShortBadge from "@/components/SiteShortBadge";

const SiteProductComparison = dynamic(() => import("@/components/SiteProductComparison"), { ssr: false });
const UserLinksView = dynamic(() => import("@/components/UserLinksView"), { ssr: false });
const AddLinkModal = dynamic(() => import("@/components/AddLinkModal"), { ssr: false });
const EditLinkModal = dynamic(() => import("@/components/EditLinkModal"), { ssr: false });
const AffiliateManageModal = dynamic(() => import("@/components/AffiliateManageModal"), { ssr: false });
const GeoManageModal = dynamic(() => import("@/components/GeoManageModal"), { ssr: false });
const LinkHistoryModal = dynamic(() => import("@/components/LinkHistoryModal"), { ssr: false });
import { useSearchParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { getCountryFlag } from "@/lib/geo-constants";
import { getActiveWorkspace } from "@/lib/workspace";
import { isResearchSite } from "@/lib/researchSiteUtils";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";

const ensureExternalUrl = (url: string | null | undefined) => {
  if (!url) return "";
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
};

interface LinkLog {
  id: string;
  allLinkIds?: string[];
  productId: string;
  affiliateName: string;
  affiliateLink: string;
  bridgePageLink?: string;
  buyLink?: string;
  linkerRemarks?: string | null;
  status: string;
  addedAt: string;
  geos: { id?: string; geo: string; affiliateLink?: string | null; affiliateName?: string | null }[];
  addedBy?: { name: string } | null;
  updatedBy?: { name: string } | null;
  product: {
    name: string;
    slug?: string | null;
    site?: { name: string };
    article?: { articleLink?: string | null } | null;
    articles?: Array<{ id: string; country?: string | null; articleLink?: string | null }>;
  };
}

const STATUS_STYLES: Record<string, string> = {
  REQUESTED: "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200/60 dark:border-blue-800/60",
  ACCEPTED: "bg-[#6D8196]/15 dark:bg-[#6D8196]/30 text-[#3D4F61] dark:text-sky-200 border border-[#6D8196]/30 dark:border-[#6D8196]/50",
  CANCELED: "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700",
  ISSUE: "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200/60 dark:border-rose-800/60",
  NEED_TO_CHECK: "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800/60",
  PRESELL_PAGE: "bg-[#6D8196]/15 dark:bg-[#6D8196]/30 text-[#3D4F61] dark:text-sky-200 border border-[#6D8196]/30 dark:border-[#6D8196]/50",
  REDIRECTED: "bg-yellow-50 dark:bg-yellow-950/60 text-yellow-800 dark:text-yellow-300 border border-yellow-200/60 dark:border-yellow-800/60",
  ALERT: "bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border border-red-200/60 dark:border-red-800/60",
};

const STATUS_LABELS: Record<string, string> = {
  REQUESTED: "Requested",
  ACCEPTED: "Accepted",
  CANCELED: "Canceled",
  ISSUE: "Issue",
  NEED_TO_CHECK: "Need check",
  PRESELL_PAGE: "Presell Page",
  REDIRECTED: "Redirected",
  ALERT: "Alert",
};

function LinksPageContent() {
  const { data: session } = useSession();
  const searchParams = useSearchParams();
  const router = useRouter();
  const urlProductId = searchParams.get("productId");
  const urlSearch = searchParams.get("search");
  const urlStatus = searchParams.get("status");
  const urlTab = searchParams.get("tab");
  const urlExact = searchParams.get("exact") === "true" || searchParams.get("exact") === "1";

  const [activeMainTab, setActiveMainTab] = useState<"links" | "by-user" | "compare">(
    urlTab === "compare" ? "compare" : urlTab === "by-user" ? "by-user" : "links"
  );
  const [links, setLinks] = useState<LinkLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(urlSearch || "");
  const [debouncedSearch, setDebouncedSearch] = useState(urlSearch || "");
  const [isExact, setIsExact] = useState(urlExact);
  const [statusFilter, setStatusFilter] = useState(urlStatus || "");
  const [showOnlyDeadLinks, setShowOnlyDeadLinks] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });
  const [metaCounts, setMetaCounts] = useState({
    total: 0,
    flagged: 0,
    pending: 0,
    accepted: 0,
    missingBridge: 0,
    uniqueAdders: 0,
  });
  const [uniqueAdders, setUniqueAdders] = useState<Array<{ id: string; name: string }>>([]);
  const [byUserRefreshTrigger, setByUserRefreshTrigger] = useState(0);
  const [metaLoaded, setMetaLoaded] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [isAddLinkOpen, setIsAddLinkOpen] = useState(false);
  const [isAffiliateModalOpen, setIsAffiliateModalOpen] = useState(false);
  const [isGeoModalOpen, setIsGeoModalOpen] = useState(false);
  const [editingLink, setEditingLink] = useState<any>(null);
  const [historyLinkLog, setHistoryLinkLog] = useState<any>(null);
  const [viewingRemarks, setViewingRemarks] = useState<{ remarks: string; date?: string; productName?: string } | null>(null);
  const [unlinkedProducts, setUnlinkedProducts] = useState<any[]>([]);
  const [preselectedProductId, setPreselectedProductId] = useState<string | null>(urlProductId || null);
  const [currentUserRole, setCurrentUserRole] = useState("");
  const itemsPerPage = 10;

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [expandedGeos, setExpandedGeos] = useState<Record<string, boolean>>({});
  const [selectedRowGeos, setSelectedRowGeos] = useState<Record<string, string>>({});

  const handleCopy = (text: string, key: string, label: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    toast.success(`Copied ${label}!`);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const toggleExpandGeos = (linkId: string) => {
    setExpandedGeos((prev) => ({ ...prev, [linkId]: !prev[linkId] }));
  };

  // Confirm dialog state
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<(() => void) | null>(null);
  const [confirmMsg, setConfirmMsg] = useState("");

  const openConfirm = (message: string, action: () => void) => {
    setConfirmMsg(message);
    setConfirmAction(() => action);
    setConfirmOpen(true);
  };

  useEffect(() => {
    if (urlProductId) {
      setPreselectedProductId(urlProductId);
      setIsAddLinkOpen(true);
    }
  }, [urlProductId]);

  // Sync search and status filter when searchParams changes (e.g. from notification click)
  useEffect(() => {
    const s = searchParams.get("search");
    const st = searchParams.get("status");
    const t = searchParams.get("tab");
    const exact = searchParams.get("exact") === "true" || searchParams.get("exact") === "1";
    if (t === "compare") {
      setActiveMainTab("compare");
    } else if (t === "by-user") {
      setActiveMainTab("by-user");
    } else if (t === "links") {
      setActiveMainTab("links");
    }
    if (s !== null) {
      setSearch(s);
      setDebouncedSearch(s);
      setIsExact(exact);
      setStatusFilter(st || "");
      setUserFilter("");
      setShowOnlyDeadLinks(false);
      setStartDate("");
      setEndDate("");
      setCurrentPage(1);
    } else {
      setIsExact(false);
      if (st !== null) {
        setStatusFilter(st);
        setCurrentPage(1);
      }
    }
  }, [searchParams]);

  const handleExportCSV = async () => {
    if (exportingCsv) return;
    setExportingCsv(true);
    const toastId = toast.loading("Preparing CSV export...");
    try {
      const params = new URLSearchParams({ export: "true" });
      if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
      if (isExact) params.set("exact", "true");
      if (statusFilter) params.set("status", statusFilter);
      if (userFilter) params.set("addedById", userFilter);
      if (showOnlyDeadLinks) params.set("deadOnly", "true");
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);

      const res = await fetch(`/api/links?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to export links");
      const rowsData: LinkLog[] = await res.json();

      const headers = ["ID", "Product", "Site", "Article Link", "Bridge Page", "Affiliate Name", "Affiliate Link", "Geos", "Status", "Added By", "Date", "Remarks"];
      const rows = (Array.isArray(rowsData) ? rowsData : []).map((l) => [
        l.id.toString(),
        l.product.name,
        l.product.site?.name || "",
        l.product.article?.articleLink || "",
        l.bridgePageLink || "",
        l.affiliateName,
        l.affiliateLink,
        (l.geos || []).map((g) => g.geo).join("; "),
        l.status,
        l.addedBy?.name || "No Linker",
        new Date(l.addedAt).toLocaleDateString(),
        l.linkerRemarks || "",
      ]);

      const csvContent = [
        headers.join(","),
        ...rows.map((row) => row.map((val) => `"${(val || "").replace(/"/g, '""')}"`).join(",")),
      ].join("\n");

      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `links_export_${new Date().toISOString().slice(0, 10)}.csv`);
      link.style.visibility = "hidden";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast.success(`Exported ${rows.length} links!`, { id: toastId });
    } catch (err: any) {
      toast.error(err?.message || "Failed to export CSV", { id: toastId });
    } finally {
      setExportingCsv(false);
    }
  };

  const handleDeleteLink = async (linkId: string, allIds?: string[]) => {
    openConfirm(
      "Are you sure you want to delete this link log? This action cannot be undone.",
      async () => {
        const uId = session?.user?.id || "";
        try {
          const idsToDelete = allIds && allIds.length > 0 ? allIds : [linkId];
          await Promise.all(
            idsToDelete.map((id) =>
              fetch(`/api/links/${id}?callerId=${uId}`, {
                method: "DELETE",
              }).then(async (res) => {
                if (!res.ok) throw new Error((await res.json()).error || "Failed to delete link");
              })
            )
          );
          toast.success("Link deleted successfully!");
          refreshLinksData(false);
        } catch (err: any) {
          toast.error(err.message || "Failed to delete link");
        }
      }
    );
  };

  const [stats, setStats] = useState<any>(null);
  const [userFilter, setUserFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  // Debounce search input cleanly
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  const fetchAuxData = useCallback(async () => {
    if (!session?.user?.id) return;
    const uId = session.user.id;
    const uRole = getActiveWorkspace(session.user.role, (session.user as any)?.roles);
    setCurrentUserRole(uRole);

    try {
      const [dashboardData, productsData] = await Promise.all([
        fetch(`/api/dashboard?userId=${uId}`).then((r) => (r.ok ? r.json() : null)),
        fetch(`/api/products?userId=${uId}&unlinked=true&slim=true`).then((r) => (r.ok ? r.json() : [])),
      ]);
      setStats(dashboardData);
      const prods = Array.isArray(productsData) ? productsData : (productsData?.products || []);
      const unlinked = prods.filter(
        (p: any) => (!p.linkLogs || p.linkLogs.length === 0) && p.site && !isResearchSite(p.site.name)
      );
      setUnlinkedProducts(unlinked);
    } catch (err) {
      console.error("Failed to load links aux data:", err);
    }
  }, [session?.user?.id, session?.user?.role]);

  const fetchPaginatedLinks = useCallback(
    async (options?: { showLoading?: boolean; forceMeta?: boolean }) => {
      if (!session?.user?.id) return;
      const showLoading = options?.showLoading ?? true;
      const includeMeta = options?.forceMeta || !metaLoaded;
      if (showLoading) setLoading(true);

      try {
        const params = new URLSearchParams({
          page: String(currentPage),
          limit: String(itemsPerPage),
          paginated: "true",
        });
        if (includeMeta) params.set("includeMeta", "true");
        if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
        if (isExact) params.set("exact", "true");
        if (statusFilter) params.set("status", statusFilter);
        if (userFilter) params.set("addedById", userFilter);
        if (showOnlyDeadLinks) params.set("deadOnly", "true");
        if (startDate) params.set("startDate", startDate);
        if (endDate) params.set("endDate", endDate);

        const res = await fetch(`/api/links?${params.toString()}`);
        if (!res.ok) throw new Error("Failed to load links");
        const data = await res.json();

        setLinks(Array.isArray(data.items) ? data.items : []);
        if (data.pagination) {
          setPagination(data.pagination);
        }
        if (data.meta) {
          if (data.meta.counts) setMetaCounts(data.meta.counts);
          if (Array.isArray(data.meta.adders)) setUniqueAdders(data.meta.adders);
          setMetaLoaded(true);
        }
      } catch (err) {
        console.error("Failed to fetch paginated links:", err);
      } finally {
        if (showLoading) setLoading(false);
      }
    },
    [
      session?.user?.id,
      currentPage,
      itemsPerPage,
      metaLoaded,
      debouncedSearch,
      isExact,
      statusFilter,
      userFilter,
      showOnlyDeadLinks,
      startDate,
      endDate,
    ]
  );

  const refreshLinksData = useCallback(
    (showLoading = false) => {
      fetchPaginatedLinks({ showLoading, forceMeta: true });
      fetchAuxData();
      setByUserRefreshTrigger((n) => n + 1);
    },
    [fetchPaginatedLinks, fetchAuxData]
  );

  // Initial load of dashboard stats & unlinked products
  useEffect(() => {
    fetchAuxData();
  }, [fetchAuxData]);

  // Fetch paginated links whenever page or filters change
  useEffect(() => {
    fetchPaginatedLinks({ showLoading: true });
  }, [fetchPaginatedLinks]);

  // Open Edit modal directly if editLinkId is passed in URL
  useEffect(() => {
    const editIdParam = searchParams.get("editLinkId");
    if (!editIdParam || !session?.user?.id) return;
    fetch(`/api/links/${encodeURIComponent(editIdParam)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((matched) => {
        if (matched && matched.id) {
          setEditingLink(matched);
        }
      })
      .catch(() => {});
  }, [searchParams, session?.user?.id]);

  useEffect(() => {
    const handleWorkspaceChanged = (e: any) => {
      if (e.detail?.role) {
        setCurrentUserRole(e.detail.role.toUpperCase());
        setMetaLoaded(false);
        refreshLinksData(false);
      }
    };
    window.addEventListener("workspace-changed", handleWorkspaceChanged);
    return () => window.removeEventListener("workspace-changed", handleWorkspaceChanged);
  }, [refreshLinksData]);

  useRealtimeSync(() => {
    refreshLinksData(false);
  });

  const activeFiltersCount = [
    Boolean(search),
    Boolean(statusFilter),
    Boolean(userFilter),
    Boolean(startDate || endDate),
    Boolean(showOnlyDeadLinks),
  ].filter(Boolean).length;

  const handleResetFilters = () => {
    setSearch("");
    setDebouncedSearch("");
    setStatusFilter("");
    setUserFilter("");
    setStartDate("");
    setEndDate("");
    setShowOnlyDeadLinks(false);
    setCurrentPage(1);
  };

  const {
    total: allLinksCount,
    missingBridge: missingBridgeCount,
    flagged: flaggedLinksCount,
    pending: pendingRequestsCount,
    accepted: acceptedLinksCount,
    uniqueAdders: uniqueAddersCount,
  } = metaCounts;

  const totalPages = pagination.totalPages || 1;
  const totalFilteredCount = pagination.total || 0;
  const paginated = links;

  const renderPagination = () => {
    if (totalPages <= 1) return null;

    const pageSize = 5;
    const currentBlock = Math.floor((currentPage - 1) / pageSize);
    const startPage = currentBlock * pageSize + 1;
    const endPage = Math.min(totalPages, startPage + pageSize - 1);

    const pages = [];
    for (let i = startPage; i <= endPage; i++) {
      pages.push(i);
    }

    return (
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mt-4 py-3 px-2 border-t border-slate-100">
        <p className="text-xs font-semibold text-slate-400">
          Showing {totalFilteredCount === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1}-{Math.min(currentPage * itemsPerPage, totalFilteredCount)} of {totalFilteredCount}
        </p>
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            onClick={() => setCurrentPage(1)}
            disabled={currentPage === 1}
            className="px-2.5 h-7 flex items-center justify-center rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-500 hover:bg-slate-50 hover:text-slate-700 disabled:opacity-40 disabled:hover:bg-white transition cursor-pointer"
            title="First Page"
          >
            First
          </button>
          <button
            onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
            disabled={currentPage === 1}
            className="w-7 h-7 flex items-center justify-center rounded-lg bg-white border border-slate-200 text-slate-400 hover:bg-slate-50 hover:text-slate-600 disabled:opacity-40 disabled:hover:bg-white transition cursor-pointer"
            title="Previous Page"
          >
            &lt;
          </button>

          {startPage > 1 && (
            <button
              onClick={() => setCurrentPage(startPage - 1)}
              className="text-xs font-bold text-slate-400 hover:text-[#6D8196] px-1 cursor-pointer"
              title="Previous 5 Pages"
            >
              ...
            </button>
          )}

          {pages.map(p => (
            <button
              key={p}
              onClick={() => setCurrentPage(p)}
              className={`w-7 h-7 flex items-center justify-center rounded-lg text-xs font-bold transition-all cursor-pointer ${currentPage === p
                  ? "bg-[#6D8196] text-white border border-[#6D8196] shadow-xs"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
            >
              {p}
            </button>
          ))}

          {endPage < totalPages && (
            <button
              onClick={() => setCurrentPage(endPage + 1)}
              className="text-xs font-bold text-slate-400 hover:text-[#6D8196] px-1 cursor-pointer"
              title="Next 5 Pages"
            >
              ...
            </button>
          )}

          <button
            onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
            disabled={currentPage === totalPages || totalPages === 0}
            className="w-7 h-7 flex items-center justify-center rounded-lg bg-white border border-slate-200 text-slate-400 hover:bg-slate-50 hover:text-slate-600 disabled:opacity-40 disabled:hover:bg-white transition cursor-pointer"
            title="Next Page"
          >
            &gt;
          </button>
          <button
            onClick={() => setCurrentPage(totalPages)}
            disabled={currentPage === totalPages || totalPages === 0}
            className="px-2.5 h-7 flex items-center justify-center rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-500 hover:bg-slate-50 hover:text-slate-700 disabled:opacity-40 disabled:hover:bg-white transition cursor-pointer"
            title="Last Page"
          >
            Last
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto min-h-screen bg-[#FAF9F5] text-[#4A4A4A]" suppressHydrationWarning>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-[#4A4A4A] tracking-tight">
            {activeMainTab === "compare"
              ? "Product Comparison"
              : activeMainTab === "by-user"
              ? "Links by User"
              : "Link Logs"}
          </h1>
          <p className="text-[#737373] text-sm mt-0.5 font-medium">
            {activeMainTab === "compare"
              ? "Cross-site product comparison & synchronization"
              : activeMainTab === "by-user"
              ? `Grouped link configurations across ${uniqueAddersCount || uniqueAdders.length} active users`
              : `${allLinksCount} link entries`}
          </p>
        </div>
        {activeMainTab === "links" && (
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {(currentUserRole === "SUPER_ADMIN" || currentUserRole === "ADMIN" || currentUserRole === "LINKER") && (
              <>
                <button
                  onClick={() => setIsGeoModalOpen(true)}
                  className="px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#4A4A4A] dark:text-slate-200 rounded-lg text-sm font-semibold hover:bg-[#FAF9F5] dark:hover:bg-slate-750 shadow-xs transition flex items-center gap-2 cursor-pointer"
                >
                  <Globe className="w-4 h-4 text-[#6D8196] dark:text-sky-400" />
                  GEOs
                </button>
                <button
                  onClick={() => setIsAffiliateModalOpen(true)}
                  className="px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#4A4A4A] dark:text-slate-200 rounded-lg text-sm font-semibold hover:bg-[#FAF9F5] dark:hover:bg-slate-750 shadow-xs transition flex items-center gap-2 cursor-pointer"
                >
                  <Tag className="w-4 h-4 text-[#6D8196] dark:text-sky-400" />
                  Affiliates
                </button>
                <button
                  onClick={() => setIsAddLinkOpen(true)}
                  className="px-4 py-2 bg-[#6D8196] hover:bg-[#5A6D81] text-white rounded-lg text-sm font-semibold shadow-xs transition flex items-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Add Link
                </button>
              </>
            )}
            <button
              onClick={handleExportCSV}
              className="px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-750 shadow-sm transition flex items-center gap-2 cursor-pointer">
              <Download className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              Export
            </button>
          </div>
        )}
      </div>

      {/* Metric Cards Row */}
      {activeMainTab === "links" && stats && (currentUserRole === "SUPER_ADMIN" || currentUserRole === "ADMIN" || currentUserRole === "TEAM_LEAD" || currentUserRole === "LINKER") && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <div
            onClick={() => {
              setStatusFilter("");
              setShowOnlyDeadLinks(false);
              setCurrentPage(1);
            }}
            className={`bg-white dark:bg-slate-900 rounded-xl p-5 shadow-sm flex flex-col justify-between h-32 cursor-pointer transition-all border ${!statusFilter && !showOnlyDeadLinks
                ? "border-indigo-500 ring-1 ring-indigo-500 bg-indigo-50/5 dark:bg-indigo-950/20"
                : "border-slate-200/60 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-600"
              }`}
          >
            <div className="w-8 h-8 rounded-full bg-purple-50 dark:bg-purple-950/60 flex items-center justify-center text-purple-500 dark:text-purple-400 mb-2">
              <Network className="w-4 h-4" />
            </div>
            <div>
              <p className="text-3xl font-bold text-slate-800 dark:text-white">{stats.linkStats?.affiliateNetworks || 0}</p>
              <p className="text-[11px] font-semibold text-slate-400 dark:text-slate-400 uppercase tracking-wider mt-1">Affiliate Networks</p>
            </div>
          </div>

          <div
            onClick={() => {
              setStatusFilter("");
              setShowOnlyDeadLinks(true);
              setCurrentPage(1);
            }}
            className={`bg-white dark:bg-slate-900 rounded-xl p-5 shadow-sm flex flex-col justify-between h-32 relative cursor-pointer transition-all border ${showOnlyDeadLinks
                ? "border-rose-500 ring-1 ring-rose-500 bg-rose-50/5 dark:bg-rose-950/20"
                : "border-slate-200/60 dark:border-slate-800 hover:border-rose-300 dark:hover:border-rose-600"
              }`}
          >
            <div className="flex items-center justify-between mb-2">
              <div className="w-8 h-8 rounded-full bg-rose-50 dark:bg-rose-950/60 flex items-center justify-center text-rose-500 dark:text-rose-400">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60 px-2 py-0.5 rounded-full flex items-center gap-1">↓ 2</span>
            </div>
            <div>
              <p className="text-3xl font-bold text-slate-800 dark:text-white">{stats.linkStats?.deadLinks || 0}</p>
              <p className="text-[11px] font-semibold text-slate-400 dark:text-slate-400 uppercase tracking-wider mt-1">Dead Links</p>
            </div>
          </div>

          <div
            onClick={() => {
              setStatusFilter("ISSUE");
              setShowOnlyDeadLinks(false);
              setCurrentPage(1);
            }}
            className={`bg-white dark:bg-slate-900 rounded-xl p-5 shadow-sm flex flex-col justify-between h-32 cursor-pointer transition-all border ${statusFilter === "ISSUE" && !showOnlyDeadLinks
                ? "border-amber-500 ring-1 ring-amber-500 bg-amber-50/5 dark:bg-amber-950/20"
                : "border-slate-200/60 dark:border-slate-800 hover:border-amber-300 dark:hover:border-amber-600"
              }`}
          >
            <div className="w-8 h-8 rounded-full bg-amber-50 dark:bg-amber-950/60 flex items-center justify-center text-amber-500 dark:text-amber-400 mb-2">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <p className="text-3xl font-bold text-slate-800 dark:text-white">{stats.linkStats?.issueLinks || 0}</p>
              <p className="text-[11px] font-semibold text-slate-400 dark:text-slate-400 uppercase tracking-wider mt-1">Issue Links</p>
            </div>
          </div>
        </div>
      )}

      {/* Alert Banner */}
      {activeMainTab === "links" && missingBridgeCount > 0 && (!statusFilter || statusFilter === "REQUESTED") && (
        <div className="mb-6 bg-amber-50/50 border border-amber-200 rounded-xl p-4 flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-500 flex-shrink-0" />
          <p className="text-sm font-medium text-amber-700">
            <strong className="font-bold">{missingBridgeCount} links have missing bridge pages.</strong> Bridge page is required before a link can be marked as <strong className="font-bold">Accepted</strong>.
          </p>
        </div>
      )}

      {/* Tabs Selector for Links */}
      <div className="flex border-b border-[#CBCBCB]/60 dark:border-slate-800 mb-6 gap-1 sm:gap-2 overflow-x-auto no-scrollbar scroll-smooth">
        <button
          onClick={() => { setActiveMainTab("links"); setStatusFilter(""); setShowOnlyDeadLinks(false); setCurrentPage(1); router.replace("/links"); }}
          className={`px-3 sm:px-4 py-2 text-sm font-semibold border-b-2 transition-all flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap ${activeMainTab === "links" && !statusFilter && !showOnlyDeadLinks
              ? "border-[#6D8196] text-[#6D8196] dark:border-sky-400 dark:text-sky-400 font-bold"
              : "border-transparent text-slate-500 dark:text-slate-400 hover:text-[#4A4A4A] dark:hover:text-slate-200"
            }`}
        >
          <span>All Links</span>
          <span className={`px-1.5 py-0.5 text-[10px] font-bold rounded-full ${activeMainTab === "links" && !statusFilter && !showOnlyDeadLinks ? "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200" : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
            }`}>
            {allLinksCount}
          </span>
        </button>
        <button
          onClick={() => { setActiveMainTab("links"); setStatusFilter("ISSUE"); setShowOnlyDeadLinks(false); setCurrentPage(1); router.replace("/links?status=ISSUE"); }}
          className={`px-3 sm:px-4 py-2 text-sm font-semibold border-b-2 transition-all flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap ${activeMainTab === "links" && statusFilter === "ISSUE"
              ? "border-rose-500 text-rose-600 dark:text-rose-400 font-bold"
              : "border-transparent text-slate-500 dark:text-slate-400 hover:text-[#4A4A4A] dark:hover:text-slate-200"
            }`}
        >
          <span>Flagged Links</span>
          {flaggedLinksCount > 0 && (
            <span className="px-1.5 py-0.5 text-[10px] font-bold bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 rounded-full">
              {flaggedLinksCount}
            </span>
          )}
        </button>
        <button
          onClick={() => { setActiveMainTab("links"); setStatusFilter("REQUESTED"); setShowOnlyDeadLinks(false); setCurrentPage(1); router.replace("/links?status=REQUESTED"); }}
          className={`px-3 sm:px-4 py-2 text-sm font-semibold border-b-2 transition-all flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap ${activeMainTab === "links" && statusFilter === "REQUESTED"
              ? "border-[#6D8196] text-[#6D8196] dark:border-sky-400 dark:text-sky-400 font-bold"
              : "border-transparent text-slate-500 dark:text-slate-400 hover:text-[#4A4A4A] dark:hover:text-slate-200"
            }`}
        >
          <span>Pending Requests</span>
          {pendingRequestsCount > 0 && (
            <span className={`px-1.5 py-0.5 text-[10px] font-bold rounded-full ${activeMainTab === "links" && statusFilter === "REQUESTED" ? "bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300" : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
              }`}>
              {pendingRequestsCount}
            </span>
          )}
        </button>
        <button
          onClick={() => { setActiveMainTab("links"); setStatusFilter("ACCEPTED"); setShowOnlyDeadLinks(false); setCurrentPage(1); router.replace("/links?status=ACCEPTED"); }}
          className={`px-3 sm:px-4 py-2 text-sm font-semibold border-b-2 transition-all flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap ${activeMainTab === "links" && statusFilter === "ACCEPTED"
              ? "border-[#6D8196] text-[#6D8196] dark:border-sky-400 dark:text-sky-400 font-bold"
              : "border-transparent text-slate-500 dark:text-slate-400 hover:text-[#4A4A4A] dark:hover:text-slate-200"
            }`}
        >
          <span>Accepted Links</span>
          {acceptedLinksCount > 0 && (
            <span className={`px-1.5 py-0.5 text-[10px] font-bold rounded-full ${activeMainTab === "links" && statusFilter === "ACCEPTED" ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300" : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
              }`}>
              {acceptedLinksCount}
            </span>
          )}
        </button>
        <button
          onClick={() => {
            setActiveMainTab("by-user");
            router.replace("/links?tab=by-user");
          }}
          className={`px-3 sm:px-4 py-2 text-sm font-semibold border-b-2 transition-all flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap ${
            activeMainTab === "by-user"
              ? "border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400 font-bold"
              : "border-transparent text-slate-500 dark:text-slate-400 hover:text-[#4A4A4A] dark:hover:text-slate-200"
          }`}
        >
          <Users className="w-4 h-4 text-blue-500" />
          <span>By User</span>
          <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
            {uniqueAddersCount || uniqueAdders.length}
          </span>
        </button>
        <button
          onClick={() => {
            setActiveMainTab("compare");
            router.replace("/links?tab=compare");
          }}
          className={`px-3 sm:px-4 py-2 text-sm font-semibold border-b-2 transition-all flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap ${
            activeMainTab === "compare"
              ? "border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400 font-bold"
              : "border-transparent text-slate-500 dark:text-slate-400 hover:text-[#4A4A4A] dark:hover:text-slate-200"
          }`}
        >
          <GitCompare className="w-4 h-4 text-indigo-500" />
          <span>Compare</span>
          <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
            Cross-Site
          </span>
        </button>
      </div>

      {activeMainTab === "compare" ? (
        <SiteProductComparison currentUserRole={currentUserRole} />
      ) : activeMainTab === "by-user" ? (
        <UserLinksView
          onEditLink={(link) => setEditingLink(link)}
          onViewHistory={(link) => setHistoryLinkLog(link)}
          onViewRemarks={(data) => setViewingRemarks(data)}
          currentUserRole={currentUserRole}
          refreshTrigger={byUserRefreshTrigger}
        />
      ) : (
        <>
      {/* Unlinked Products Section (Only on All Links or Pending Requests tabs) */}
      {(!statusFilter || statusFilter === "REQUESTED") && !showOnlyDeadLinks && (
        <PendingLinkLogsSection
          products={unlinkedProducts}
          onAddLink={
            currentUserRole === "LINKER" || currentUserRole === "ADMIN" || currentUserRole === "SUPER_ADMIN"
              ? (productId) => {
                setPreselectedProductId(productId);
                setIsAddLinkOpen(true);
              }
              : undefined
          }
        />
      )}

      {/* ─── ALREADY ADDED PRODUCT LINKS HEADING ────────────────── */}
      <div className="mb-4 bg-white dark:bg-slate-900 border border-[#CBCBCB]/70 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-500/20 dark:border-emerald-800/50 shadow-xs shrink-0">
              <Link2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <h3 className="text-base font-bold text-[#4A4A4A] dark:text-slate-100 tracking-tight">
                  Already Added Product Links
                </h3>
                <span className="px-2.5 py-0.5 text-xs font-extrabold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 rounded-full shrink-0">
                  {totalFilteredCount} {totalFilteredCount === 1 ? "Link Entry" : "Link Entries"}
                </span>
              </div>
              <p className="text-xs text-[#737373] dark:text-slate-400 font-medium mt-0.5">
                Configured product links, affiliate networks, bridge URLs, and geo destinations
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Filters Bar */}
      <SearchFilterBar className="mb-6">
        <div className="flex flex-1 flex-wrap items-center gap-2.5 min-w-0">
          {/* Search */}
          <SearchInput
            value={search}
            onChange={(val) => { setSearch(val); setIsExact(false); setShowOnlyDeadLinks(false); setCurrentPage(1); }}
            onClear={() => { setSearch(""); setDebouncedSearch(""); setIsExact(false); router.replace("/links"); setCurrentPage(1); }}
            placeholder="Search link logs, products, networks..."
            className="w-full sm:flex-1 sm:min-w-[220px] sm:max-w-sm"
          />

          {isExact && search && (
            <div className="h-9 flex items-center gap-1.5 px-3 bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800 rounded-xl text-xs font-semibold shrink-0 shadow-2xs">
              <span>Exact Product Match</span>
              <button
                type="button"
                onClick={() => { setIsExact(false); router.replace(`/links?search=${encodeURIComponent(search)}`); }}
                className="text-teal-600 hover:text-teal-900 dark:hover:text-teal-100 text-[11px] underline ml-1 cursor-pointer"
              >
                Show all related
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Status Filter */}
          <CustomSelect
            value={statusFilter}
            onChange={(val) => { setStatusFilter(val); setShowOnlyDeadLinks(false); setCurrentPage(1); }}
            options={[
              { value: "", label: "All Statuses" },
              ...Object.keys(STATUS_LABELS).map((k) => ({ value: k, label: STATUS_LABELS[k] })),
            ]}
            placeholder="All Statuses"
            className="w-full min-[420px]:w-44 shrink-0"
          />

          {/* User Filter */}
          <CustomSelect
            value={userFilter}
            onChange={(val) => { setUserFilter(val); setCurrentPage(1); }}
            options={[
              { value: "", label: "All Users" },
              ...uniqueAdders.map((u) => ({ value: u.id, label: u.name })),
            ]}
            placeholder="All Users"
            className="w-full min-[420px]:w-44 shrink-0"
          />

          {/* Date Range Picker */}
          <DateRangePicker
            startDate={startDate}
            endDate={endDate}
            onChange={(start, end) => {
              setStartDate(start);
              setEndDate(end);
              setCurrentPage(1);
            }}
            placeholder="Select Date Range"
            align="right"
            disableFutureDates={true}
            className="w-full sm:w-auto"
          />

          {/* Reset Filters Action */}
          {activeFiltersCount > 0 && (
            <FilterResetButton onClick={handleResetFilters} activeCount={activeFiltersCount} />
          )}
        </div>
      </SearchFilterBar>

      {/* Table Content */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-12">
            <LoadingScreen
              message="Loading affiliate links..."
              subtext="Fetching tracked networks, bridge URLs, and geo destinations"
              size="md"
            />
          </div>
        ) : totalFilteredCount === 0 ? (
          <div className="p-16 text-center">
            <p className="text-slate-500 dark:text-slate-400 font-medium">No links found</p>
          </div>
        ) : (
          <>
            {/* Mobile & Tablet Card View (< 1024px) */}
            <div className="lg:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {paginated.map((l) => {
                const statusStyle = STATUS_STYLES[l.status] || STATUS_STYLES.REQUESTED;
                const statusLabel = STATUS_LABELS[l.status] || l.status;
                const isNotificationMatch = Boolean(
                  search &&
                    (l.product?.name?.toLowerCase().trim() === search.toLowerCase().trim() ||
                      l.product?.slug?.toLowerCase().trim() === search.toLowerCase().trim() ||
                      l.affiliateName?.toLowerCase().trim() === search.toLowerCase().trim())
                );
                const linkedArts = (l.product.articles || []).filter((a) => Boolean(a.articleLink));
                const singleArticleUrl = linkedArts[0]?.articleLink || l.product.article?.articleLink;
                const selectedGeo = selectedRowGeos[l.productId] || "";
                const selectedGeoItem = (l.geos || []).find((g: any) => g.geo === selectedGeo);
                const activeAffiliateName = selectedGeoItem
                  ? selectedGeoItem.affiliateName || l.affiliateName || "-"
                  : l.affiliateName || l.geos?.[0]?.affiliateName || "-";
                const activeAffiliateLink = selectedGeoItem
                  ? selectedGeoItem.affiliateLink || l.affiliateLink || ""
                  : l.affiliateLink || l.geos?.[0]?.affiliateLink || "";
                const geos = l.geos || [];

                return (
                  <div
                    key={l.id}
                    className={`p-4 space-y-3 ${
                      isNotificationMatch ? "bg-amber-50/30 dark:bg-amber-950/30" : ""
                    }`}
                  >
                    {/* Header: Product, Site Short Badge, Status */}
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[14px] font-semibold text-slate-800 dark:text-slate-100 break-words">
                            {l.product.name}
                          </span>
                          <SiteShortBadge siteName={l.product.site?.name} />
                          {l.status === "ISSUE" && (
                            <button
                              type="button"
                              onClick={() => setEditingLink(l)}
                              className="inline-flex items-center text-rose-500 hover:text-rose-700 cursor-pointer animate-pulse"
                              title="Flagged Link Issue - Click to resolve"
                            >
                              <AlertTriangle className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500 block truncate mt-0.5">
                          /{l.product.slug || l.product.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")}
                        </span>
                      </div>
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${statusStyle}`}>
                        {statusLabel}
                      </span>
                    </div>

                    {/* Links & Affiliate Row */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs bg-slate-50/80 dark:bg-slate-800/40 rounded-xl p-2.5 border border-slate-100 dark:border-slate-800">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                          Article
                        </span>
                        {linkedArts.length > 1 ? (
                          <div className="flex flex-wrap gap-1.5 mt-0.5">
                            {linkedArts.map((a) => (
                              <a
                                key={a.id}
                                href={ensureExternalUrl(a.articleLink!)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6D8196] dark:text-sky-400"
                              >
                                <ExternalLink className="w-3 h-3" />
                                {a.country ? a.country.toUpperCase() : "Article"}
                              </a>
                            ))}
                          </div>
                        ) : singleArticleUrl ? (
                          <a
                            href={ensureExternalUrl(singleArticleUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#6D8196] dark:text-sky-400 mt-0.5"
                          >
                            <ExternalLink className="w-3 h-3" />
                            Article
                          </a>
                        ) : (
                          <span className="text-[12px] text-slate-400 mt-0.5 block">--</span>
                        )}
                      </div>

                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                          Bridge Page
                        </span>
                        {l.bridgePageLink ? (
                          <a
                            href={ensureExternalUrl(l.bridgePageLink)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#6D8196] dark:text-sky-400 mt-0.5"
                          >
                            <ExternalLink className="w-3 h-3" />
                            Link
                          </a>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-rose-500 mt-0.5">
                            <AlertTriangle className="w-3 h-3" />
                            Missing
                          </span>
                        )}
                      </div>

                      <div className="col-span-2 sm:col-span-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                          Affiliate
                        </span>
                        <span className="text-[12px] font-semibold text-slate-700 dark:text-slate-200 mt-0.5 block truncate">
                          {activeAffiliateName}
                        </span>
                      </div>
                    </div>

                    {/* Geo Badges & URL */}
                    {geos.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap gap-1 items-center">
                          {geos.map((g: any) => {
                            const isSelected = selectedGeo === g.geo;
                            const flag = getCountryFlag(g.geo);
                            return (
                              <button
                                key={g.geo}
                                type="button"
                                onClick={() =>
                                  setSelectedRowGeos((prev) => ({
                                    ...prev,
                                    [l.productId]: prev[l.productId] === g.geo ? "" : g.geo,
                                  }))
                                }
                                className={`px-2 py-1 rounded text-[10px] font-bold uppercase transition-all flex items-center gap-1 cursor-pointer border ${
                                  isSelected
                                    ? "bg-[#3D4F61] dark:bg-sky-600 text-white border-[#3D4F61] dark:border-sky-500 font-extrabold"
                                    : "bg-[#FAF9F5] dark:bg-slate-800 text-[#4A4A4A] dark:text-slate-200 border-[#CBCBCB] dark:border-slate-700"
                                }`}
                              >
                                <span className="text-[11px] leading-none">{flag}</span>
                                <span>{g.geo}</span>
                              </button>
                            );
                          })}
                        </div>

                        {activeAffiliateLink && (
                          <div className="flex items-center gap-1.5 bg-[#FAF9F5] dark:bg-slate-800 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700">
                            <a
                              href={ensureExternalUrl(activeAffiliateLink)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs font-mono text-[#6D8196] dark:text-sky-400 hover:underline truncate flex-1"
                            >
                              {activeAffiliateLink.replace(/^https?:\/\/(www\.)?/, "")}
                            </a>
                            <button
                              type="button"
                              onClick={() =>
                                handleCopy(
                                  activeAffiliateLink,
                                  `aff-mob-${l.id}-${selectedGeo || "all"}`,
                                  `${selectedGeo ? `${selectedGeo} ` : ""}affiliate link`
                                )
                              }
                              className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 cursor-pointer shrink-0"
                              title="Copy affiliate link"
                            >
                              {copiedKey === `aff-mob-${l.id}-${selectedGeo || "all"}` ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Meta & Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span>
                          Added: <strong className="text-slate-700 dark:text-slate-200">{l.addedBy?.name || "No Linker"}</strong>
                        </span>
                        {l.updatedBy?.name && (
                          <span>
                            · Mod: <strong className="text-slate-700 dark:text-slate-200">{l.updatedBy.name}</strong>
                          </span>
                        )}
                        <span>
                          · {new Date(l.addedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setHistoryLinkLog(l)}
                          className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 inline-flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          <Clock className="w-3.5 h-3.5 text-slate-500" />
                          Details
                        </button>
                        {l.linkerRemarks && (
                          <button
                            type="button"
                            onClick={() =>
                              setViewingRemarks({
                                remarks: l.linkerRemarks || "",
                                date: l.addedAt,
                                productName: l.product?.name,
                              })
                            }
                            className="min-h-[36px] px-2.5 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-300 cursor-pointer"
                          >
                            <Info className="w-3.5 h-3.5" />
                            Remarks
                          </button>
                        )}
                        {(currentUserRole === "SUPER_ADMIN" || currentUserRole === "ADMIN" || currentUserRole === "LINKER") && (
                          <>
                            <button
                              type="button"
                              onClick={() => setEditingLink(l)}
                              className="min-h-[36px] px-2.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300 cursor-pointer"
                            >
                              <Edit className="w-3.5 h-3.5" />
                              {l.status === "ISSUE" ? "Resolve" : "Edit"}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteLink(l.id, l.allLinkIds)}
                              className="min-h-[36px] px-2.5 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 inline-flex items-center gap-1 text-xs font-semibold text-rose-700 dark:text-rose-300 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Delete
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
              <div className="px-4 pb-4">{renderPagination()}</div>
            </div>

            {/* Desktop Table View (1024px+) */}
            <div className="hidden lg:block overflow-x-auto p-3 xl:p-4">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50">
                    <th className="px-2.5 xl:px-3.5 py-3 text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider">Product</th>
                    <th className="px-2.5 xl:px-3.5 py-3 text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider">Site</th>
                    <th className="px-2.5 xl:px-3.5 py-3 text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider">Article Link</th>
                    <th className="px-2.5 xl:px-3.5 py-3 text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider">Bridge Page</th>
                    <th className="px-2.5 xl:px-3.5 py-3 text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider">Affiliate</th>
                    <th className="px-2.5 xl:px-3.5 py-3 text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider">Geo</th>
                    <th className="px-2.5 xl:px-3.5 py-3 text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider">Status</th>
                    <th className="px-2.5 xl:px-3.5 py-3 text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider">Added By</th>
                    <th className="hidden xl:table-cell px-3.5 py-3 text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider">Modified By</th>
                    <th className="px-2.5 xl:px-3.5 py-3 text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider text-right">Date</th>
                  </tr>
                </thead>
              <tbody className="divide-y divide-slate-50 dark:divide-slate-800/60">
                {paginated.map((l) => {
                  const statusStyle = STATUS_STYLES[l.status] || STATUS_STYLES.REQUESTED;
                  const statusLabel = STATUS_LABELS[l.status] || l.status;
                  const isNotificationMatch = Boolean(
                    search &&
                    (l.product?.name?.toLowerCase().trim() === search.toLowerCase().trim() ||
                      l.product?.slug?.toLowerCase().trim() === search.toLowerCase().trim() ||
                      l.affiliateName?.toLowerCase().trim() === search.toLowerCase().trim())
                  );

                  return (
                    <tr
                      key={l.id}
                      className={`hover:bg-slate-50/70 dark:hover:bg-slate-800/70 transition-colors group relative ${isNotificationMatch ? "bg-amber-50/30 dark:bg-amber-950/30 ring-1 ring-amber-400/40" : ""
                        }`}
                    >
                      <td className="px-2.5 xl:px-3 py-3.5 max-w-[190px] xl:max-w-[230px]">
                        <div className="flex flex-col gap-0.5">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[13px] font-semibold text-slate-800 dark:text-slate-100 break-words block">{l.product.name}</span>
                            {l.status === "ISSUE" && (
                              <span
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditingLink(l);
                                }}
                                className="inline-flex items-center text-rose-500 hover:text-rose-700 cursor-pointer animate-pulse"
                                title="Flagged Link Issue - Click to resolve"
                              >
                                <AlertTriangle className="w-3.5 h-3.5" />
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500 block truncate">
                            /{l.product.slug || l.product.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")}
                          </span>
                        </div>
                      </td>
                      {/* Site Short Badge (Full name on hover) */}
                      <td className="px-2.5 xl:px-3 py-3.5 whitespace-nowrap">
                        <SiteShortBadge siteName={l.product.site?.name} />
                      </td>
                      <td className="px-3 py-3.5">
                        {(() => {
                          const linkedArts = (l.product.articles || []).filter((a) => Boolean(a.articleLink));
                          if (linkedArts.length > 1) {
                            return (
                              <div className="flex flex-wrap gap-1.5">
                                {linkedArts.map((a) => (
                                  <a
                                    key={a.id}
                                    href={ensureExternalUrl(a.articleLink!)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6D8196] dark:text-sky-400 hover:text-[#4A4A4A] dark:hover:text-white transition"
                                  >
                                    <ExternalLink className="w-3 h-3" />
                                    {a.country ? a.country.toUpperCase() : "Article"}
                                  </a>
                                ))}
                              </div>
                            );
                          }
                          const singleUrl = linkedArts[0]?.articleLink || l.product.article?.articleLink;
                          if (singleUrl) {
                            return (
                              <a href={ensureExternalUrl(singleUrl)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#6D8196] dark:text-sky-400 hover:text-[#4A4A4A] dark:hover:text-white transition">
                                <ExternalLink className="w-3.5 h-3.5" />
                                Article
                              </a>
                            );
                          }
                          return (
                            <span className="text-[12px] font-semibold text-slate-400 dark:text-slate-500">
                              --
                            </span>
                          );
                        })()}
                      </td>
                      <td className="px-3 py-3.5">
                        {l.bridgePageLink ? (
                          <a href={ensureExternalUrl(l.bridgePageLink)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#6D8196] dark:text-sky-400 hover:text-[#4A4A4A] dark:hover:text-white transition">
                            <ExternalLink className="w-3.5 h-3.5" />
                            Link
                          </a>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-rose-500 dark:text-rose-400">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Missing
                          </span>
                        )}
                      </td>
                      {(() => {
                        const selectedGeo = selectedRowGeos[l.productId] || "";
                        const selectedGeoItem = (l.geos || []).find((g: any) => g.geo === selectedGeo);

                        const activeAffiliateName = selectedGeoItem
                          ? (selectedGeoItem.affiliateName || l.affiliateName || "-")
                          : (l.affiliateName || l.geos?.[0]?.affiliateName || "-");

                        const activeAffiliateLink = selectedGeoItem
                          ? (selectedGeoItem.affiliateLink || l.affiliateLink || "")
                          : (l.affiliateLink || l.geos?.[0]?.affiliateLink || "");

                        return (
                          <>
                            {/* AFFILIATE COLUMN */}
                            <td className="px-3 py-3.5">
                              {selectedGeo && selectedGeoItem ? (
                                <div className="flex flex-col gap-0.5">
                                  <span className="text-[13px] font-semibold text-slate-800 dark:text-slate-100">
                                    {activeAffiliateName}
                                  </span>
                                  <span className="text-[10px] font-medium text-[#6D8196] dark:text-sky-400 flex items-center gap-1">
                                    <span>{getCountryFlag(selectedGeoItem.geo)}</span>
                                    <span>{selectedGeoItem.geo}</span>
                                    <span className="text-slate-400 dark:text-slate-400">· active network</span>
                                  </span>
                                </div>
                              ) : (() => {
                                const distinctAffs = Array.from(
                                  new Set((l.geos || []).map((g: any) => g.affiliateName?.trim()).filter(Boolean))
                                );
                                if (distinctAffs.length > 1) {
                                  return (
                                    <div className="flex flex-wrap gap-1 max-w-[190px]">
                                      {distinctAffs.map((aff) => (
                                        <button
                                          key={aff}
                                          type="button"
                                          onClick={() => {
                                            const matchedGeo = (l.geos || []).find(
                                              (g: any) => g.affiliateName?.trim() === aff
                                            );
                                            if (matchedGeo) {
                                              setSelectedRowGeos((prev) => ({
                                                ...prev,
                                                [l.productId]: matchedGeo.geo,
                                              }));
                                            }
                                          }}
                                          className="px-1.5 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 font-semibold text-[10px] border border-blue-200/60 dark:border-blue-800/60 transition cursor-pointer"
                                          title={`Click to switch to ${aff}`}
                                        >
                                          {aff}
                                        </button>
                                      ))}
                                    </div>
                                  );
                                }
                                return (
                                  <span className="text-[13px] font-medium text-slate-600 dark:text-slate-300">
                                    {activeAffiliateName}
                                  </span>
                                );
                              })()}
                            </td>

                            {/* GEO COLUMN */}
                            <td className="px-2.5 xl:px-3 py-3.5 min-w-[180px] max-w-[260px]">
                              {(() => {
                                const geos = l.geos || [];
                                if (geos.length === 0) {
                                  return <span className="text-[12px] font-semibold text-slate-300 dark:text-slate-500">--</span>;
                                }

                                return (
                                  <div className="flex flex-col gap-1.5">
                                    {/* Country Badges / Toggles */}
                                    <div className="flex flex-wrap gap-1 items-center">
                                      {geos.map((g: any) => {
                                        const isSelected = selectedGeo === g.geo;
                                        const flag = getCountryFlag(g.geo);
                                        return (
                                          <button
                                            key={g.geo}
                                            type="button"
                                            onClick={() => {
                                              setSelectedRowGeos((prev) => ({
                                                ...prev,
                                                [l.productId]: prev[l.productId] === g.geo ? "" : g.geo,
                                              }));
                                            }}
                                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase transition-all flex items-center gap-1 cursor-pointer border ${
                                              isSelected
                                                ? "bg-[#3D4F61] dark:bg-sky-600 text-white border-[#3D4F61] dark:border-sky-500 shadow-2xs ring-2 ring-[#6D8196]/30 dark:ring-sky-500/30 font-extrabold"
                                                : "bg-[#FAF9F5] dark:bg-slate-800 text-[#4A4A4A] dark:text-slate-200 border-[#CBCBCB] dark:border-slate-700 hover:border-[#6D8196] dark:hover:border-sky-400 hover:bg-[#6D8196]/10 dark:hover:bg-slate-700"
                                            }`}
                                            title={`Click to toggle ${g.geo}${g.affiliateName ? ` - ${g.affiliateName}` : ""}`}
                                          >
                                            <span className="text-[11px] leading-none">{flag}</span>
                                            <span>{g.geo}</span>
                                          </button>
                                        );
                                      })}
                                      {selectedGeo && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setSelectedRowGeos((prev) => ({ ...prev, [l.productId]: "" }));
                                          }}
                                          className="text-[9px] font-semibold text-slate-400 dark:text-slate-400 hover:text-slate-700 dark:hover:text-white underline ml-0.5 cursor-pointer"
                                          title="Reset country selection"
                                        >
                                          Reset
                                        </button>
                                      )}
                                    </div>

                                    {/* Link Card for Active / Country Link */}
                                    {activeAffiliateLink ? (
                                      <div className="flex items-center gap-1 bg-[#FAF9F5] dark:bg-slate-800 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 shadow-2xs">
                                        {selectedGeo && (
                                          <span className="px-1.5 py-0.2 rounded bg-white dark:bg-slate-700 text-[#3D4F61] dark:text-sky-200 font-extrabold text-[9px] uppercase border border-slate-200 dark:border-slate-600 shrink-0">
                                            {selectedGeo}
                                          </span>
                                        )}
                                        <a
                                          href={ensureExternalUrl(activeAffiliateLink)}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="text-xs font-mono text-[#6D8196] dark:text-sky-400 hover:text-[#4A4A4A] dark:hover:text-white hover:underline truncate max-w-[170px]"
                                          title={activeAffiliateLink}
                                        >
                                          {activeAffiliateLink.replace(/^https?:\/\/(www\.)?/, "")}
                                        </a>
                                        <div className="flex items-center gap-0.5 shrink-0 ml-auto">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleCopy(
                                                activeAffiliateLink,
                                                `aff-${l.id}-${selectedGeo || "all"}`,
                                                `${selectedGeo ? `${selectedGeo} ` : ""}affiliate link`
                                              )
                                            }
                                            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 dark:text-slate-400 hover:text-slate-700 dark:hover:text-white transition cursor-pointer"
                                            title={`Copy ${selectedGeo ? `${selectedGeo} ` : ""}affiliate link`}
                                          >
                                            {copiedKey === `aff-${l.id}-${selectedGeo || "all"}` ? (
                                              <Check className="w-3 h-3 text-emerald-600" />
                                            ) : (
                                              <Copy className="w-3 h-3" />
                                            )}
                                          </button>
                                          <a
                                            href={ensureExternalUrl(activeAffiliateLink)}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 dark:text-slate-400 hover:text-slate-700 dark:hover:text-white transition"
                                            title={`Open ${selectedGeo ? `${selectedGeo} ` : ""}affiliate link`}
                                          >
                                            <ExternalLink className="w-3 h-3" />
                                          </a>
                                        </div>
                                      </div>
                                    ) : (
                                      <span className="text-[10px] text-slate-400 dark:text-slate-500 italic">No affiliate link</span>
                                    )}
                                  </div>
                                );
                              })()}
                            </td>
                          </>
                        );
                      })()}
                      <td className="px-3 py-3.5">
                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${statusStyle}`}>
                          {statusLabel}
                        </span>
                      </td>
                      {/* Added By (fades on hover) */}
                      <td className="px-3.5 py-3.5 transition-opacity duration-200 lg:group-hover:opacity-0">
                        <span className={`text-[13px] font-medium ${l.addedBy?.name ? "text-slate-600 dark:text-slate-300" : "text-slate-400 dark:text-slate-500 italic"}`}>{l.addedBy?.name || "No Linker"}</span>
                      </td>

                      {/* Modified By (fades on hover, xl+) */}
                      <td className="hidden xl:table-cell px-3.5 py-3.5 transition-opacity duration-200 lg:group-hover:opacity-0">
                        {l.updatedBy?.name ? (
                          <span className="text-[11px] font-semibold text-[#3D4F61] dark:text-sky-200 bg-[#6D8196]/10 dark:bg-[#6D8196]/25 px-2 py-0.5 rounded-md border border-[#6D8196]/20 dark:border-[#6D8196]/40">
                            {l.updatedBy.name}
                          </span>
                        ) : (
                          <span className="text-[12px] text-slate-400 dark:text-slate-500 italic">-</span>
                        )}
                      </td>

                      {/* Date & Hover Action Slider Pill (matching product table) */}
                      <td className="px-2.5 xl:px-3.5 py-3.5 relative whitespace-nowrap text-right">
                        <div className="flex items-center justify-end gap-1.5 transition-opacity duration-200 lg:group-hover:opacity-0">
                          <span className="text-[12px] font-medium text-slate-500 dark:text-slate-400">
                            {new Date(l.addedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                          </span>
                          {l.linkerRemarks && (
                            <span
                              onClick={() => setViewingRemarks({
                                remarks: l.linkerRemarks || "",
                                date: l.addedAt,
                                productName: l.product?.name
                              })}
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[10px] font-semibold cursor-pointer"
                              title="Click to view remarks"
                            >
                              <Info className="w-3 h-3" />
                              <span>Remarks</span>
                            </span>
                          )}
                        </div>

                        {/* Action Slider Pill: visible inline on mobile/touch, hover slide-over on desktop */}
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 lg:flex-nowrap lg:mt-0 lg:absolute lg:right-3 lg:top-1/2 lg:-translate-y-1/2 z-30 lg:gap-2.5 bg-white dark:bg-slate-800 border border-slate-200/90 dark:border-slate-700 shadow-xs lg:shadow-md rounded-xl px-2.5 lg:px-3 py-1 lg:py-1.5 lg:opacity-0 lg:translate-x-12 lg:pointer-events-none lg:group-hover:opacity-100 lg:group-hover:translate-x-0 lg:group-hover:pointer-events-auto transition-all duration-300 ease-out whitespace-nowrap">
                          {/* Details */}
                          <button
                            type="button"
                            onClick={() => setHistoryLinkLog(l)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
                            title="View History Details"
                          >
                            <Clock className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                            <span>Details</span>
                          </button>

                          {/* Remarks */}
                          {l.linkerRemarks && (
                            <button
                              type="button"
                              onClick={() => setViewingRemarks({
                                remarks: l.linkerRemarks || "",
                                date: l.addedAt,
                                productName: l.product?.name
                              })}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 transition cursor-pointer"
                              title="View Remarks Details"
                            >
                              <Info className="w-3.5 h-3.5 text-amber-500" />
                              <span>Remarks</span>
                            </button>
                          )}

                          {/* Edit / Resolve */}
                          {(currentUserRole === "SUPER_ADMIN" || currentUserRole === "ADMIN" || currentUserRole === "LINKER") && (
                            <button
                              type="button"
                              onClick={() => setEditingLink(l)}
                              className={`inline-flex items-center gap-1 text-xs font-semibold transition cursor-pointer ${
                                l.status === "ISSUE"
                                  ? "text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 font-bold"
                                  : "text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300"
                              }`}
                              title={l.status === "ISSUE" ? "Fix & Resolve Link Issue" : "Edit Link"}
                            >
                              {l.status === "ISSUE" ? (
                                <>
                                  <AlertTriangle className="w-3.5 h-3.5 text-rose-500 animate-pulse" />
                                  <span>Resolve Issue</span>
                                </>
                              ) : (
                                <>
                                  <Edit className="w-3.5 h-3.5 text-indigo-500" />
                                  <span>Edit</span>
                                </>
                              )}
                            </button>
                          )}

                          {/* Delete */}
                          {(currentUserRole === "SUPER_ADMIN" || currentUserRole === "ADMIN" || currentUserRole === "LINKER") && (
                            <button
                              type="button"
                              onClick={() => handleDeleteLink(l.id, l.allLinkIds)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 transition cursor-pointer"
                              title="Delete Link"
                            >
                              <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                              <span>Delete</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {renderPagination()}
            </div>
          </>
        )}
      </div>
      </>
      )}

      <GeoManageModal
        isOpen={isGeoModalOpen}
        onClose={() => setIsGeoModalOpen(false)}
      />

      <AffiliateManageModal
        isOpen={isAffiliateModalOpen}
        onClose={() => setIsAffiliateModalOpen(false)}
      />

      <AddLinkModal
        isOpen={isAddLinkOpen}
        onClose={() => {
          setIsAddLinkOpen(false);
          setPreselectedProductId(null);
          if (urlProductId) {
            router.replace("/links");
          }
          refreshLinksData(false);
        }}
        onSuccess={() => {
          refreshLinksData(false);
        }}
        preselectedProductId={preselectedProductId}
      />

      <EditLinkModal
        isOpen={!!editingLink}
        onClose={() => {
          setEditingLink(null);
          if (searchParams.get("editLinkId")) {
            router.replace("/links");
          }
        }}
        onSuccess={() => {
          setEditingLink(null);
          if (searchParams.get("editLinkId")) {
            router.replace("/links");
          }
          refreshLinksData(false);
        }}
        link={editingLink}
      />

      <LinkHistoryModal
        isOpen={!!historyLinkLog}
        onClose={() => setHistoryLinkLog(null)}
        linkLog={historyLinkLog}
      />

      {/* Remarks Popup Modal */}
      {viewingRemarks && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-md border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-850">
              <div>
                <h3 className="text-sm font-bold text-slate-800 dark:text-white">Linker Remarks</h3>
                {viewingRemarks.productName && (
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate max-w-[280px]">
                    {viewingRemarks.productName}
                  </p>
                )}
              </div>
              <button
                onClick={() => setViewingRemarks(null)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 max-h-[60vh] overflow-y-auto">
              <FormattedRemarks
                remarks={viewingRemarks.remarks}
                date={viewingRemarks.date}
                textClass="text-xs font-semibold"
              />
            </div>
            <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-850 flex justify-end">
              <button
                onClick={() => setViewingRemarks(null)}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-white dark:border dark:border-slate-700 rounded-xl text-xs font-bold shadow-xs transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Confirm Delete Dialog */}
      <ConfirmDialog
        isOpen={confirmOpen}
        title="Delete Link Log"
        message={confirmMsg}
        confirmLabel="Delete Link"
        variant="danger"
        onConfirm={() => {
          setConfirmOpen(false);
          confirmAction?.();
        }}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}

export default function LinksPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-500">Loading...</div>}>
      <LinksPageContent />
    </Suspense>
  );
}
