/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable react-hooks/set-state-in-effect */
"use client";

import { useEffect, useState, useMemo, useCallback, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Search, Download, MoreHorizontal, CheckCircle2, PlayCircle, FileText, Activity, Flame, RotateCcw, Clock, Check, X, UserPlus, Flag, Calendar, Lock, Info, AlertTriangle, Globe } from "lucide-react";
import { useSession } from "next-auth/react";
import CustomSelect from "@/components/CustomSelect";
import { toast } from "react-hot-toast";
import LoadingScreen from "@/components/LoadingScreen";
import SearchInput from "@/components/SearchInput";
import SearchFilterBar, { FilterResetButton } from "@/components/SearchFilterBar";
import { fuzzyMatchAny } from "@/lib/fuzzy";
import { formatRemarkDate } from "@/components/FormattedRemarks";
import AssignmentDetailsModal from "@/components/AssignmentDetailsModal";
import { getCountryFlag, COUNTRY_NAMES } from "@/lib/geo-constants";
import { getActiveWorkspace } from "@/lib/workspace";
import { normalizeArticleStatus, formatArticleStatusLabel } from "@/lib/article-status";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";

interface Article {
  id: string;
  status: "PENDING" | "IN_PROGRESS" | "COMPLETED" | "APPROVED" | "REDO" | "REDIRECTED" | "UPDATED";
  priority: "LOW" | "MEDIUM" | "HIGH";
  country?: string | null;
  updatedAt: string;
  startedAt?: string | null;
  articleLink?: string;
  specialApprovalRequested?: boolean;
  specialApprovalRequestReason?: string | null;
  product: {
    id: string;
    name: string;
    slug?: string | null;
    country?: string | null;
    remarks?: string | null;
    site: { id?: string; name: string };
    category: { name: string };
    linkLogs?: { linkerRemarks?: string | null; addedAt: string; affiliateLink?: string | null; geos?: any[] }[];
  };
  writer?: { id: string; name: string };
  history?: { notes?: string | null; updatedAt?: string; createdAt?: string }[];
}

function PriorityBadge({ priority }: { priority: "LOW" | "MEDIUM" | "HIGH" }) {
  if (priority === "HIGH") return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900/60 animate-pulse">
      <Flame className="w-2.5 h-2.5" /> HIGH
    </span>
  );
  if (priority === "LOW") return (
    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700">LOW</span>
  );
  return (
    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-300 border border-amber-200 dark:border-amber-900/60">MED</span>
  );
}

const STATUS_COLORS: Record<string, string> = {
  PENDING: "bg-slate-100 text-slate-700 border border-slate-200/50 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700/60",
  IN_PROGRESS: "bg-blue-50 text-blue-700 border border-blue-200/50 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/60",
  COMPLETED: "bg-indigo-50 text-indigo-700 border border-indigo-200/50 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/60",
  APPROVED: "bg-emerald-50 text-emerald-700 border border-emerald-200/50 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60",
  REDO: "bg-rose-50 text-rose-700 border border-rose-200/50 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60",
  REDIRECTED: "bg-amber-50 text-amber-700 border border-amber-200/50 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60",
  UPDATED: "bg-cyan-50 text-cyan-700 border border-cyan-200/60 dark:bg-cyan-950/60 dark:text-cyan-300 dark:border-cyan-800/60",
};

const generateSlug = (productName: string) => {
  return productName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");
};

function ArticlesContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const urlExact = searchParams.get("exact") === "true" || searchParams.get("exact") === "1";
  const [search, setSearch] = useState(searchParams.get("search") || "");
  const [isExact, setIsExact] = useState(urlExact);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const itemsPerPage = 10;

  const [statusFilter, setStatusFilter] = useState(searchParams.get("status") || "");
  const [writerFilter, setWriterFilter] = useState(searchParams.get("writer") || "");
  const [siteFilter, setSiteFilter] = useState(searchParams.get("site") || "");
  const [allSites, setAllSites] = useState<string[]>([]);
  const [allWriters, setAllWriters] = useState<string[]>([]);
  const [writerActiveArticle, setWriterActiveArticle] = useState<any>(null);
  const [writerActiveRevision, setWriterActiveRevision] = useState<any>(null);

  const [currentUserRole, setCurrentUserRole] = useState("");
  const [stats, setStats] = useState<any>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [updatingArticle, setUpdatingArticle] = useState<Article | null>(null);
  const [updateLink, setUpdateLink] = useState("");
  const [updateReason, setUpdateReason] = useState("");
  const [submittingUpdate, setSubmittingUpdate] = useState(false);
  const [requestingUpdateArticle, setRequestingUpdateArticle] = useState<Article | null>(null);
  const [requestEditReason, setRequestEditReason] = useState("");
  const [submittingEditRequest, setSubmittingEditRequest] = useState(false);
  const [flaggingArticle, setFlaggingArticle] = useState<Article | null>(null);
  const [selectedAssignee, setSelectedAssignee] = useState<string>("");
  const [flagInstructions, setFlagInstructions] = useState<string>("");
  const [teamMembers, setTeamMembers] = useState<{ id: string; name: string; email: string }[]>([]);
  const [submittingFlag, setSubmittingFlag] = useState(false);
  const [changingWriterArticle, setChangingWriterArticle] = useState<Article | null>(null);
  const [selectedNewWriterId, setSelectedNewWriterId] = useState<string>("");
  const [syncWriterHistory, setSyncWriterHistory] = useState(true);
  const [submittingWriterChange, setSubmittingWriterChange] = useState(false);
  const [releasingArticle, setReleasingArticle] = useState<Article | null>(null);
  const [submittingRelease, setSubmittingRelease] = useState(false);
  const [allUsersList, setAllUsersList] = useState<{ id: string; name: string; email: string; role: string; roles?: string[]; siteAccess?: any[] }[]>([]);
  const [selectedRemarks, setSelectedRemarks] = useState<{ writer: string; writerDate?: string; linker: string; linkerDate?: string; productName: string } | null>(null);
  const [selectedArticleIds, setSelectedArticleIds] = useState<string[]>([]);
  const [bulkApproving, setBulkApproving] = useState(false);
  const [startingRevisionId, setStartingRevisionId] = useState<string | null>(null);
  const { data: session, status: sessionStatus } = useSession();
  const [mounted, setMounted] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<any | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Listen to searchParams changes (e.g. when clicked from notification) and update filters
  useEffect(() => {
    const s = searchParams.get("search");
    const st = searchParams.get("status");
    const w = searchParams.get("writer");
    const site = searchParams.get("site");
    const exact = searchParams.get("exact") === "true" || searchParams.get("exact") === "1";

    if (s !== null) {
      setSearch(s);
      setIsExact(exact);
      setStatusFilter(st || "");
      setWriterFilter(w || "");
      setSiteFilter(site || "");
      setCurrentPage(1);
    } else {
      setIsExact(false);
      if (st !== null) setStatusFilter(st);
      if (w !== null) setWriterFilter(w);
      if (site !== null) setSiteFilter(site);
      if (st !== null || w !== null || site !== null) {
        setCurrentPage(1);
      }
    }
  }, [searchParams]);

  const isManager = currentUserRole === "SUPER_ADMIN" || currentUserRole === "ADMIN" || currentUserRole === "TEAM_LEAD";
  const isSuperAdmin = currentUserRole === "SUPER_ADMIN";

  const fetchArticlesList = useCallback(async (targetPage = currentPage, silent = false) => {
    const uid = session?.user?.id || currentUserId;
    if (!uid) return;
    if (!silent) setLoading(true);
    try {
      const q = new URLSearchParams({
        userId: String(uid),
        page: String(targetPage),
        limit: String(itemsPerPage),
      });
      if (search.trim()) q.set("search", search.trim());
      if (isExact) q.set("exact", "true");
      if (statusFilter) q.set("status", statusFilter);
      if (writerFilter) q.set("writer", writerFilter);
      if (siteFilter) q.set("site", siteFilter);
      if (currentUserRole) q.set("role", currentUserRole);

      const artRes = await fetch(`/api/articles?${q.toString()}`);
      const artData = await artRes.json();
      if (artData && Array.isArray(artData.articles)) {
        setArticles(artData.articles);
        setTotalCount(artData.pagination?.total ?? artData.articles.length);
      } else if (Array.isArray(artData)) {
        setArticles(artData);
        setTotalCount(artData.length);
      }
    } catch {
      // ignore
    } finally {
      if (!silent) setLoading(false);
    }
  }, [session?.user?.id, currentUserId, currentPage, itemsPerPage, search, isExact, statusFilter, writerFilter, siteFilter, currentUserRole]);

  useRealtimeSync((msg) => {
    if (msg.type === "ARTICLE_STATUS_UPDATED" && msg.data?.id) {
      const updated = msg.data;
      setArticles((prev) =>
        prev.map((a) =>
          a.id === updated.id
            ? {
                ...a,
                status: normalizeArticleStatus(updated.status, updated.articleLink) as Article["status"],
                ...(updated.articleLink !== undefined ? { articleLink: updated.articleLink } : {}),
                ...(updated.writer !== undefined ? { writer: updated.writer } : {}),
                ...(updated.priority !== undefined ? { priority: updated.priority } : {}),
              }
            : a
        )
      );
    }
    fetchArticlesList(currentPage, true);
  });

  // Fetch dashboard stats once per session/role (not on every page change or keystroke)
  useEffect(() => {
    const uid = session?.user?.id || currentUserId;
    if (!uid) return;
    fetch(`/api/dashboard?userId=${uid}${currentUserRole ? `&role=${currentUserRole}` : ""}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((dashData) => {
        if (dashData) setStats(dashData);
      })
      .catch(() => {});
  }, [session?.user?.id, currentUserId, currentUserRole]);

  const handleSendEditRequest = async () => {
    if (!requestingUpdateArticle || !requestEditReason.trim() || !currentUserId) return;
    setSubmittingEditRequest(true);
    try {
      const res = await fetch(`/api/articles/${requestingUpdateArticle.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          specialApprovalRequested: true,
          specialApprovalRequestReason: requestEditReason.trim(),
          callerId: currentUserId,
        }),
      });
      if (res.ok) {
        toast.success("Edit request submitted to Team Lead for approval!");
        setRequestingUpdateArticle(null);
        setRequestEditReason("");
        fetchArticlesList();
      } else {
        const err = await res.json();
        toast.error(err.error || "Failed to submit edit request");
      }
    } catch {
      toast.error("Failed to submit edit request");
    } finally {
      setSubmittingEditRequest(false);
    }
  };

  const handleFlagApprovedArticle = async () => {
    if (!flaggingArticle || !selectedAssignee || !currentUserId) return;
    setSubmittingFlag(true);
    try {
      const res = await fetch(`/api/articles/${flaggingArticle.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          flagForUpdate: true,
          writerId: selectedAssignee,
          status: "IN_PROGRESS",
          suggestion: flagInstructions.trim(),
          callerId: currentUserId,
        }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      const assignedUser = teamMembers.find((m) => String(m.id) === String(selectedAssignee));
      toast.success(`Flag raised! Article unlocked and assigned to ${assignedUser?.name || "writer"} for update.`);
      setFlaggingArticle(null);
      setFlagInstructions("");
      setSelectedAssignee("");
      fetchArticlesList();
    } catch (e: any) {
      toast.error(e.message || "Failed to flag article for update");
    } finally {
      setSubmittingFlag(false);
    }
  };

  const handleChangeArticleWriter = async () => {
    if (!changingWriterArticle || !selectedNewWriterId || !currentUserId) return;
    setSubmittingWriterChange(true);
    try {
      const res = await fetch(`/api/articles/${changingWriterArticle.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          writerId: selectedNewWriterId,
          superAdminReassign: true,
          syncHistory: isSuperAdmin ? syncWriterHistory : false,
          callerId: currentUserId,
        }),
      });
      if (!res.ok) throw new Error((await res.json()).error || "Failed to change article writer");
      const newWriter = allUsersList.find((u) => String(u.id) === String(selectedNewWriterId));
      toast.success(`Writer updated to ${newWriter?.name || "selected user"}`);
      setChangingWriterArticle(null);
      setSelectedNewWriterId("");
      fetchArticlesList();
    } catch (e: any) {
      toast.error(e.message || "Failed to change article writer");
    } finally {
      setSubmittingWriterChange(false);
    }
  };

  const handleReleaseToSitePool = async (targetArticle: Article | null) => {
    if (!targetArticle || !currentUserId) return;
    setSubmittingRelease(true);
    try {
      const res = await fetch(`/api/articles/${targetArticle.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          writerId: null,
          releaseToSitePool: true,
          superAdminReassign: true,
          callerId: currentUserId,
        }),
      });
      if (!res.ok) throw new Error((await res.json()).error || "Failed to release article");
      const siteLabel = targetArticle.product?.site?.name || "this site";
      toast.success(`"${targetArticle.product?.name}" released — any writer on ${siteLabel} can now write it!`);
      setReleasingArticle(null);
      setChangingWriterArticle(null);
      fetchArticlesList();
    } catch (e: any) {
      toast.error(e.message || "Failed to release article to site pool");
    } finally {
      setSubmittingRelease(false);
    }
  };

  const handleBulkApprove = async () => {
    if (selectedArticleIds.length === 0 || bulkApproving) return;
    setBulkApproving(true);
    try {
      const selectedArticles = articles.filter((a) =>
        selectedArticleIds.includes(a.id)
      );

      const inProgressArticles = selectedArticles.filter(
        (a) => a.status === "IN_PROGRESS"
      );
      const pendingArticles = selectedArticles.filter(
        (a) => a.status === "PENDING"
      );
      const redoArticles = selectedArticles.filter(
        (a) => a.status === "REDO"
      );
      const unassignedArticles = selectedArticles.filter(
        (a) => !a.writer?.id
      );
      const eligibleArticles = selectedArticles.filter(
        (a) => a.status === "COMPLETED" && a.writer?.id
      );

      if (eligibleArticles.length === 0) {
        if (inProgressArticles.length > 0) {
          const name = inProgressArticles[0].product?.name || "Article";
          toast.error(
            inProgressArticles.length === 1
              ? `Cannot approve "${name}" while still In Progress. Please wait for the writer to complete and submit it.`
              : `Cannot approve ${inProgressArticles.length} article(s) while still In Progress. Only Completed articles can be approved.`
          );
        } else if (pendingArticles.length > 0) {
          toast.error("Cannot approve articles that have not been started yet.");
        } else if (redoArticles.length > 0) {
          toast.error("Cannot approve articles awaiting revision from the writer.");
        } else if (unassignedArticles.length > 0) {
          toast.error("Cannot approve articles with no assigned writer.");
        } else {
          toast.error("No articles eligible for approval. Only Completed articles can be approved.");
        }
        return;
      }

      // If some were eligible but others were in-progress or ineligible, notify user
      const skippedCount = selectedArticles.length - eligibleArticles.length;
      if (skippedCount > 0) {
        if (inProgressArticles.length > 0) {
          toast.error(
            `Skipped ${inProgressArticles.length} In-Progress article(s). Only Completed articles can be approved.`
          );
        } else {
          toast.error(`Skipped ${skippedCount} ineligible article(s). Only Completed articles can be approved.`);
        }
      }

      const results = await Promise.all(
        eligibleArticles.map(async (article) => {
          try {
            const res = await fetch("/api/reviews", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                articleId: article.id,
                reviewedById: currentUserId,
                approved: true,
                suggestion: "Bulk approved by Team Lead",
              }),
            });
            const data = await res.json();
            if (!res.ok) {
              return { success: false, id: article.id, error: data.error || "Failed to approve article" };
            }
            return { success: true, id: article.id };
          } catch (err: any) {
            return { success: false, id: article.id, error: err.message || "Network error" };
          }
        })
      );

      const approvedCount = results.filter((r) => r.success).length;
      const failed = results.filter((r) => !r.success);

      if (approvedCount > 0) {
        toast.success(`Successfully approved ${approvedCount} article(s)!`);
      }

      if (failed.length > 0) {
        toast.error(failed[0].error);
      }

      // Remove successfully approved article IDs from selection
      const approvedIds = results.filter((r) => r.success).map((r) => r.id);
      setSelectedArticleIds((prev) => prev.filter((id) => !approvedIds.includes(id)));

      await fetchArticlesList();
    } catch (err: any) {
      toast.error(err.message || "Failed to bulk approve articles");
    } finally {
      setBulkApproving(false);
    }
  };

  const handleStartRevision = async (articleId: string) => {
    if (startingRevisionId) return;
    const callerId = session?.user?.id || currentUserId;
    if (!callerId) return;

    if (hasActiveRevision) {
      toast.error(`Please complete your active revision for "${activeRevisionArticle?.product?.name || "another article"}" before starting another.`);
      return;
    }
    if (hasActiveWriting) {
      toast.error(`Please complete your in-progress article for "${activeWritingArticle?.product?.name || "another article"}" before starting a revision.`);
      return;
    }

    setStartingRevisionId(articleId);
    try {
      const res = await fetch(`/api/articles/${articleId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ redoStarted: true, callerId: String(callerId) }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Failed to start revision");
      }
      toast.success("Revision started! Timer is running.");
      router.push(`/?articleId=${articleId}`);
    } catch (e: any) {
      toast.error(e.message || "Failed to start revision");
    } finally {
      setStartingRevisionId(null);
    }
  };

  useEffect(() => {
    if (!session?.user?.id) return;
    const stored = session.user.id;
    const uRole = getActiveWorkspace(session.user.role, (session.user as any)?.roles);
    setCurrentUserRole(uRole);
    setCurrentUserId(String(stored));

    if (uRole === "TEAM_LEAD") {
      fetch(`/api/team-members?userId=${stored}`)
        .then((r) => r.json())
        .then((data) => {
          if (Array.isArray(data)) {
            setTeamMembers(data.map((m: any) => ({ id: m.id, name: m.name, email: m.email })));
          }
        })
        .catch(() => { });
    }

    if (uRole === "ADMIN" || uRole === "SUPER_ADMIN" || uRole === "TEAM_LEAD") {
      fetch(`/api/users?scope=assignable`)
        .then((r) => r.json())
        .then((data) => {
          if (Array.isArray(data)) {
            if (uRole === "ADMIN" || uRole === "SUPER_ADMIN") {
              setTeamMembers(
                data.filter((u: any) => u.role === "WRITER").map((m: any) => ({ id: m.id, name: m.name, email: m.email }))
              );
            }
            setAllUsersList(
              data.map((m: any) => ({
                id: m.id,
                name: m.name,
                email: m.email,
                role: m.role,
                roles: Array.isArray(m.roles) ? m.roles : [m.role],
                siteAccess: Array.isArray(m.siteAccess) ? m.siteAccess : [],
              }))
            );
            setAllWriters(
              Array.from(
                new Set(
                  data
                    .filter((u: any) => u.role === "WRITER" || u.role === "TEAM_LEAD")
                    .map((u: any) => u.name)
                    .filter(Boolean)
                )
              )
            );
          }
        })
        .catch(() => { });
    }

    // Load full list of sites for filter dropdowns
    fetch("/api/sites")
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setAllSites(Array.from(new Set(data.map((s: any) => s.name).filter(Boolean))));
        }
      })
      .catch(() => {});

    // For writers: load active writing & active revision articles
    if (uRole === "WRITER") {
      fetch(`/api/articles?writerId=${stored}&status=IN_PROGRESS&limit=1`)
        .then((r) => r.json())
        .then((data) => {
          const list = Array.isArray(data) ? data : (data.articles || []);
          setWriterActiveArticle(list.find((a: any) => !!a.startedAt) || null);
        })
        .catch(() => {});

      fetch(`/api/articles?writerId=${stored}&status=REDO&limit=1`)
        .then((r) => r.json())
        .then((data) => {
          const list = Array.isArray(data) ? data : (data.articles || []);
          setWriterActiveRevision(list.find((a: any) => !!a.startedAt) || null);
        })
        .catch(() => {});
    }
  }, [session?.user?.id]);

  useEffect(() => {
    if (!session?.user?.id && !currentUserId) return;
    const timer = setTimeout(() => {
      fetchArticlesList(currentPage);
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchArticlesList, currentPage]);

  useEffect(() => {
    const handleWorkspaceChanged = (e: any) => {
      if (e.detail?.role) {
        const newRole = e.detail.role.toUpperCase();
        setCurrentUserRole(newRole);
        setCurrentPage(1);
      }
    };
    window.addEventListener("workspace-changed", handleWorkspaceChanged);
    return () => window.removeEventListener("workspace-changed", handleWorkspaceChanged);
  }, []);

  const uniqueWriters = useMemo(() => {
    const fromArticles = articles.map((a) => a.writer?.name).filter(Boolean) as string[];
    return Array.from(new Set([...allWriters, ...fromArticles])).sort();
  }, [allWriters, articles]);

  const uniqueSites = useMemo(() => {
    const fromArticles = articles.map((a) => a.product?.site?.name).filter(Boolean) as string[];
    return Array.from(new Set([...allSites, ...fromArticles])).sort();
  }, [allSites, articles]);

  const activeFiltersCount = [
    Boolean(search),
    Boolean(statusFilter),
    Boolean(writerFilter),
    Boolean(siteFilter),
  ].filter(Boolean).length;

  const handleResetFilters = () => {
    setSearch("");
    setStatusFilter("");
    setWriterFilter("");
    setSiteFilter("");
    setCurrentPage(1);
    router.replace("/articles");
  };

  const totalPages = Math.ceil(totalCount / itemsPerPage);
  const paginated = articles;

  const renderPagination = () => {
    if (totalPages <= 1) return null;

    const pageSize = 5;
    const currentBlock = Math.floor((currentPage - 1) / pageSize);
    const start = currentBlock * pageSize + 1;
    const end = Math.min(totalPages, start + pageSize - 1);

    const pages = [];
    for (let i = start; i <= end; i++) {
      pages.push(i);
    }

    return (
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mt-4 py-3 px-2 border-t border-slate-100">
        <p className="text-xs font-semibold text-slate-400">
          Showing {totalCount === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1}-{Math.min(currentPage * itemsPerPage, totalCount)} of {totalCount}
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

          {start > 1 && (
            <button
              onClick={() => setCurrentPage(start - 1)}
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

          {end < totalPages && (
            <button
              onClick={() => setCurrentPage(end + 1)}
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

  const getWriterRemarksInfo = (article: any) => {
    if (!article.history || !Array.isArray(article.history)) return { remarks: "", date: "" };
    for (const h of article.history) {
      if (h.notes && h.notes.includes("Writer remarks:")) {
        const parts = h.notes.split("Writer remarks:");
        const remarks = parts[parts.length - 1].trim();
        if (remarks) return { remarks, date: h.createdAt || h.updatedAt || article.updatedAt };
      }
    }
    return { remarks: "", date: "" };
  };

  const getWriterRemarks = (article: any) => getWriterRemarksInfo(article).remarks;

  const getLinkerRemarksInfo = (article: any) => {
    const logs = article.product?.linkLogs || [];
    const latestLogWithRemarks = logs.find((l: any) => l.linkerRemarks);
    const linkerRemark = latestLogWithRemarks?.linkerRemarks;
    const productRemark = article.product?.remarks;
    if (linkerRemark && productRemark) {
      return {
        remarks: `${linkerRemark} (Product: ${productRemark})`,
        date: latestLogWithRemarks?.addedAt || article.product?.addedAt
      };
    }
    if (linkerRemark) {
      return {
        remarks: linkerRemark,
        date: latestLogWithRemarks?.addedAt
      };
    }
    if (productRemark) {
      return {
        remarks: productRemark,
        date: article.product?.addedAt
      };
    }
    return { remarks: "", date: "" };
  };

  const getLinkerRemarks = (article: any) => getLinkerRemarksInfo(article).remarks;

  const handleExportCSV = async () => {
    const toastId = toast.loading("Preparing CSV export...");
    try {
      const q = new URLSearchParams({
        userId: String(session?.user?.id || currentUserId || ""),
        all: "true",
      });
      if (search.trim()) q.set("search", search.trim());
      if (isExact) q.set("exact", "true");
      if (statusFilter) q.set("status", statusFilter);
      if (writerFilter) q.set("writer", writerFilter);
      if (siteFilter) q.set("site", siteFilter);
      if (currentUserRole) q.set("role", currentUserRole);

      const res = await fetch(`/api/articles?${q.toString()}`);
      const data = await res.json();
      const exportList = Array.isArray(data) ? data : (data.articles || []);

      if (exportList.length === 0) {
        toast.error("No articles found to export", { id: toastId });
        return;
      }

      const headers = ["ID", "Product", "Site", "Category", "Writer", "Status", "Article Link", "Date", "Writer Remarks", "Linker Remarks"];
      const rows = exportList.map((a: any) => [
        a.id.toString(),
        a.product?.name || "",
        a.product?.site?.name || "",
        a.product?.category?.name || "",
        a.writer?.name || "Unassigned",
        a.status || "",
        a.articleLink || "",
        new Date(a.updatedAt).toLocaleDateString(),
        getWriterRemarks(a),
        getLinkerRemarks(a)
      ]);

      const csvContent = [
        headers.join(","),
        ...rows.map((row: string[]) => row.map((val) => `"${(val || "").replace(/"/g, '""')}"`).join(","))
      ].join("\n");

      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `articles_export_${new Date().toISOString().slice(0, 10)}.csv`);
      link.style.visibility = "hidden";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success(`Exported ${exportList.length} articles!`, { id: toastId });
    } catch {
      toast.error("Failed to export CSV", { id: toastId });
    }
  };

  const ensureExternalUrl = (url: string | null | undefined) => {
    if (!url) return "";
    const trimmed = url.trim();
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return `https://${trimmed}`;
  };

  const getInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
  };

  const isMyArticle = (art: Article | any) => {
    if (!art.writer) return false;
    if (currentUserId && String(art.writer.id) === String(currentUserId)) return true;
    if (session?.user?.name && art.writer.name === session.user.name) return true;
    return false;
  };

  const activeRevisionArticle = useMemo(() => {
    return writerActiveRevision || articles.find((art) => isMyArticle(art) && art.status === "REDO" && !!art.startedAt);
  }, [writerActiveRevision, articles, currentUserId, session?.user?.name]);

  const activeWritingArticle = useMemo(() => {
    return writerActiveArticle || articles.find((art) => isMyArticle(art) && art.status === "IN_PROGRESS" && !!art.startedAt);
  }, [writerActiveArticle, articles, currentUserId, session?.user?.name]);

  const hasActiveRevision = !!activeRevisionArticle;
  const hasActiveWriting = !!activeWritingArticle;

  const hasActiveAssignment = hasActiveRevision || hasActiveWriting || articles.some(
    (art) => isMyArticle(art) && (art.status === "IN_PROGRESS" || art.status === "REDO")
  );

  if (!mounted || sessionStatus === "loading") {
    return (
      <div className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto min-h-screen bg-[#FAF9F5] flex items-center justify-center" suppressHydrationWarning>
        <LoadingScreen
          message="Loading articles studio..."
          subtext="Fetching editorial pipeline & review status"
          size="md"
        />
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto min-h-screen bg-[#FAF9F5] text-[#4A4A4A]" suppressHydrationWarning>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-[#4A4A4A] tracking-tight">Articles</h1>
          <p className="text-[#737373] text-sm mt-0.5 font-medium">All article submissions and their statuses</p>
        </div>
        <div>
          <button
            onClick={handleExportCSV}
            className="px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-lg text-sm font-semibold hover:bg-slate-50 shadow-sm transition flex items-center gap-2 cursor-pointer">
            <Download className="w-4 h-4 text-slate-500" />
            Export
          </button>
        </div>
      </div>

      {/* Metric Cards Row */}
      {stats && (currentUserRole === "SUPER_ADMIN" || currentUserRole === "ADMIN" || currentUserRole === "TEAM_LEAD") && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <div className="bg-white rounded-xl border border-slate-200/60 p-5 shadow-sm flex flex-col justify-between h-32 relative">
            <div className="flex items-center justify-between mb-2">
              <div className="w-8 h-8 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-500"><CheckCircle2 className="w-4 h-4" /></div>
              <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full flex items-center gap-1">↑ 8%</span>
            </div>
            <div>
              <p className="text-3xl font-bold text-slate-800">{stats.general.completedArticles || 0}</p>
              <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mt-1">Completed Articles</p>
            </div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200/60 p-5 shadow-sm flex flex-col justify-between h-32">
            <div className="w-8 h-8 rounded-full bg-blue-50 flex items-center justify-center text-blue-500 mb-2"><PlayCircle className="w-4 h-4" /></div>
            <div>
              <p className="text-3xl font-bold text-slate-800">{stats.general.inProgressArticles || 0}</p>
              <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mt-1">In Progress</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setWriterFilter("");
              setStatusFilter("PENDING");
              setCurrentPage(1);
            }}
            className="bg-white rounded-xl border border-slate-200/60 p-5 shadow-sm flex flex-col justify-between h-32 text-left hover:border-orange-300 transition cursor-pointer"
            title="View Pending Articles List"
          >
            <div className="w-8 h-8 rounded-full bg-orange-50 flex items-center justify-center text-orange-500 mb-2"><FileText className="w-4 h-4" /></div>
            <div>
              <p className="text-3xl font-bold text-slate-800">{stats.general.pendingArticles || 0}</p>
              <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mt-1">Pending Articles</p>
            </div>
          </button>
          {session?.user?.role !== "WRITER" ? (
            <div className="bg-white rounded-xl border border-slate-200/60 p-5 shadow-sm flex flex-col justify-between h-32">
              <div className="w-8 h-8 rounded-full bg-cyan-50 flex items-center justify-center text-cyan-500 mb-2"><Activity className="w-4 h-4" /></div>
              <div>
                <p className="text-3xl font-bold text-slate-800">{stats.superAdmin?.avgWritingTime || "0.0"}h</p>
                <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mt-1">Avg Writing Time</p>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200/60 p-5 shadow-sm flex flex-col justify-between h-32">
              <div className="w-8 h-8 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-600 mb-2"><CheckCircle2 className="w-4 h-4" /></div>
              <div>
                <p className="text-3xl font-bold text-slate-800">{articles.filter((a) => a.status === "APPROVED").length}</p>
                <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mt-1">Approved Articles</p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tabs Selector for Articles */}
      <div className="flex border-b border-slate-200 mb-5 gap-2 overflow-x-auto no-scrollbar pb-px">
        <button
          onClick={() => {
            setWriterFilter("");
            setStatusFilter("");
            setCurrentPage(1);
          }}
          className={`px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold border-b-2 transition-all cursor-pointer whitespace-nowrap shrink-0 ${!writerFilter && !statusFilter
              ? "border-[#6D8196] text-[#6D8196] font-bold"
              : "border-transparent text-slate-500 hover:text-[#4A4A4A]"
            }`}
        >
          All Articles
        </button>

        <button
          onClick={() => {
            setWriterFilter("");
            setStatusFilter("PENDING");
            setCurrentPage(1);
          }}
          className={`px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold border-b-2 transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${statusFilter === "PENDING" && !writerFilter
              ? "border-amber-600 text-amber-700 dark:text-amber-400 font-bold"
              : "border-transparent text-slate-500 hover:text-[#4A4A4A]"
            }`}
        >
          <span>Pending</span>
          {(stats?.general?.pendingArticles ?? 0) > 0 && (
            <span className="px-1.5 py-0.5 text-[10px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 rounded-full">
              {stats.general.pendingArticles}
            </span>
          )}
        </button>

        {currentUserRole === "TEAM_LEAD" && (
          <button
            onClick={() => {
              setWriterFilter("");
              setStatusFilter("COMPLETED");
              setCurrentPage(1);
            }}
            className={`px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold border-b-2 transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${statusFilter === "COMPLETED" && !writerFilter
                ? "border-[#6D8196] text-[#6D8196] font-bold"
                : "border-transparent text-slate-500 hover:text-[#4A4A4A]"
              }`}
          >
            <span>Check Articles</span>
            {articles.filter((a) => a.status === "COMPLETED").length > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] font-bold bg-amber-50 text-amber-700 rounded-full">
                {articles.filter((a) => a.status === "COMPLETED").length}
              </span>
            )}
          </button>
        )}


        {session?.user?.name && (
          <button
            onClick={() => {
              setWriterFilter(session.user.name || "");
              setStatusFilter("");
              setCurrentPage(1);
            }}
            className={`px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold border-b-2 transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${writerFilter === session.user.name && !statusFilter
                ? "border-indigo-600 text-indigo-600 font-bold"
                : "border-transparent text-slate-500 hover:text-[#4A4A4A]"
              }`}
          >
            <span>My Articles</span>
            {articles.filter((a) => a.writer?.id === currentUserId || a.writer?.name === session?.user?.name).length > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] font-bold bg-indigo-50 text-indigo-700 rounded-full">
                {articles.filter((a) => a.writer?.id === currentUserId || a.writer?.name === session?.user?.name).length}
              </span>
            )}
          </button>
        )}

        <button
          onClick={() => {
            setStatusFilter("IN_PROGRESS");
            setCurrentPage(1);
          }}
          className={`px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold border-b-2 transition-all cursor-pointer whitespace-nowrap shrink-0 ${statusFilter === "IN_PROGRESS"
              ? "border-blue-600 text-blue-600 font-bold"
              : "border-transparent text-slate-500 hover:text-[#4A4A4A]"
            }`}
        >
          In Progress
        </button>

        <button
          onClick={() => {
            setStatusFilter("COMPLETED");
            setCurrentPage(1);
          }}
          className={`px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold border-b-2 transition-all cursor-pointer whitespace-nowrap shrink-0 ${statusFilter === "COMPLETED"
              ? "border-emerald-600 text-emerald-600 font-bold"
              : "border-transparent text-slate-500 hover:text-[#4A4A4A]"
            }`}
        >
          Completed
        </button>

        <button
          onClick={() => {
            setStatusFilter("UPDATED");
            setCurrentPage(1);
          }}
          className={`px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold border-b-2 transition-all cursor-pointer whitespace-nowrap shrink-0 ${statusFilter === "UPDATED"
              ? "border-cyan-600 text-cyan-600 font-bold"
              : "border-transparent text-slate-500 hover:text-[#4A4A4A]"
            }`}
        >
          Updated
        </button>

        <button
          onClick={() => {
            setStatusFilter("REDO");
            setCurrentPage(1);
          }}
          className={`px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold border-b-2 transition-all cursor-pointer whitespace-nowrap shrink-0 ${statusFilter === "REDO"
              ? "border-rose-600 text-rose-600 font-bold"
              : "border-transparent text-slate-500 hover:text-[#4A4A4A]"
            }`}
        >
          Revisions
        </button>
      </div>

      {/* Filters Bar */}
      <SearchFilterBar className="mt-4 mb-4">
        <div className="flex flex-1 flex-wrap items-center gap-2.5 min-w-0">
          {/* Search */}
          <SearchInput
            value={search}
            onChange={(val) => { setSearch(val); setIsExact(false); setCurrentPage(1); }}
            onClear={() => {
              setSearch("");
              setIsExact(false);
              router.replace("/articles");
              setCurrentPage(1);
            }}
            placeholder="Search articles, writers, sites..."
            className="w-full sm:flex-1 sm:min-w-[220px] sm:max-w-sm"
          />

          {isExact && search && (
            <div className="h-9 flex items-center gap-1.5 px-3 bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800 rounded-xl text-xs font-semibold shrink-0 shadow-2xs">
              <span>Exact Product Match</span>
              <button
                type="button"
                onClick={() => { setIsExact(false); router.replace(`/articles?search=${encodeURIComponent(search)}`); }}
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
            onChange={(val) => { setStatusFilter(val); setCurrentPage(1); }}
            placeholder="All Statuses"
            className="w-full min-[420px]:w-44 shrink-0"
            options={[
              { value: "", label: "All Statuses" },
              { value: "NO_LINKS", label: "Published (No Links)" },
              { value: "PENDING", label: "Pending" },
              { value: "IN_PROGRESS", label: "In Progress" },
              { value: "COMPLETED", label: "Completed" },
              { value: "UPDATED", label: "Updated" },
              { value: "APPROVED", label: "Approved" },
              { value: "REDO", label: "Redo / Needs Changes" },
              { value: "REDIRECTED", label: "Redirected" },
            ]}
          />

          {/* Writer Filter */}
          <CustomSelect
            value={writerFilter}
            onChange={(val) => { setWriterFilter(val); setCurrentPage(1); }}
            placeholder="All Writers"
            className="w-full min-[420px]:w-44 shrink-0"
            options={[
              { value: "", label: "All Writers" },
              ...uniqueWriters.map((w) => ({ value: w, label: w })),
            ]}
          />

          {/* Site Filter */}
          <CustomSelect
            value={siteFilter}
            onChange={(val) => { setSiteFilter(val); setCurrentPage(1); }}
            placeholder="All Sites"
            className="w-full min-[420px]:w-44 shrink-0"
            options={[
              { value: "", label: "All Sites" },
              ...uniqueSites.map((s) => ({ value: s, label: s })),
            ]}
          />

          {activeFiltersCount > 0 && (
            <FilterResetButton onClick={handleResetFilters} activeCount={activeFiltersCount} />
          )}
        </div>
      </SearchFilterBar>

      {/* Bulk Actions Bar */}
      {selectedArticleIds.length > 0 && isManager && (
        <div className="mb-4 p-3.5 bg-white border border-[#6D8196]/40 rounded-2xl flex flex-wrap items-center justify-between gap-2.5 shadow-xs animate-fadeIn">
          <div className="flex items-center gap-2.5">
            <span className="px-2.5 py-0.5 rounded-full bg-[#6D8196] text-white text-xs font-bold shadow-2xs">
              {selectedArticleIds.length}
            </span>
            <span className="text-xs font-bold text-[#4A4A4A]">article(s) selected for review</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSelectedArticleIds([])}
              className="px-3 py-1.5 text-xs font-bold text-[#737373] hover:text-[#4A4A4A] transition cursor-pointer"
            >
              Clear Selection
            </button>
            <button
              onClick={handleBulkApprove}
              disabled={bulkApproving}
              className="px-4 py-2 bg-[#6D8196] hover:bg-[#5A6D81] text-white text-xs font-bold rounded-xl transition flex items-center gap-1.5 shadow-xs disabled:opacity-50 cursor-pointer active:scale-[0.98]"
            >
              <CheckCircle2 className="w-4 h-4" />
              {bulkApproving ? "Approving..." : `Approve Selected (${selectedArticleIds.length})`}
            </button>
          </div>
        </div>
      )}

      {/* Table Content */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden mt-4">
        {loading && articles.length === 0 ? (
          <div className="py-12">
            <LoadingScreen
              message="Loading articles queue..."
              subtext="Synchronizing drafts, submissions, and editorial review statuses"
              size="md"
            />
          </div>
        ) : articles.length === 0 ? (
          <div className="p-16 text-center">
            <p className="text-slate-500 font-medium">No articles found</p>
          </div>
        ) : (
          <div className="overflow-x-auto w-full">
            <table className="w-full text-left min-w-[980px] border-collapse">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-900/80">
                  {isManager && (
                    <th className="px-3 py-3.5 w-10 text-center">
                      <input
                        type="checkbox"
                        checked={
                          paginated.length > 0 &&
                          paginated.filter((a: any) => a.status === "COMPLETED" && a.writer?.id).length > 0 &&
                          paginated
                            .filter((a: any) => a.status === "COMPLETED" && a.writer?.id)
                            .every((a: any) => selectedArticleIds.includes(a.id))
                        }
                        onChange={(e) => {
                          if (e.target.checked) {
                            const eligibleIds = paginated
                              .filter((a: any) => a.status === "COMPLETED" && a.writer?.id)
                              .map((a: any) => a.id);
                            if (eligibleIds.length === 0) {
                              toast.error("No completed articles ready for approval on this page.");
                              return;
                            }
                            setSelectedArticleIds((prev) => Array.from(new Set([...prev, ...eligibleIds])));
                          } else {
                            const pageIds = paginated.map((a: any) => a.id);
                            setSelectedArticleIds((prev) => prev.filter((id) => !pageIds.includes(id)));
                          }
                        }}
                        className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-[#6D8196] focus:ring-[#6D8196] cursor-pointer"
                        title="Select all completed articles ready for approval on current page"
                      />
                    </th>
                  )}
                  <th className="px-4 py-3.5 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider min-w-[180px]">Product</th>
                  <th className="px-3 py-3.5 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider w-20">Site</th>
                  <th className="px-3 py-3.5 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider min-w-[130px]">Writer</th>
                  <th className="px-3 py-3.5 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider w-24">Priority</th>
                  <th className="px-3 py-3.5 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider w-28">Status</th>
                  <th className="px-3 py-3.5 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider min-w-[140px] whitespace-nowrap">Dates</th>
                  <th className="px-3 py-3.5 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-center w-24">Remarks</th>
                  <th className="px-2 py-3.5 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-center w-16">Link</th>
                  {(currentUserRole === "SUPER_ADMIN" || currentUserRole === "ADMIN" || currentUserRole === "TEAM_LEAD" || currentUserRole === "WRITER") && (
                    <th className="px-4 py-3.5 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-left min-w-[170px] whitespace-nowrap">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 dark:divide-slate-800/60">
                {paginated.map((a: any) => {
                  const status = normalizeArticleStatus(a.status, a.articleLink);
                  const statusColor = STATUS_COLORS[status] || STATUS_COLORS.PENDING;
                  const writerRemarks = getWriterRemarks(a);
                  const linkerRemarks = getLinkerRemarks(a);
                  const isSelected = selectedArticleIds.includes(a.id);
                  const isNotificationMatch = Boolean(
                    search &&
                    (a.product?.name?.toLowerCase().trim() === search.toLowerCase().trim() ||
                      a.product?.slug?.toLowerCase().trim() === search.toLowerCase().trim())
                  );

                  const isPublished = Boolean(a.articleLink || status === "APPROVED" || status === "COMPLETED" || status === "UPDATED");
                  const hasLinks = a.product?.linkLogs && a.product.linkLogs.length > 0 && a.product.linkLogs.some((l: any) => l.affiliateLink || (l.geos && l.geos.length > 0));
                  const isPublishedWithoutLinks = isPublished && !hasLinks;

                  return (
                    <tr
                      key={a.id}
                      className={`hover:bg-slate-50/50 dark:hover:bg-slate-800/50 transition-colors group ${isSelected
                          ? "bg-[#FAF9F5] dark:bg-slate-800/60"
                          : isNotificationMatch
                            ? "bg-amber-50/30 dark:bg-amber-950/30 ring-1 ring-amber-400/40"
                            : isPublishedWithoutLinks
                              ? "bg-rose-50/20 dark:bg-rose-950/20"
                              : ""
                        }`}
                    >
                      {isManager && (
                        <td className="px-3 py-3.5 text-center">
                          {a.status === "COMPLETED" && a.writer?.id ? (
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => {
                                setSelectedArticleIds((prev) =>
                                  prev.includes(a.id) ? prev.filter((id) => id !== a.id) : [...prev, a.id]
                                );
                              }}
                              className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-[#6D8196] focus:ring-[#6D8196] cursor-pointer"
                              title="Select article to approve"
                            />
                          ) : a.status === "APPROVED" ? (
                            <span className="text-zinc-900 dark:text-zinc-100 font-bold text-xs flex items-center justify-center" title="Already Approved">
                              <Check className="w-3.5 h-3.5" />
                            </span>
                          ) : a.status === "IN_PROGRESS" ? (
                            <span
                              className="text-slate-300 dark:text-slate-600 text-xs font-bold select-none cursor-not-allowed"
                              title="In Progress - writer is actively drafting. Cannot approve until completed."
                            >
                              -
                            </span>
                          ) : (
                            <span
                              className="text-slate-300 dark:text-slate-600 text-xs select-none cursor-not-allowed"
                              title={!a.writer?.id ? "Unassigned - cannot approve" : "Cannot approve in current status"}
                            >
                              -
                            </span>
                          )}
                        </td>
                      )}
                      <td className={`px-4 py-3.5 transition-colors ${isPublishedWithoutLinks ? "bg-rose-50/70 dark:bg-rose-950/40 border-l-4 border-l-rose-500" : ""}`}>
                        <div className="flex flex-col gap-0.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedProduct({
                                  ...a.product,
                                  article: {
                                    id: a.id,
                                    status: a.status,
                                    priority: a.priority,
                                    articleLink: a.articleLink,
                                    country: a.country || a.product.country || null,
                                    writer: a.writer,
                                  },
                                });
                              }}
                              className={`text-[13px] font-semibold text-left cursor-pointer transition-colors max-w-[220px] truncate block ${
                                isPublishedWithoutLinks
                                  ? "text-rose-900 dark:text-rose-300 hover:text-rose-700 dark:hover:text-rose-200 underline decoration-rose-400 font-bold"
                                  : "text-slate-800 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 hover:underline"
                              }`}
                              title="Click to view product details"
                            >
                              {a.product.name}
                            </button>
                            {(a.country || a.product.country) && (
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800/60 shadow-2xs whitespace-nowrap"
                                title={`Target Country: ${a.country || a.product.country}${COUNTRY_NAMES[((a.country || a.product.country) || "").toUpperCase()] ? ` (${COUNTRY_NAMES[((a.country || a.product.country) || "").toUpperCase()]})` : ""}`}
                              >
                                <span>{getCountryFlag(a.country || a.product.country || "")}</span>
                                <span className="uppercase">{a.country || a.product.country}</span>
                              </span>
                            )}
                            {isPublishedWithoutLinks && (
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800/60 shadow-2xs whitespace-nowrap"
                                title="Article is published, but this product has NO affiliate links configured!"
                              >
                                <AlertTriangle className="w-3 h-3 text-rose-600 dark:text-rose-400 shrink-0" />
                                No Links
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500 truncate max-w-[200px]">
                            /{a.product.slug || a.product.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700">
                          {a.product.site.name}
                        </span>
                      </td>
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        {a.writer?.name ? (
                          <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-full bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 flex items-center justify-center text-[10px] font-bold shrink-0">
                              {getInitials(a.writer.name)}
                            </div>
                            <span className="text-[12px] font-semibold text-slate-700 dark:text-slate-200">{a.writer.name}</span>
                          </div>
                        ) : status === "PENDING" ? (
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800/60"
                            title={`Released: Any writer on ${a.product?.site?.name || "this site"} can write this article`}
                          >
                            <Globe className="w-3 h-3" />
                            Open Site Pool
                          </span>
                        ) : (
                          <span className="text-[12px] font-medium text-slate-400 dark:text-slate-500 italic">Unassigned</span>
                        )}
                      </td>
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        <PriorityBadge priority={(a as any).priority || "MEDIUM"} />
                      </td>
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-bold ${statusColor}`}>
                          {formatArticleStatusLabel(status)}
                        </span>
                      </td>
                      <td className="px-3 py-3.5 whitespace-nowrap text-[12px] font-medium text-slate-500 dark:text-slate-400">
                        {(() => {
                          const fmt = (d?: string | null) =>
                            d ? new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : null;
                          const addStr = fmt(a.product?.addedAt);
                          const writeStr = fmt(a.startedAt);
                          const pubStr = fmt(a.completedAt || a.productCreatedAt);
                          if (!addStr && !writeStr && !pubStr) {
                            return fmt(a.updatedAt) || "—";
                          }
                          return (
                            <div className="flex flex-col gap-0.5 text-[11px] leading-tight">
                              {pubStr && (
                                <span className="font-semibold text-emerald-700 dark:text-emerald-300" title="Publish Date">
                                  Pub: {pubStr}
                                </span>
                              )}
                              {writeStr && (
                                <span className="text-indigo-600 dark:text-indigo-400" title="Article Write Date">
                                  Wrt: {writeStr}
                                </span>
                              )}
                              {addStr && (
                                <span className="text-slate-500 dark:text-slate-400" title="Product Added Date">
                                  Add: {addStr}
                                </span>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                      {/* Writer's and Linker's Remarks cell */}
                      <td className="px-3 py-3.5 text-center whitespace-nowrap">
                        {(writerRemarks || linkerRemarks) ? (
                          <button
                            onClick={() => {
                              const writerInfo = getWriterRemarksInfo(a);
                              const linkerInfo = getLinkerRemarksInfo(a);
                              setSelectedRemarks({
                                writer: writerInfo.remarks,
                                writerDate: writerInfo.date,
                                linker: linkerInfo.remarks,
                                linkerDate: linkerInfo.date,
                                productName: a.product.name
                              });
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-200 hover:text-indigo-650 dark:hover:text-sky-300 hover:border-indigo-300 dark:hover:border-sky-500/50 hover:bg-indigo-50/50 dark:hover:bg-slate-700/60 transition-all text-[11px] font-bold cursor-pointer shadow-2xs"
                          >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                            </svg>
                            View
                          </button>
                        ) : (
                          <span className="text-slate-300 dark:text-slate-600 font-semibold text-xs">-</span>
                        )}
                      </td>
                      <td className="px-2 py-3.5 text-center whitespace-nowrap">
                        {a.articleLink ? (
                          <a href={ensureExternalUrl(a.articleLink)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60 transition shadow-2xs">
                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" /></svg>
                          </a>
                        ) : (
                          <span className="text-[12px] font-bold text-slate-300 dark:text-slate-600">--</span>
                        )}
                      </td>
                      {(currentUserRole === "SUPER_ADMIN" || currentUserRole === "ADMIN" || currentUserRole === "TEAM_LEAD" || currentUserRole === "WRITER") && (
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="flex items-center gap-1.5 flex-nowrap">
                            {/* View Product Details button */}
                            {a.product && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedProduct({
                                    ...a.product,
                                    article: {
                                      id: a.id,
                                      status: a.status,
                                      priority: a.priority,
                                      articleLink: a.articleLink,
                                      startedAt: a.startedAt,
                                      completedAt: a.completedAt,
                                      productCreatedAt: a.productCreatedAt,
                                      writer: a.writer,
                                    },
                                  });
                                }}
                                title="View Product Details"
                                aria-label="View Product Details"
                                className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-blue-200 dark:border-blue-800/70 bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/70 hover:border-blue-300 dark:hover:border-blue-700 transition-all cursor-pointer shadow-2xs shrink-0"
                              >
                                <Info className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {/* If current user is the assigned writer of this article */}
                            {isMyArticle(a) && (
                              <>
                                {/* While IN_PROGRESS: do not show Update option. Instead provide direct Continue link to workspace */}
                                {status === "IN_PROGRESS" && (
                                  <Link
                                    href={`/?articleId=${a.id}`}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#6D8196]/30 dark:border-sky-500/30 bg-[#6D8196]/15 dark:bg-sky-950/40 text-[#3D4F61] dark:text-sky-300 hover:bg-[#6D8196]/25 dark:hover:bg-sky-900/40 transition-all text-[11px] font-bold whitespace-nowrap cursor-pointer shadow-2xs shrink-0"
                                  >
                                    <PlayCircle className="w-3.5 h-3.5" />
                                    Continue
                                  </Link>
                                )}
                                {status === "REDO" && (
                                  <>
                                    {!a.startedAt ? (
                                      hasActiveRevision || hasActiveWriting ? (
                                        <button
                                          type="button"
                                          disabled
                                          title={
                                            hasActiveRevision
                                              ? `Complete your active revision for "${activeRevisionArticle?.product?.name || "another article"}" before starting another.`
                                              : `Complete your in-progress article for "${activeWritingArticle?.product?.name || "another article"}" before starting a revision.`
                                          }
                                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 text-[11px] font-bold whitespace-nowrap cursor-not-allowed shadow-none shrink-0"
                                        >
                                          <Lock className="w-3.5 h-3.5" />
                                          Start Revision
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => handleStartRevision(a.id)}
                                          disabled={startingRevisionId === a.id}
                                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/60 transition-all text-[11px] font-bold whitespace-nowrap cursor-pointer disabled:opacity-50 shrink-0"
                                        >
                                          <PlayCircle className="w-3.5 h-3.5" />
                                          {startingRevisionId === a.id ? "Starting..." : "Start Revision"}
                                        </button>
                                      )
                                    ) : (
                                      <button
                                        onClick={() => {
                                          setUpdatingArticle(a);
                                          setUpdateLink(a.articleLink || "");
                                        }}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/60 transition-all text-[11px] font-bold whitespace-nowrap cursor-pointer shrink-0"
                                      >
                                        <FileText className="w-3.5 h-3.5" />
                                        Update
                                      </button>
                                    )}
                                  </>
                                )}

                                {/* After COMPLETED or UPDATED: show the Update option so writer can update the article link */}
                                {(status === "COMPLETED" || status === "UPDATED") && (
                                  <button
                                    onClick={() => {
                                      setUpdatingArticle(a);
                                      setUpdateLink(a.articleLink || "");
                                      setUpdateReason("");
                                    }}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-all text-[11px] font-bold whitespace-nowrap cursor-pointer shadow-2xs shrink-0"
                                  >
                                    <FileText className="w-3.5 h-3.5" />
                                    Update
                                  </button>
                                )}

                                {/* Approved article edit request flow for assigned writer */}
                                {status === "APPROVED" && (
                                  <>
                                    {a.specialApprovalRequested ? (
                                      <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 shadow-2xs shrink-0">
                                        <Clock className="w-3 h-3 text-amber-600 animate-spin" />
                                        Edit Requested
                                      </span>
                                    ) : (
                                      <button
                                        onClick={() => {
                                          setRequestingUpdateArticle(a);
                                          setRequestEditReason("");
                                        }}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-all text-[11px] font-bold whitespace-nowrap cursor-pointer shadow-2xs shrink-0"
                                      >
                                        <RotateCcw className="w-3.5 h-3.5" />
                                        Request Edit
                                      </button>
                                    )}
                                  </>
                                )}
                              </>
                            )}

                            {/* Write button for PENDING articles: ONLY for regular WRITERS */}
                            {status === "PENDING" && currentUserRole === "WRITER" && (!a.writer || a.writer.id === currentUserId) && (
                              <button
                                disabled={hasActiveAssignment}
                                onClick={async () => {
                                  if (!currentUserId) return;
                                  try {
                                    const res = await fetch(`/api/articles/${a.id}`, {
                                      method: "PATCH",
                                      headers: { "Content-Type": "application/json" },
                                      body: JSON.stringify({ status: "IN_PROGRESS", writerId: currentUserId, callerId: currentUserId }),
                                    });
                                    if (res.ok) {
                                      toast.success("Started writing! Redirecting to workspace...");
                                      router.push("/?tab=write");
                                    } else {
                                      const err = await res.json();
                                      toast.error(err.error || "Failed to start writing");
                                    }
                                  } catch {
                                    toast.error("Failed to start writing");
                                  }
                                }}
                                title={
                                  hasActiveAssignment
                                    ? "Complete or pause your active article before continuing another"
                                    : a.writer?.id === currentUserId
                                      ? "Continue writing this pending article"
                                      : "Claim and start writing"
                                }
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap transition-all shrink-0 ${!hasActiveAssignment
                                    ? "bg-[#6D8196] text-white hover:bg-[#5A6D81] cursor-pointer shadow-xs"
                                    : "bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed"
                                  }`}
                              >
                                <PlayCircle className="w-3.5 h-3.5" />
                                {a.writer?.id === currentUserId ? "Continue" : "Write"}
                              </button>
                            )}

                            {/* Manager Actions (Super Admin, Admin, Team Lead) */}
                            {(currentUserRole === "SUPER_ADMIN" || currentUserRole === "ADMIN" || currentUserRole === "TEAM_LEAD") && (
                              <>
                                {a.specialApprovalRequested && (
                                  <>
                                    <button
                                      onClick={async () => {
                                        const isPauseHold = status === "IN_PROGRESS" || status === "REDO";
                                        try {
                                          const res = await fetch("/api/approvals", {
                                            method: "POST",
                                            headers: { "Content-Type": "application/json" },
                                            body: JSON.stringify({
                                              articleId: a.id,
                                              reason: a.specialApprovalRequestReason || (isPauseHold ? "Approved to pause as Pending" : "Approved edit request"),
                                              action: "APPROVE",
                                            }),
                                          });
                                          if (!res.ok) {
                                            const errData = await res.json().catch(() => ({}));
                                            throw new Error(errData.error || "Failed to approve request");
                                          }
                                          toast.success(
                                            isPauseHold
                                              ? `Approved! "${a.product?.name}" moved to Pending so ${a.writer?.name || "the writer"} can continue anytime.`
                                              : `Unlocked article for ${a.writer?.name || "writer"} to edit!`
                                          );
                                          fetchArticlesList();
                                        } catch (e: any) {
                                          toast.error(e.message || "Failed to approve request");
                                        }
                                      }}
                                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-all text-[11px] font-bold whitespace-nowrap cursor-pointer shadow-2xs shrink-0"
                                      title={
                                        a.specialApprovalRequestReason
                                          ? `Writer note: "${a.specialApprovalRequestReason}"`
                                          : status === "IN_PROGRESS" || status === "REDO"
                                            ? "Approve special approval & move to Pending"
                                            : "Approve writer's edit request"
                                      }
                                    >
                                      <Check className="w-3 h-3 stroke-[3]" />
                                      {status === "IN_PROGRESS" || status === "REDO" ? "Approve Pending" : "Approve Edit"}
                                    </button>
                                    <button
                                      onClick={async () => {
                                        try {
                                          const res = await fetch("/api/approvals", {
                                            method: "POST",
                                            headers: { "Content-Type": "application/json" },
                                            body: JSON.stringify({
                                              articleId: a.id,
                                              reason: `Declined by ${currentUserRole === "SUPER_ADMIN" ? "Super Admin" : currentUserRole === "ADMIN" ? "Admin" : "Team Lead"}`,
                                              action: "REJECT",
                                            }),
                                          });
                                          if (!res.ok) {
                                            const errData = await res.json().catch(() => ({}));
                                            throw new Error(errData.error || "Failed to decline request");
                                          }
                                          toast.success("Special approval request declined.");
                                          fetchArticlesList();
                                        } catch (e: any) {
                                          toast.error(e.message || "Failed to decline request");
                                        }
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/60 transition-all text-[11px] font-bold whitespace-nowrap cursor-pointer shadow-2xs shrink-0"
                                      title="Decline writer's special approval request"
                                    >
                                      <X className="w-3 h-3" />
                                      Decline Request
                                    </button>
                                  </>
                                )}

                                {/* Flag for Update: on APPROVED articles only, Team Lead can assign a writer to update it */}
                                {status === "APPROVED" && (
                                  <button
                                    onClick={() => {
                                      setFlaggingArticle(a);
                                      setSelectedAssignee(a.writer ? String(a.writer.id) : "");
                                      setFlagInstructions("");
                                    }}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/60 hover:border-amber-300 dark:hover:border-amber-700 transition-all text-[11px] font-bold whitespace-nowrap cursor-pointer shadow-2xs shrink-0"
                                    title="Raise flag to writer that this approved article needs an update"
                                  >
                                    <Flag className="w-3.5 h-3.5 text-amber-600" />
                                    Flag for Update
                                  </button>
                                )}

                                {/* Super Admin / Admin / Team Lead: Release Pending to Site Pool & Assign/Change Writer */}
                                {isManager && status === "PENDING" && a.writer?.id && (
                                  <button
                                    type="button"
                                    onClick={() => setReleasingArticle(a)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-teal-200 dark:border-teal-800/60 bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/60 hover:border-teal-300 dark:hover:border-teal-700 transition-all text-[11px] font-bold whitespace-nowrap cursor-pointer shadow-2xs shrink-0"
                                    title={`Release "${a.product?.name}" so any writer on ${a.product?.site?.name || "this site"} can write it`}
                                  >
                                    <Globe className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                                    Release
                                  </button>
                                )}

                                {isManager && (
                                  <button
                                    onClick={() => {
                                      setChangingWriterArticle(a);
                                      setSelectedNewWriterId(a.writer ? String(a.writer.id) : "");
                                      setSyncWriterHistory(isSuperAdmin);
                                    }}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 hover:border-indigo-300 dark:hover:border-indigo-700 transition-all text-[11px] font-bold whitespace-nowrap cursor-pointer shadow-2xs shrink-0"
                                    title={status === "PENDING" && !a.writer?.id ? "Assign pending article to a specific writer" : "Assign or change article writer"}
                                  >
                                    <UserPlus className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                                    {status === "PENDING" && !a.writer?.id ? "Assign" : "Change Writer"}
                                  </button>
                                )}

                                <Link
                                  href={`/articles/${a.id}-${generateSlug(a.product.name)}`}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#CBCBCB] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#4A4A4A] dark:text-slate-200 hover:text-[#6D8196] dark:hover:text-sky-300 hover:border-[#6D8196] dark:hover:border-sky-500/50 hover:bg-[#FAF9F5] dark:hover:bg-slate-700/60 transition-all text-[11px] font-semibold whitespace-nowrap cursor-pointer shadow-2xs"
                                >
                                  <FileText className="w-3.5 h-3.5" />
                                  Details
                                </Link>
                              </>
                            )}

                            {/* Writer who isn't the assigned writer but article is completed/approved */}
                            {currentUserRole === "WRITER" && a.writer?.id !== currentUserId && (status === "IN_PROGRESS" || status === "REDO" || status === "COMPLETED" || status === "APPROVED") && (
                              <Link
                                href={`/articles/${a.id}-${generateSlug(a.product.name)}`}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#CBCBCB] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#4A4A4A] dark:text-slate-200 hover:text-[#6D8196] dark:hover:text-sky-300 hover:border-[#6D8196] dark:hover:border-sky-500/50 hover:bg-[#FAF9F5] dark:hover:bg-slate-700/60 transition-all text-[11px] font-semibold whitespace-nowrap cursor-pointer shadow-2xs"
                              >
                                <FileText className="w-3.5 h-3.5" />
                                Details
                              </Link>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {renderPagination()}
          </div>
        )}
      </div>

      {/* Writer update modal */}
      {updatingArticle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-md border border-slate-100 dark:border-slate-800">
            <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2 mb-1">
                {updatingArticle.status === "REDO" ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900/60">
                    Needs Changes
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900/60">
                    Completed
                  </span>
                )}
                {(updatingArticle as any).priority === "HIGH" && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900/60 animate-pulse">
                    <Flame className="w-2.5 h-2.5" /> HIGH PRIORITY
                  </span>
                )}
              </div>
              <h2 className="text-[15px] font-bold text-slate-900 dark:text-slate-100">{updatingArticle.product.name}</h2>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">{updatingArticle.product.site.name}</p>
            </div>
            <div className="px-6 py-5 space-y-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide mb-1.5">
                  Updated Article Link <span className="text-rose-500">*</span>
                </label>
                <input
                  type="url"
                  value={updateLink}
                  onChange={(e) => setUpdateLink(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 transition"
                />
              </div>

              {currentUserRole === "WRITER" && updatingArticle.status !== "REDO" && updatingArticle.status !== "COMPLETED" && (
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide mb-1.5">
                    Reason for Update <span className="text-rose-500">* (Admin / Super Admin Approval Required)</span>
                  </label>
                  <textarea
                    rows={3}
                    value={updateReason}
                    onChange={(e) => setUpdateReason(e.target.value)}
                    placeholder="Provide a clear reason why this article link is being updated..."
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 transition resize-none font-medium"
                  />
                </div>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => { setUpdatingArticle(null); setUpdateLink(""); setUpdateReason(""); }}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold text-sm hover:bg-slate-50 dark:hover:bg-slate-800 transition"
                >
                  Cancel
                </button>
                <button
                  disabled={submittingUpdate || !updateLink.trim() || (currentUserRole === "WRITER" && updatingArticle.status !== "REDO" && updatingArticle.status !== "COMPLETED" && !updateReason.trim())}
                  onClick={async () => {
                    if (!updateLink.trim() || !currentUserId) return;
                    const isWriterRequestingUpdate = currentUserRole === "WRITER" && updatingArticle.status !== "REDO" && updatingArticle.status !== "COMPLETED";
                    if (isWriterRequestingUpdate && !updateReason.trim()) {
                      toast.error("Please provide a reason for the update.");
                      return;
                    }
                    setSubmittingUpdate(true);
                    try {
                      const res = await fetch(`/api/articles/${updatingArticle.id}`, {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          articleLink: updateLink,
                          ...(isWriterRequestingUpdate ? {
                            specialApprovalRequested: true,
                            specialApprovalRequestReason: updateReason.trim(),
                            notes: `Requested update approval: ${updateReason.trim()}`
                          } : {
                            status: "COMPLETED",
                          }),
                          callerId: currentUserId,
                        }),
                      });
                      if (!res.ok) {
                        const d = await res.json();
                        toast.error(d.error || "Failed to update article.");
                        return;
                      }
                      toast.success(
                        isWriterRequestingUpdate
                          ? "Update request submitted! Admin/SuperAdmin approval pending."
                          : "Article updated successfully!"
                      );
                      setUpdatingArticle(null);
                      setUpdateLink("");
                      setUpdateReason("");
                      // Refresh articles list
                      await fetchArticlesList();
                    } catch {
                      toast.error("Something went wrong.");
                    } finally {
                      setSubmittingUpdate(false);
                    }
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-sm hover:bg-indigo-700 transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {submittingUpdate ? "Submitting..." : (currentUserRole === "WRITER" && updatingArticle.status !== "REDO" && updatingArticle.status !== "COMPLETED") ? "Request Approval" : "Submit Update"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Request Edit Permission Modal on Approved Article */}
      {requestingUpdateArticle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-100 dark:border-slate-800 animate-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto">
            <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <RotateCcw className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  Request Edit on Approved Article
                </h3>
                <p className="text-[11px] text-slate-400 dark:text-slate-500 font-medium mt-0.5">
                  Team Lead permission required to reopen approved articles
                </p>
              </div>
              <button
                onClick={() => {
                  setRequestingUpdateArticle(null);
                  setRequestEditReason("");
                }}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition cursor-pointer p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 py-5 space-y-4">
              <div className="p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 rounded-xl">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Target Article</span>
                <p className="text-xs font-bold text-slate-900 dark:text-slate-100 mt-0.5">{requestingUpdateArticle.product.name}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">{requestingUpdateArticle.product.site.name}</p>
              </div>

              <div className="p-3 bg-amber-50/80 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-900/50 rounded-xl text-xs text-amber-900 dark:text-amber-200 leading-relaxed font-medium">
                Once submitted, your Team Lead will receive this request. Once approved by your Team Lead, this article will be unlocked so you can make and resubmit the necessary revisions.
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                  Reason for Update / Changes Needed <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={3}
                  value={requestEditReason}
                  onChange={(e) => setRequestEditReason(e.target.value)}
                  placeholder="Explain why this approved article needs updating (e.g. broken link, product detail correction, new guidelines)..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition resize-none font-medium placeholder-slate-400 dark:placeholder-slate-500"
                />
              </div>

              <div className="flex gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  onClick={() => {
                    setRequestingUpdateArticle(null);
                    setRequestEditReason("");
                  }}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold text-xs hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSendEditRequest}
                  disabled={submittingEditRequest || !requestEditReason.trim()}
                  className="flex-1 py-2.5 rounded-xl bg-[#6D8196] hover:bg-[#5A6D81] text-white font-bold text-xs transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shadow-xs"
                >
                  {submittingEditRequest ? "Submitting..." : "Send Request to TL"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Flag Approved Article for Update Modal */}
      {flaggingArticle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-100 dark:border-slate-800 animate-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto">
            <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Flag className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  Flag Approved Article for Update
                </h3>
                <p className="text-[11px] text-slate-400 dark:text-slate-500 font-medium mt-0.5">
                  Raise a flag to writer that this approved article requires revisions
                </p>
              </div>
              <button
                onClick={() => {
                  setFlaggingArticle(null);
                  setSelectedAssignee("");
                  setFlagInstructions("");
                }}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition cursor-pointer p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 py-5 space-y-4">
              {/* Product Info */}
              <div className="p-3.5 bg-slate-50 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 rounded-xl space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Target Article</span>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">{flaggingArticle.product.name}</p>
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-medium">
                  <span className="bg-white dark:bg-slate-700 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-600 text-[10px] font-bold text-slate-700 dark:text-slate-200">
                    {flaggingArticle.product.site.name}
                  </span>
                  <span>·</span>
                  <span>Original Writer: <strong className="text-slate-700 dark:text-slate-200">{flaggingArticle.writer?.name || "Unassigned"}</strong></span>
                </div>
              </div>

              {/* Writer Assignment */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Assign Update To Writer <span className="text-rose-500">*</span>
                </label>
                <CustomSelect
                  value={selectedAssignee}
                  onChange={(val) => setSelectedAssignee(val)}
                  placeholder="-- Choose Writer --"
                  portal={true}
                  triggerClassName="w-full px-3.5 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-amber-400 focus:border-amber-500 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 shadow-2xs"
                  options={[
                    ...(flaggingArticle.writer && !teamMembers.some((m) => m.id === flaggingArticle.writer?.id)
                      ? [
                        {
                          value: String(flaggingArticle.writer.id),
                          label: `${flaggingArticle.writer.name} (Original Author)`,
                        },
                      ]
                      : []),
                    ...teamMembers.map((member) => ({
                      value: String(member.id),
                      label: `${member.name}${flaggingArticle.writer?.id === member.id ? " (Original Author)" : ` (${member.email})`}`,
                    })),
                  ]}
                />
              </div>

              {/* Instructions / Reason for Update */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Update Instructions & Feedback <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={3}
                  value={flagInstructions}
                  onChange={(e) => setFlagInstructions(e.target.value)}
                  placeholder="Specify what needs to be updated (e.g. broken article link, price changes, client requests new GEO link)..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition resize-none font-medium placeholder-slate-400 dark:placeholder-slate-500"
                />
              </div>

              <div className="p-3 bg-amber-50/80 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-900/50 rounded-xl text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed font-medium">
                This will unlock the article back to <strong>In Progress</strong> for the selected writer, log your instructions, and notify them immediately.
              </div>

              <div className="flex gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  onClick={() => {
                    setFlaggingArticle(null);
                    setSelectedAssignee("");
                    setFlagInstructions("");
                  }}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold text-xs hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleFlagApprovedArticle}
                  disabled={submittingFlag || !selectedAssignee || !flagInstructions.trim()}
                  className="flex-1 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shadow-xs"
                >
                  {submittingFlag ? "Raising Flag..." : "Raise Flag & Unlock"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* View Remarks Modal */}
      {selectedRemarks && (
        <div
          onClick={() => setSelectedRemarks(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 animate-in fade-in duration-200"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl w-full max-w-md overflow-hidden border border-slate-100 dark:border-slate-800 animate-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto"
          >
            <div className="px-4 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
              <h2 className="text-xs font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wider">Remarks: {selectedRemarks.productName}</h2>
              <button onClick={() => setSelectedRemarks(null)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="p-6 space-y-4">
              {selectedRemarks.writer && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 uppercase tracking-wider">
                      Writer Remarks
                    </span>
                    {selectedRemarks.writerDate && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800 px-2 py-0.5 rounded-md border border-slate-200/60 dark:border-slate-700 shadow-2xs">
                        <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
                        {formatRemarkDate(selectedRemarks.writerDate)}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 p-3 rounded-xl border border-slate-100 dark:border-slate-700 whitespace-pre-wrap leading-relaxed font-medium">
                    {selectedRemarks.writer}
                  </p>
                </div>
              )}
              {selectedRemarks.linker && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60 uppercase tracking-wider">
                      Linker Remarks
                    </span>
                    {selectedRemarks.linkerDate && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800 px-2 py-0.5 rounded-md border border-slate-200/60 dark:border-slate-700 shadow-2xs">
                        <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
                        {formatRemarkDate(selectedRemarks.linkerDate)}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 p-3 rounded-xl border border-slate-100 dark:border-slate-700 whitespace-pre-wrap leading-relaxed font-medium">
                    {selectedRemarks.linker}
                  </p>
                </div>
              )}
            </div>
            <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60 flex justify-end">
              <button
                onClick={() => setSelectedRemarks(null)}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-lg text-xs font-bold transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
      {changingWriterArticle && (() => {
        const targetSiteId = changingWriterArticle.product?.site?.id;
        const targetSiteName = changingWriterArticle.product?.site?.name || "this site";
        const isPendingArticle = normalizeArticleStatus(changingWriterArticle.status, changingWriterArticle.articleLink) === "PENDING";

        const writerOptions = allUsersList
          .filter((u) => {
            const roleSet = new Set([
              (u.role || "").toUpperCase(),
              ...(Array.isArray(u.roles) ? u.roles.map((r) => String(r).toUpperCase()) : []),
            ]);
            const hasRole =
              roleSet.has("WRITER") ||
              roleSet.has("TEAM_LEAD") ||
              roleSet.has("ADMIN") ||
              roleSet.has("SUPER_ADMIN");
            const hasSiteWrite = Boolean(
              targetSiteId &&
                u.siteAccess?.some(
                  (sa: any) =>
                    String(sa.siteId) === String(targetSiteId) &&
                    (sa.canWrite || (sa.role || "").toUpperCase() === "WRITER")
                )
            );
            return hasRole || hasSiteWrite;
          })
          .map((u) => {
            const hasSiteAccess = Boolean(
              targetSiteId &&
                u.siteAccess?.some((sa: any) => String(sa.siteId) === String(targetSiteId))
            );
            return {
              user: u,
              hasSiteAccess,
            };
          })
          .sort((a, b) => Number(b.hasSiteAccess) - Number(a.hasSiteAccess) || a.user.name.localeCompare(b.user.name));

        return (
          <div
            onClick={() => !submittingWriterChange && !submittingRelease && setChangingWriterArticle(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in duration-150"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-100 dark:border-slate-800 animate-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto"
            >
              <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <UserPlus className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    {isPendingArticle && !changingWriterArticle.writer?.id
                      ? "Assign Pending Article"
                      : "Assign / Change Article Writer"}
                  </h3>
                  <p className="text-[11px] text-slate-400 font-medium mt-0.5 truncate max-w-[280px]">
                    {changingWriterArticle.product.name} · {targetSiteName}
                  </p>
                </div>
                <button
                  onClick={() => setChangingWriterArticle(null)}
                  disabled={submittingWriterChange || submittingRelease}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="px-6 py-5 space-y-4">
                <div className="p-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 rounded-xl text-xs flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Current Assignment</span>
                    <p className="font-bold text-slate-800 dark:text-slate-100 mt-0.5">
                      {changingWriterArticle.writer?.name || `Open Pool (Any writer on ${targetSiteName})`}
                    </p>
                  </div>
                  {isPendingArticle && changingWriterArticle.writer?.id && (
                    <button
                      type="button"
                      onClick={() => handleReleaseToSitePool(changingWriterArticle)}
                      disabled={submittingRelease || submittingWriterChange}
                      className="px-2.5 py-1.5 rounded-lg bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/60 text-[11px] font-bold transition cursor-pointer inline-flex items-center gap-1 shrink-0 disabled:opacity-50"
                      title={`Release to ${targetSiteName} pool so any writer on ${targetSiteName} can write`}
                    >
                      <Globe className="w-3 h-3" />
                      {submittingRelease ? "Releasing..." : "Release to Site"}
                    </button>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    Assign To User <span className="text-rose-500">*</span>
                  </label>
                  <CustomSelect
                    value={selectedNewWriterId}
                    onChange={(val) => setSelectedNewWriterId(val)}
                    placeholder="Select writer..."
                    searchable={true}
                    searchPlaceholder="Search writer or site access..."
                    options={writerOptions.map(({ user: u, hasSiteAccess }) => ({
                      value: u.id,
                      label: `${u.name} (${u.role.replace(/_/g, " ")}${hasSiteAccess ? ` · On ${targetSiteName}` : ""})`,
                    }))}
                  />
                </div>

                {isSuperAdmin && (
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={syncWriterHistory}
                      onChange={(e) => setSyncWriterHistory(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    Also update writer in past History records
                  </label>
                )}

                <div className="flex gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    onClick={() => setChangingWriterArticle(null)}
                    disabled={submittingWriterChange || submittingRelease}
                    className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold text-xs hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleChangeArticleWriter}
                    disabled={submittingWriterChange || submittingRelease || !selectedNewWriterId || selectedNewWriterId === changingWriterArticle.writer?.id}
                    className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shadow-xs"
                  >
                    {submittingWriterChange ? "Saving..." : "Assign Writer"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {releasingArticle && (
        <div
          onClick={() => !submittingRelease && setReleasingArticle(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-100 dark:border-slate-800 animate-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto"
          >
            <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Globe className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  Release Article to Site Writers
                </h3>
                <p className="text-[11px] text-slate-400 font-medium mt-0.5 truncate max-w-[280px]">
                  {releasingArticle.product.name} · {releasingArticle.product.site?.name}
                </p>
              </div>
              <button
                onClick={() => setReleasingArticle(null)}
                disabled={submittingRelease}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 py-5 space-y-4">
              <div className="p-3.5 bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200/80 dark:border-teal-800/60 rounded-xl text-xs text-teal-900 dark:text-teal-100 leading-relaxed space-y-1">
                <p className="font-bold">
                  Release from {releasingArticle.writer?.name || "current writer"} to {releasingArticle.product?.site?.name || "site"} pool?
                </p>
                <p className="text-[11px] text-teal-800 dark:text-teal-200">
                  Any active writer assigned to <strong>{releasingArticle.product?.site?.name || "this site"}</strong> will see this product in their Pending list and can claim and write it.
                </p>
              </div>

              <div className="flex gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setReleasingArticle(null)}
                  disabled={submittingRelease}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold text-xs hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleReleaseToSitePool(releasingArticle)}
                  disabled={submittingRelease}
                  className="flex-1 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs transition disabled:opacity-50 cursor-pointer shadow-xs"
                >
                  {submittingRelease ? "Releasing..." : "Confirm Release"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {selectedProduct && (
        <AssignmentDetailsModal
          product={selectedProduct as any}
          currentUserRole={currentUserRole}
          currentUserId={session?.user?.id}
          onClose={() => setSelectedProduct(null)}
          onUpdate={() => fetchArticlesList()}
        />
      )}
    </div>
  );
}

export default function ArticlesPage() {
  return (
    <Suspense fallback={
      <div className="flex justify-center py-20 min-h-screen">
        <div className="w-8 h-8 border-4 border-indigo-100 border-t-indigo-500 rounded-full animate-spin" />
      </div>
    }>
      <ArticlesContent />
    </Suspense>
  );
}
