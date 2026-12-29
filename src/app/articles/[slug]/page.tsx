/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState, useRef, useMemo } from "react";
import { useRouter, useParams } from "next/navigation";
import { formatShortId } from "@/lib/utils";
import {
  FileText,
  LayoutGrid,
  Globe,
  ExternalLink,
  Copy,
  Clock,
  CheckCircle2,
  Flag,
  Lock,
  Shield,
  User,
  Calendar,
  ArrowLeft,
  AlertTriangle,
  Flame,
  Check,
  X,
  TrendingUp,
  Tag,
  Link as LinkIcon,
  MessageSquare,
  History as HistoryIcon,
  PenTool,
  RotateCcw,
  ClipboardCheck,
  UserPlus,
} from "lucide-react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useChat } from "@/context/ChatContext";
import { toast } from "react-hot-toast";
import { consolidateLinkLogs } from "@/lib/utils";
import LoadingScreen from "@/components/LoadingScreen";
import CustomSelect from "@/components/CustomSelect";
import FormattedRemarks, { formatRemarkDate } from "@/components/FormattedRemarks";
import { getCountryFlag, COUNTRY_NAMES, parseSiteCountries, clampArticlesPerProduct } from "@/lib/geo-constants";
import { normalizeArticleStatus } from "@/lib/article-status";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";

interface Article {
  id: string;
  status: "PENDING" | "IN_PROGRESS" | "COMPLETED" | "APPROVED" | "REDO" | "REDIRECTED" | "UPDATED";
  articleLink?: string;
  country?: string;
  startedAt?: string;
  completedAt?: string;
  writingTimeMin?: number;
  updateTimeMin?: number;
  productCreatedAt?: string;
  updatedAt: string;
  priority: "LOW" | "MEDIUM" | "HIGH";
  specialApprovalRequested?: boolean;
  specialApprovalRequestReason?: string;
  product: {
    id: string;
    name: string;
    country?: string;
    trendLink?: string;
    previewLink?: string;
    remarks?: string;
    productCategory?: string;
    trendLevel?: string;
    site: {
      id: string;
      name: string;
      allowCountrySpecific?: boolean;
      articlesPerProduct?: number;
      countries?: string | string[] | null;
    };
    category: { id: string; name: string };
    addedBy: { id?: string; name: string; role?: string };
    addedAt: string;
    articles?: Array<{
      id: string;
      country?: string | null;
      status: string;
      articleLink?: string | null;
      writerId?: string | null;
      updatedAt?: string;
      writer?: { id: string; name: string } | null;
    }>;
    linkLogs: {
      id: string;
      affiliateName: string;
      affiliateLink: string;
      bridgePageLink?: string;
      buyLink?: string;
      status: string;
      linkerRemarks?: string;
      geos: { geo: string }[];
      addedBy: { name: string };
      addedAt: string;
    }[];
  };
  writer?: { id: string; name: string; email?: string; image?: string };
  reviews: {
    id: string;
    suggestion?: string;
    approved: boolean;
    reviewedBy: { id: string; name: string };
    reviewedAt: string;
  }[];
  specialApproval?: { reason: string; approvedBy: { name: string }; approvedAt: string };
  history: {
    id: string;
    notes: string;
    oldStatus?: string;
    newStatus?: string;
    updatedAt: string;
    updatedBy: { id: string; name: string };
  }[];
}

const ensureExternalUrl = (url: unknown) => {
  if (!url || typeof url !== "string") return "";
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
};

const safeFormatDate = (d?: string | Date | null) => {
  if (!d) return "-";
  try {
    const parsed = new Date(d);
    if (isNaN(parsed.getTime())) return "-";
    return parsed.toLocaleString([], { dateStyle: "short", timeStyle: "short" });
  } catch {
    return "-";
  }
};

const getInitials = (name?: string) => {
  if (!name) return "??";
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .substring(0, 2)
    .toUpperCase();
};

export default function ArticleDetailPage({ params }: { params?: Promise<{ slug: string }> | { slug: string } } = {}) {
  const routeParams = useParams();
  const router = useRouter();

  // Safely extract raw slug from useParams or params prop without suspending or crashing
  const rawSlug = useMemo(() => {
    if (typeof routeParams?.slug === "string") return routeParams.slug;
    if (Array.isArray(routeParams?.slug)) return routeParams.slug[0] || "";
    if (params && typeof (params as any).slug === "string") return (params as any).slug;
    return "";
  }, [routeParams, params]);

  const id = useMemo(() => {
    if (!rawSlug) return "";
    return String(rawSlug).split("-")[0].trim();
  }, [rawSlug]);

  const [article, setArticle] = useState<Article | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [currentUserRole, setCurrentUserRole] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [remark, setRemark] = useState("");
  const [redoPriority, setRedoPriority] = useState<"LOW" | "MEDIUM" | "HIGH">("MEDIUM");
  const [submittingReview, setSubmittingReview] = useState(false);
  const [editLinkMode, setEditLinkMode] = useState(false);
  const [newLinkValue, setNewLinkValue] = useState("");
  const [updateReason, setUpdateReason] = useState("");
  const [updatingLink, setUpdatingLink] = useState(false);
  const [updatingCountry, setUpdatingCountry] = useState(false);
  const [showFlagModal, setShowFlagModal] = useState(false);
  const [flagReason, setFlagReason] = useState("");
  const [submittingFlag, setSubmittingFlag] = useState(false);
  const [allUsers, setAllUsers] = useState<{ id: string; name: string; email: string; role: string; roles?: string[]; siteAccess?: any[] }[]>([]);
  const [showChangeAddedByModal, setShowChangeAddedByModal] = useState(false);
  const [newAddedById, setNewAddedById] = useState("");
  const [syncAddedByHistory, setSyncAddedByHistory] = useState(true);
  const [savingAddedBy, setSavingAddedBy] = useState(false);
  const [showChangeWriterModal, setShowChangeWriterModal] = useState(false);
  const [newWriterId, setNewWriterId] = useState("");
  const [syncWriterHistory, setSyncWriterHistory] = useState(true);
  const [savingWriter, setSavingWriter] = useState(false);
  const [showChangeStatusModal, setShowChangeStatusModal] = useState(false);
  const [newArticleStatus, setNewArticleStatus] = useState("");
  const [statusChangeReason, setStatusChangeReason] = useState("");
  const [savingStatus, setSavingStatus] = useState(false);
  const [addingSlot, setAddingSlot] = useState(false);
  const { data: session, status } = useSession();
  const { openShareInChat } = useChat();

  const isSuperAdmin = currentUserRole === "SUPER_ADMIN";
  const canManageWriters =
    currentUserRole === "SUPER_ADMIN" ||
    currentUserRole === "ADMIN" ||
    currentUserRole === "TEAM_LEAD";

  useEffect(() => {
    if (!canManageWriters || allUsers.length > 0) return;
    fetch("/api/users?scope=assignable")
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        if (Array.isArray(data)) {
          setAllUsers(
            data.map((u: any) => ({
              id: u.id,
              name: u.name,
              email: u.email,
              role: u.role,
              roles: Array.isArray(u.roles) ? u.roles : [u.role],
              siteAccess: Array.isArray(u.siteAccess) ? u.siteAccess : [],
            }))
          );
        }
      })
      .catch(() => { });
  }, [canManageWriters, allUsers.length]);

  const reloadArticleDetails = async () => {
    if (!id || !currentUserId) return;
    const res = await fetch(`/api/articles/${id}?userId=${currentUserId}`);
    if (res.ok) {
      const data = await res.json();
      if (data && !data.error) {
        setArticle(data);
      }
    }
  };

  useRealtimeSync((msg) => {
    if (!article) return;
    const targetArticleId = msg.data?.id;
    const targetProductId = msg.data?.productId || (msg.type === "PRODUCT_UPDATED" ? msg.data?.id : undefined);
    const productIds: string[] = Array.isArray(msg.data?.productIds) ? msg.data.productIds : [];
    const currentProductId = article.product?.id;
    const matchesCurrent =
      (!targetArticleId && !targetProductId && productIds.length === 0) ||
      targetArticleId === article.id ||
      (targetProductId && currentProductId && targetProductId === currentProductId) ||
      (currentProductId && productIds.includes(currentProductId));

    if (matchesCurrent) {
      reloadArticleDetails();
    }
  });

  const handleChangeAddedBy = async () => {
    if (!article?.product?.id || !newAddedById || !currentUserId) return;
    setSavingAddedBy(true);
    try {
      const res = await fetch(`/api/products/${article.product.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          addedById: newAddedById,
          syncHistory: syncAddedByHistory,
          callerId: currentUserId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to update Product Added By user");
      toast.success("Product Added By user updated!");
      setShowChangeAddedByModal(false);
      await reloadArticleDetails();
    } catch (e: any) {
      toast.error(e.message || "Failed to update Product Added By user");
    } finally {
      setSavingAddedBy(false);
    }
  };

  const handleChangeWriter = async () => {
    if (!article?.id || !newWriterId || !currentUserId) return;
    setSavingWriter(true);
    try {
      const res = await fetch(`/api/articles/${article.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          writerId: newWriterId,
          superAdminReassign: true,
          syncHistory: isSuperAdmin ? syncWriterHistory : false,
          callerId: currentUserId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to change article writer");
      toast.success("Article writer updated!");
      setShowChangeWriterModal(false);
      await reloadArticleDetails();
    } catch (e: any) {
      toast.error(e.message || "Failed to change article writer");
    } finally {
      setSavingWriter(false);
    }
  };

  const handleReleaseToSitePool = async () => {
    if (!article?.id || !currentUserId) return;
    setSavingWriter(true);
    try {
      const res = await fetch(`/api/articles/${article.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          writerId: null,
          releaseToSitePool: true,
          superAdminReassign: true,
          callerId: currentUserId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to release article to site pool");
      toast.success(`"${product.name}" released - any writer on ${product.site?.name || "this site"} can now write it!`);
      setShowChangeWriterModal(false);
      await reloadArticleDetails();
    } catch (e: any) {
      toast.error(e.message || "Failed to release article to site pool");
    } finally {
      setSavingWriter(false);
    }
  };

  const handleAddArticleSlot = async (preferredCountry?: string) => {
    if (!article?.product?.id || addingSlot) return;
    setAddingSlot(true);
    try {
      const res = await fetch("/api/articles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: article.product.id,
          country: preferredCountry || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to add article slot");
      toast.success(
        `Added ${data.country ? `${data.country} ` : ""}article slot for "${product.name}"`
      );
      await reloadArticleDetails();
    } catch (e: any) {
      toast.error(e.message || "Failed to add article slot");
    } finally {
      setAddingSlot(false);
    }
  };

  const openChangeStatusModal = () => {
    if (!article) return;
    setNewArticleStatus(normalizeArticleStatus(article.status, article.articleLink));
    setStatusChangeReason("");
    setShowChangeStatusModal(true);
  };

  const handleChangeStatus = async () => {
    if (!article?.id || !newArticleStatus || !currentUserId) return;
    setSavingStatus(true);
    try {
      const trimmedReason = statusChangeReason.trim();
      const res = await fetch(`/api/articles/${article.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: newArticleStatus,
          superAdminStatusOverride: true,
          ...(trimmedReason ? { notes: trimmedReason, suggestion: trimmedReason } : {}),
          callerId: currentUserId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to change article status");
      toast.success(`Article status updated to ${data.status || newArticleStatus}!`);
      setShowChangeStatusModal(false);
      await reloadArticleDetails();
    } catch (e: any) {
      toast.error(e.message || "Failed to change article status");
    } finally {
      setSavingStatus(false);
    }
  };

  const handleCountryChange = async (newCountry: string) => {
    setUpdatingCountry(true);
    try {
      const res = await fetch(`/api/articles/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          country: newCountry || null,
          callerId: currentUserId,
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Failed to update country");
      }
      toast.success(newCountry ? `Country updated to ${newCountry}` : "Set to Default / Global");
      setArticle((prev) => (prev ? { ...prev, country: newCountry || undefined } : prev));
    } catch (e: any) {
      toast.error(e.message || "Failed to update country");
    } finally {
      setUpdatingCountry(false);
    }
  };

  useEffect(() => {
    const handleWorkspaceChanged = (e: any) => {
      if (e.detail?.role) {
        setCurrentUserRole(e.detail.role.toUpperCase());
      }
    };
    window.addEventListener("workspace-changed", handleWorkspaceChanged);
    window.addEventListener("workspaceRoleChanged", handleWorkspaceChanged);
    return () => {
      window.removeEventListener("workspace-changed", handleWorkspaceChanged);
      window.removeEventListener("workspaceRoleChanged", handleWorkspaceChanged);
    };
  }, []);

  useEffect(() => {
    if (status === "loading") return;

    if (status === "unauthenticated" || !session?.user) {
      // Cleanly redirect unauthenticated visitors to sign in
      const currentPath = typeof window !== "undefined" ? window.location.pathname : "/articles";
      router.push(`/auth/signin?callbackUrl=${encodeURIComponent(currentPath)}`);
      return;
    }

    if (!id) {
      setError("Invalid article link or ID specified in URL");
      setArticle(null);
      setLoading(false);
      return;
    }

    const uId = session.user.id;
    setCurrentUserId(uId);
    const storedRole = typeof window !== "undefined" ? localStorage.getItem("active_workspace_role") : null;
    const uRole = (storedRole || session.user.role || "WRITER").toUpperCase();
    setCurrentUserRole(uRole);

    fetch(`/api/articles/${id}?userId=${uId}`)
      .then(async (r) => {
        const data = await r.json().catch(() => ({}));
        if (!r.ok) {
          throw new Error(data.error || `Failed to fetch article details (Status ${r.status})`);
        }
        return data;
      })
      .then((data) => {
        if (!data || data.error) {
          setError(data?.error || "Failed to fetch article details");
          setArticle(null);
        } else {
          setArticle(data);
          if (data.priority) {
            setRedoPriority(data.priority);
          }
        }
      })
      .catch((err: any) => {
        setError(err.message || "Failed to fetch article details");
        setArticle(null);
      })
      .finally(() => setLoading(false));
  }, [id, router, session?.user, status]);

  useEffect(() => {
    if (article?.articleLink) {
      setNewLinkValue(article.articleLink);
    }
  }, [article?.articleLink]);

  useEffect(() => {
    if (article?.priority) {
      setRedoPriority(article.priority);
    }
  }, [article?.priority]);

  const redoPriorityDebounceRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    return () => {
      if (redoPriorityDebounceRef.current) {
        clearTimeout(redoPriorityDebounceRef.current);
      }
    };
  }, []);

  // Consolidate link logs using hook at component top-level to obey Rules of Hooks
  const consolidatedLinkLogs = useMemo(() => {
    return consolidateLinkLogs(article?.product?.linkLogs);
  }, [article?.product?.linkLogs]);

  const handleSetRedoPriority = (newPriority: "LOW" | "MEDIUM" | "HIGH") => {
    if (newPriority === redoPriority && newPriority === article?.priority) return;
    setRedoPriority(newPriority);

    if (redoPriorityDebounceRef.current) {
      clearTimeout(redoPriorityDebounceRef.current);
    }

    if (newPriority === article?.priority) {
      // Reverted back to saved priority; no network call needed
      return;
    }

    redoPriorityDebounceRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/articles/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ priority: newPriority, callerId: currentUserId }),
        });
        if (!res.ok) {
          const errData = await res.json();
          throw new Error(errData.error || "Failed to update priority");
        }
        const label = newPriority === "HIGH" ? "High" : newPriority === "MEDIUM" ? "Medium" : "Low";
        toast.success(`Priority updated to ${label}`, { id: "article-priority-toast" });

        // Refresh article so activity & audit trail stays updated and synchronized
        const ref = await fetch(`/api/articles/${id}?userId=${currentUserId}`);
        const fresh = await ref.json();
        if (!fresh.error) {
          setArticle(fresh);
        } else {
          setArticle((prev) => (prev ? { ...prev, priority: newPriority } : prev));
        }
      } catch (err: any) {
        toast.error(err.message || "Failed to update priority", { id: "article-priority-toast" });
        if (article?.priority) {
          setRedoPriority(article.priority);
        }
      }
    }, 400);
  };

  const handleReviewSubmit = async (approved: boolean) => {
    if (!article) return;

    // Workflow validation rule: one text one time
    if (article.status === "PENDING") {
      toast.error("Cannot review an article that has not been started yet.");
      return;
    }
    if (article.status === "IN_PROGRESS") {
      toast.error("Cannot review while the writer is actively drafting. Please wait for completion.");
      return;
    }
    if (article.status === "REDO") {
      toast.error("A revision has already been requested. Please wait for the writer to fix the article and resubmit.");
      return;
    }

    if (!remark.trim() && !approved) {
      setError("Please provide feedback remarks when requesting a redo.");
      toast.error("Feedback remarks are required when requesting a redo.");
      return;
    }

    setSubmittingReview(true);
    setError("");
    setSuccess("");
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          articleId: article.id,
          reviewedById: currentUserId,
          suggestion: remark.trim(),
          approved,
          priority: redoPriority,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to submit review");

      const successMsg = approved
        ? "Article approved successfully!"
        : "Redo request submitted! The writer has been notified to fix the article.";
      setSuccess(successMsg);
      toast.success(successMsg);
      setRemark("");

      // Refresh article data
      const refreshRes = await fetch(`/api/articles/${id}?userId=${currentUserId}`);
      const freshData = await refreshRes.json();
      if (!refreshRes.ok) throw new Error(freshData.error);
      setArticle(freshData);
      if (freshData.priority) {
        setRedoPriority(freshData.priority);
      }
    } catch (err: any) {
      setError(err.message || "Failed to submit review");
      toast.error(err.message || "Failed to submit review");
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleFlagForUpdate = async () => {
    if (!article || !flagReason.trim() || !currentUserId) return;
    setSubmittingFlag(true);
    try {
      const targetWriterId = article.writer?.id || currentUserId;
      const res = await fetch(`/api/articles/${article.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          flagForUpdate: true,
          writerId: targetWriterId,
          status: "IN_PROGRESS",
          suggestion: flagReason.trim(),
          callerId: currentUserId,
        }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      toast.success("Flag raised! Article unlocked and assigned for update.");
      setShowFlagModal(false);
      setFlagReason("");
      const ref = await fetch(`/api/articles/${id}?userId=${currentUserId}`);
      const data = await ref.json();
      if (!data.error) setArticle(data);
    } catch (e: any) {
      toast.error(e.message || "Failed to flag article for update");
    } finally {
      setSubmittingFlag(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF9F5]">
        <LoadingScreen
          message="Loading article workspace..."
          subtext="Fetching editorial metadata, tracking details & review history"
          size="md"
        />
      </div>
    );
  }

  if (!article) {
    return (
      <div className="p-5 sm:p-8 max-w-xl mx-auto my-8 sm:my-20 mx-3 sm:mx-auto text-center bg-white rounded-2xl border border-rose-200 shadow-sm">
        <AlertTriangle className="w-10 h-10 text-rose-500 mx-auto mb-3" />
        <h2 className="text-base font-bold text-slate-900">Article Access Denied or Not Found</h2>
        <p className="text-xs text-slate-500 mt-1 mb-6">
          This article record could not be found or you do not have permission to view it.
        </p>
        <button
          onClick={() => router.push("/articles")}
          className="px-4 py-2 bg-[#6D8196] text-white rounded-xl text-xs font-bold hover:bg-[#5A6D81] transition cursor-pointer"
        >
          Return to Articles
        </button>
      </div>
    );
  }

  const product = article.product || ({} as any);

  const isManager =
    currentUserRole === "TEAM_LEAD" ||
    currentUserRole === "ADMIN" ||
    currentUserRole === "SUPER_ADMIN";

  // Latest review (for showing last feedback)
  const latestReview = article.reviews && article.reviews.length > 0 ? article.reviews[0] : null;

  // Extract writer remarks from history
  const writerRemarkHistoryItem = article.history?.find((h) => h.notes?.includes("Writer remarks:"));
  const writerRemarks = writerRemarkHistoryItem?.notes?.split("Writer remarks:")?.[1]?.trim() || "";
  const writerRemarksDate = writerRemarkHistoryItem?.updatedAt || article.updatedAt;

  const handleSpecialApprovalDecision = async (action: "APPROVE" | "REJECT", isPauseMode: boolean) => {
    try {
      const res = await fetch("/api/approvals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          articleId: article.id,
          reason:
            action === "APPROVE"
              ? article.specialApprovalRequestReason || (isPauseMode ? "Approved to pause as Pending" : "Approved edit request")
              : "Declined by Team Lead",
          action,
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Failed to process approval request");
      }
      if (action === "APPROVE") {
        toast.success(
          isPauseMode
            ? "Approved! Article moved to Pending so the writer can continue anytime."
            : "Article unlocked! Reopened for writer to edit."
        );
      } else {
        toast.success("Special approval request declined.");
      }
      const refreshRes = await fetch(`/api/articles/${article.id}?userId=${currentUserId}`);
      const freshData = await refreshRes.json();
      if (!freshData.error) setArticle(freshData);
    } catch (e: any) {
      toast.error(e.message || "Failed to process approval request");
    }
  };

  const renderSpecialApprovalRequestCard = (mode: "PAUSE" | "EDIT") => {
    const isPauseMode = mode === "PAUSE";
    return (
      <div className="p-5 bg-amber-50/90 dark:bg-slate-850 border border-amber-200 dark:border-amber-800/60 rounded-2xl space-y-3.5 shadow-2xs">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 text-amber-800 dark:text-amber-400 font-bold text-xs">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0" />
            <span>
              {isPauseMode
                ? "Writer Requested Special Approval (Move to Pending)"
                : "Writer Requested Permission to Edit Approved Article"}
            </span>
          </div>
          <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800/60">
            Pending Decision
          </span>
        </div>

        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed font-medium">
          Writer <strong className="text-slate-900 dark:text-white">{article.writer?.name || "Assigned Writer"}</strong>{" "}
          {isPauseMode
            ? "cannot complete this article right now and is requesting Special Approval to move it to Pending so they can pick up other tasks and continue anytime."
            : "is requesting permission from the Team Lead to reopen and make modifications to this finalized article."}
        </p>

        <div className="p-3.5 bg-white dark:bg-slate-900 rounded-xl border border-amber-200/80 dark:border-amber-800/60 text-xs font-medium space-y-1">
          <span className="font-bold block text-amber-800 dark:text-amber-400 text-[10px] uppercase tracking-wider">
            Writer&apos;s Explanation / Reason:
          </span>
          <p className="italic text-slate-800 dark:text-slate-100 font-semibold">
            &quot;{article.specialApprovalRequestReason || "No specific reason provided"}&quot;
          </p>
        </div>

        {isManager && (
          <div className="flex flex-wrap gap-2.5 pt-1">
            <button
              onClick={() => handleSpecialApprovalDecision("APPROVE", isPauseMode)}
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Check className="w-3.5 h-3.5 stroke-[3]" />
              {isPauseMode ? "Approve & Move to Pending" : "Approve & Unlock Article for Writer"}
            </button>
            <button
              onClick={() => handleSpecialApprovalDecision("REJECT", isPauseMode)}
              className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold transition cursor-pointer"
            >
              Decline Request
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1500px] mx-auto min-h-screen bg-[#FAF9F5] dark:bg-slate-950 text-[#4A4A4A] dark:text-slate-100 space-y-6">
      {/* ─── TOP ACTION BAR ────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => router.back()}
            className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-[#CBCBCB] dark:border-slate-800 hover:border-[#6D8196] dark:hover:border-[#6D8196] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white text-xs font-bold transition flex items-center gap-1.5 shadow-2xs cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-400">
            <Link href="/articles" className="hover:text-slate-700 dark:hover:text-slate-200 transition">Articles</Link>
            <span>/</span>
            <span className="text-slate-700 dark:text-slate-100 font-bold truncate max-w-[200px] sm:max-w-none">{product.name || `Article ${formatShortId(article.id)}`}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              openShareInChat({
                id: article.id,
                title: product.name || `Article ${formatShortId(article.id)}`,
                siteName: product.site?.name,
                status: article.status,
              })
            }
            className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#15191F] border border-[#CBCBCB] dark:border-[#2A313B] hover:border-[#6D8196] dark:hover:border-[#8EAAC4] text-slate-700 dark:text-[#F3F5F7] text-xs font-bold transition flex items-center gap-1.5 shadow-2xs cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5 text-[#6D8196] dark:text-[#8EAAC4]" />
            <span>Share in chat</span>
          </button>
          {/* Status Badge */}
          {(() => {
            const displayStatus = normalizeArticleStatus(article.status, article.articleLink);
            return (
              <span
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-2xs border ${displayStatus === "IN_PROGRESS"
                  ? "bg-blue-50 text-blue-700 border-blue-200"
                  : displayStatus === "REDO"
                    ? "bg-rose-50 text-rose-700 border-rose-200 animate-pulse"
                    : displayStatus === "APPROVED"
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : displayStatus === "COMPLETED"
                        ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                        : displayStatus === "UPDATED"
                          ? "bg-cyan-50 text-cyan-700 border-cyan-200"
                          : displayStatus === "REDIRECTED"
                            ? "bg-purple-50 text-purple-700 border-purple-200"
                            : "bg-amber-50 text-amber-700 border-amber-200"
                  }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${displayStatus === "IN_PROGRESS"
                    ? "bg-blue-500 animate-pulse"
                    : displayStatus === "REDO"
                      ? "bg-rose-500 animate-ping"
                      : displayStatus === "APPROVED"
                        ? "bg-emerald-500"
                        : displayStatus === "COMPLETED"
                          ? "bg-indigo-500"
                          : displayStatus === "UPDATED"
                            ? "bg-cyan-500"
                            : displayStatus === "REDIRECTED"
                              ? "bg-purple-500"
                              : "bg-amber-500"
                    }`}
                />
                {displayStatus === "IN_PROGRESS"
                  ? "In Progress"
                  : displayStatus === "REDO"
                    ? "Needs Changes / Redo"
                    : displayStatus === "COMPLETED"
                      ? "Completed (Awaiting Review)"
                      : displayStatus === "APPROVED"
                        ? "Approved"
                        : displayStatus === "UPDATED"
                          ? "Updated"
                          : displayStatus === "REDIRECTED"
                            ? "Redirected"
                            : "Pending Writer"}
              </span>
            );
          })()}

          {isSuperAdmin && (
            <button
              type="button"
              onClick={openChangeStatusModal}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-violet-50 dark:bg-violet-950/60 border border-violet-200 dark:border-violet-800/60 text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-900/60 text-xs font-bold transition cursor-pointer shadow-2xs"
              title="Change Article Status (Super Admin)"
            >
              Change
            </button>
          )}
        </div>
      </div>

      {/* Error / Success Alerts */}
      {error && (
        <div className="px-4 py-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 rounded-2xl text-xs font-bold flex items-center gap-2 animate-fadeIn">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="px-4 py-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-300 rounded-2xl text-xs font-bold flex items-center gap-2 animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* ─── HERO CARD: ARTICLE, WRITER & PRODUCT OVERVIEW ─────────── */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#CBCBCB]/60 dark:border-slate-800 p-6 sm:p-8 shadow-xs space-y-6">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
          <div className="space-y-3 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-lg text-[11px] font-bold flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-[#6D8196] dark:text-sky-400" />
                {product.site?.name || "Unassigned Site"}
              </span>
              <span className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-lg text-[11px] font-bold flex items-center gap-1.5">
                <LayoutGrid className="w-3.5 h-3.5 text-[#6D8196] dark:text-sky-400" />
                {product.category?.name || "Uncategorized"}
              </span>
              {product.productCategory && (
                <span className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-lg text-[11px] font-bold">
                  {product.productCategory}
                </span>
              )}
              {product.trendLevel && (
                <span className="px-2.5 py-1 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900/60 rounded-lg text-[11px] font-bold flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5" />
                  {product.trendLevel} Trend
                </span>
              )}
              {(article.country || product.country) && (
                <span className="px-2.5 py-1 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-900/60 rounded-lg text-[11px] font-bold flex items-center gap-1.5 shadow-2xs">
                  <span>{getCountryFlag(String(article.country || product.country || ""))}</span>
                  <span className="uppercase">{String(article.country || product.country)}</span>
                </span>
              )}
            </div>

            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                {product.name || `Article ${formatShortId(article.id)}`}
              </h1>
              <p className="text-xs text-slate-400 font-medium mt-1 flex flex-wrap items-center gap-2">
                <span>Added by {product.addedBy?.name || "No User"}</span>
                {isSuperAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setNewAddedById(product.addedBy?.id || "");
                      setSyncAddedByHistory(true);
                      setShowChangeAddedByModal(true);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-[10px] font-bold transition cursor-pointer"
                    title="Change Product Added By (Super Admin)"
                  >
                    Change
                  </button>
                )}
                <span>·</span>
                <span>{safeFormatDate(product.addedAt)}</span>
              </p>
            </div>
          </div>

          {/* Assigned Writer Profile Box */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 w-full md:w-auto md:min-w-[260px] flex items-center gap-3.5 shadow-2xs">
            <div className="w-12 h-12 rounded-xl bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 flex items-center justify-center font-extrabold text-sm flex-shrink-0 shadow-2xs">
              {getInitials(article.writer?.name)}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Assigned Author
                </span>
                {canManageWriters && (
                  <div className="flex items-center gap-1 shrink-0">
                    {normalizeArticleStatus(article.status, article.articleLink) === "PENDING" && article.writer?.id && (
                      <button
                        type="button"
                        onClick={handleReleaseToSitePool}
                        disabled={savingWriter}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800/60 text-teal-700 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/60 text-[10px] font-bold transition cursor-pointer shrink-0 disabled:opacity-50"
                        title={`Release to ${product.site?.name || "site"} pool so any writer on this site can write`}
                      >
                        Release
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setNewWriterId(article.writer?.id || "");
                        setSyncWriterHistory(isSuperAdmin);
                        setShowChangeWriterModal(true);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-[10px] font-bold transition cursor-pointer shrink-0"
                      title={article.writer?.id ? "Change Article Writer" : "Assign Article Writer"}
                    >
                      {article.writer?.id ? "Change" : "Assign"}
                    </button>
                  </div>
                )}
              </div>
              <p className="text-sm font-extrabold text-slate-900 dark:text-slate-100 truncate">
                {article.writer?.name || "Open Site Pool"}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate font-medium">
                {article.writer?.email || `Any writer on ${product.site?.name || "this site"} can claim`}
              </p>
            </div>
          </div>
        </div>

        {/* ─── SAME PRODUCT ARTICLES (Multi-Article / Country Slots e.g. EN & DE) ─── */}
        {(() => {
          const siteMaxArticles = clampArticlesPerProduct(product.site?.articlesPerProduct ?? 1);
          const siteCountries = parseSiteCountries(product.site?.countries);
          const siblingArticles = product.articles && product.articles.length > 0 ? product.articles : [];
          if (siteMaxArticles <= 1 && siblingArticles.length <= 1) return null;

          const usedCountries = new Set(
            siblingArticles.map((sa) => (sa.country || "").trim().toUpperCase()).filter(Boolean)
          );
          const nextSuggestedCountry = siteCountries.find((c) => !usedCountries.has(c));
          const canAddSlot = siblingArticles.length < siteMaxArticles;

          return (
            <div className="p-4 bg-indigo-50/40 dark:bg-indigo-950/20 border border-indigo-200/80 dark:border-indigo-900/50 rounded-2xl space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Globe className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                    Articles for &quot;{product.name}&quot; on {product.site.name} ({siblingArticles.length} / {siteMaxArticles})
                  </span>
                  {siteCountries.length > 0 && (
                    <span className="text-[10px] font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-100 dark:bg-indigo-900/50 px-2 py-0.5 rounded-full">
                      Configured: {siteCountries.join(", ")}
                    </span>
                  )}
                </div>
                {canAddSlot && (
                  <button
                    type="button"
                    disabled={addingSlot}
                    onClick={() => handleAddArticleSlot(nextSuggestedCountry)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold transition cursor-pointer disabled:opacity-50"
                  >
                    + Add {nextSuggestedCountry ? `${nextSuggestedCountry} ` : ""}Article Slot
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {siblingArticles.map((sa, idx) => {
                  const isCurrent = sa.id === article.id;
                  return (
                    <Link
                      key={sa.id}
                      href={`/articles/${sa.id}-${product.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")}`}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold transition ${isCurrent
                          ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                          : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-indigo-400"
                        }`}
                    >
                      <span className="uppercase">{sa.country || `Article #${idx + 1}`}</span>
                      <span className={`text-[10px] font-semibold ${isCurrent ? "text-indigo-100" : "text-slate-400"}`}>
                        · {sa.writer?.name || "Open Pool"} · {sa.status}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {/* ─── DIRECT LINKS SECTION (Prominent document & product links) ─── */}
        <div className="p-4 bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700 rounded-2xl space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <LinkIcon className="w-3.5 h-3.5 text-[#6D8196]" />
              Submission & Resource Links
            </span>

            {/* Edit document link toggle */}
            {isManager && (
              article.writer?.id ? (
                <button
                  onClick={() => {
                    setNewLinkValue(article.articleLink || "");
                    setEditLinkMode(!editLinkMode);
                  }}
                  className="text-[11px] font-bold text-[#6D8196] hover:underline cursor-pointer"
                >
                  {editLinkMode ? "Cancel Editing" : "Edit Document URL"}
                </button>
              ) : (
                <button
                  type="button"
                  disabled
                  title="Document link cannot be edited for articles that have not been assigned to a writer."
                  className="text-[11px] font-semibold text-slate-400 cursor-not-allowed opacity-60"
                >
                  Edit Document URL
                </button>
              )
            )}
          </div>

          {/* Edit Document Link Inline Form */}
          {editLinkMode && article.writer?.id && (
            <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs space-y-3">
              <label className="block text-[11px] font-bold text-slate-600">
                Override Document Link URL
              </label>
              <input
                type="url"
                value={newLinkValue}
                onChange={(e) => setNewLinkValue(e.target.value)}
                placeholder="https://docs.google.com/..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#6D8196] transition"
              />
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setEditLinkMode(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  disabled={updatingLink || !newLinkValue.trim()}
                  onClick={async () => {
                    const currentTrimmed = (article.articleLink || "").trim();
                    const nextTrimmed = newLinkValue.trim();
                    if (currentTrimmed === nextTrimmed) {
                      toast("No changes made to the document link.");
                      setEditLinkMode(false);
                      return;
                    }
                    if (!article.writer?.id) {
                      toast.error("Cannot edit document link for an article that has not been assigned to a writer.");
                      return;
                    }
                    setUpdatingLink(true);
                    try {
                      const res = await fetch(`/api/articles/${article.id}`, {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          articleLink: nextTrimmed,
                          callerId: currentUserId,
                        }),
                      });
                      if (!res.ok) {
                        const errData = await res.json().catch(() => ({}));
                        throw new Error(errData.error || "Failed to update article document link");
                      }
                      toast.success("Document link updated!");
                      setEditLinkMode(false);
                      setArticle((prev) => (prev ? { ...prev, articleLink: nextTrimmed } : prev));
                    } catch (e: any) {
                      toast.error(e.message || "Failed to update link");
                    } finally {
                      setUpdatingLink(false);
                    }
                  }}
                  className="px-4 py-1.5 rounded-lg bg-[#6D8196] text-white text-xs font-bold hover:bg-[#5A6D81] transition disabled:opacity-50 cursor-pointer"
                >
                  {updatingLink ? "Saving..." : "Save Link"}
                </button>
              </div>
            </div>
          )}

          {/* Links Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {/* Target Country / Market Card (when site allows country-specific or multiple articles) */}
            {(product.site.allowCountrySpecific ||
              clampArticlesPerProduct(product.site?.articlesPerProduct ?? 1) > 1 ||
              parseSiteCountries(product.site?.countries).length > 0) && (() => {
                const configuredSiteCountries = parseSiteCountries(product.site?.countries);
                const knownPresetCodes = new Set(["US", "UK", "CA", "AU", "MX", "BR", "AR", "CO", "CL", "PE", "EC", "DE", "FR", "ES"]);
                const extraSiteCountries = configuredSiteCountries.filter((c) => !knownPresetCodes.has(c) || c === "DE" || c === "EN");

                return (
                  <div className="p-3.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/90 dark:border-slate-750 shadow-2xs flex flex-col justify-between space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                        <Globe className="w-3.5 h-3.5 text-[#6D8196]" />
                        Target Country / Market
                      </span>
                      {updatingCountry && (
                        <span className="text-[10px] text-[#6D8196] font-bold animate-pulse">Saving...</span>
                      )}
                    </div>
                    <div>
                      <select
                        value={article.country || product.country || ""}
                        disabled={updatingCountry}
                        onChange={(e) => handleCountryChange(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 bg-slate-50 dark:bg-slate-800 focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-[#6D8196] focus:outline-none transition cursor-pointer"
                      >
                        <option value="">Default / Global (Worldwide)</option>
                        {configuredSiteCountries.length > 0 && (
                          <optgroup label={`Site Configured (${product.site.name})`}>
                            {configuredSiteCountries.map((code) => (
                              <option key={`site-${code}`} value={code}>
                                {code}{COUNTRY_NAMES[code] ? ` - ${COUNTRY_NAMES[code]}` : ""}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {extraSiteCountries.length === 0 && !configuredSiteCountries.includes("EN") && (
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
                    </div>
                  </div>
                );
              })()}

            {/* Article Document Link Card */}
            <div className="p-3.5 bg-white rounded-xl border border-slate-200/90 shadow-2xs flex flex-col justify-between space-y-2">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Article Document
              </span>
              {article.articleLink ? (
                <div className="flex items-center gap-2">
                  <a
                    href={ensureExternalUrl(article.articleLink)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 truncate"
                  >
                    <ExternalLink className="w-3.5 h-3.5 flex-shrink-0" />
                    <span className="truncate">Open Article Document</span>
                  </a>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(article.articleLink || "");
                      toast.success("Article link copied!");
                    }}
                    className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition cursor-pointer"
                    title="Copy Document Link"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <span className="text-xs text-slate-400 italic font-medium py-1">
                  No document link submitted yet.
                </span>
              )}
            </div>

            {/* Trend Link Card */}
            {product.trendLink && (
              <div className="p-3.5 bg-white rounded-xl border border-slate-200/90 shadow-2xs flex flex-col justify-between space-y-2">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Trend Source
                </span>
                <div className="flex items-center gap-2">
                  <a
                    href={ensureExternalUrl(product.trendLink)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 truncate"
                  >
                    <TrendingUp className="w-3.5 h-3.5 flex-shrink-0 text-slate-500" />
                    <span className="truncate">View Trend Link</span>
                  </a>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(product.trendLink || "");
                      toast.success("Trend link copied!");
                    }}
                    className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition cursor-pointer"
                    title="Copy Trend Link"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Preview Link Card */}
            {product.previewLink && (
              <div className="p-3.5 bg-white rounded-xl border border-slate-200/90 shadow-2xs flex flex-col justify-between space-y-2">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Product Preview
                </span>
                <div className="flex items-center gap-2">
                  <a
                    href={ensureExternalUrl(product.previewLink)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 truncate"
                  >
                    <Globe className="w-3.5 h-3.5 flex-shrink-0 text-slate-500" />
                    <span className="truncate">Open Preview Link</span>
                  </a>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(product.previewLink || "");
                      toast.success("Preview link copied!");
                    }}
                    className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition cursor-pointer"
                    title="Copy Preview Link"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ─── MAIN WORKSPACE GRID: REVIEW PANEL + TRACKING ──────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: EDITORIAL REVIEW CENTER (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          {/* ─── REVIEW ACTION COMMAND CENTER ─── */}
          {isManager && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#CBCBCB]/60 dark:border-slate-800 p-6 shadow-xs space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <ClipboardCheck className="w-4 h-4 text-[#6D8196] dark:text-sky-400" />
                    Editorial Review & Quality Check
                  </h2>
                  <p className="text-xs text-slate-400 dark:text-slate-400 font-medium mt-0.5">
                    Verify compliance, document link, and accuracy before approval
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-1 rounded-lg">
                    {normalizeArticleStatus(article.status, article.articleLink)}
                  </span>
                  {isSuperAdmin && (
                    <button
                      type="button"
                      onClick={openChangeStatusModal}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-violet-50 dark:bg-violet-950/60 border border-violet-200 dark:border-violet-800/60 text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-900/60 text-[10px] font-bold transition cursor-pointer"
                      title="Change Article Status (Super Admin)"
                    >
                      Change
                    </button>
                  )}
                </div>
              </div>

              {/* STATE 1: READY FOR REVIEW (COMPLETED OR UPDATED) */}
              {(normalizeArticleStatus(article.status, article.articleLink) === "COMPLETED" ||
                normalizeArticleStatus(article.status, article.articleLink) === "UPDATED") && (
                  <div className="space-y-4">
                    <div className="p-3.5 bg-indigo-50/70 dark:bg-indigo-950/50 border border-indigo-200/80 dark:border-indigo-800/60 rounded-xl flex items-center gap-2.5 text-xs text-indigo-900 dark:text-indigo-200 font-medium">
                      <CheckCircle2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400 flex-shrink-0" />
                      <span>
                        Article has been submitted by <strong className="text-slate-900 dark:text-white">{article.writer?.name || "the writer"}</strong> and is awaiting your verdict.
                      </span>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wide mb-1.5">
                        Review Remarks / Change Instructions (Required for Redo)
                      </label>
                      <textarea
                        rows={4}
                        value={remark}
                        onChange={(e) => setRemark(e.target.value)}
                        placeholder="Explain what revisions the writer must address, or write an approval note..."
                        className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#6D8196] bg-slate-50 dark:bg-slate-950 focus:bg-white dark:focus:bg-slate-900 transition resize-none font-medium"
                      />
                    </div>

                    {/* Priority selector */}
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider mb-2">
                        Set Priority for Writer Revisions
                      </label>
                      <div className="flex gap-2">
                        {(["LOW", "MEDIUM", "HIGH"] as const).map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setRedoPriority(p)}
                            className={`flex-1 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${redoPriority === p
                              ? p === "HIGH"
                                ? "bg-rose-500 text-white border-rose-600 shadow-2xs font-extrabold"
                                : p === "MEDIUM"
                                  ? "bg-amber-500 text-white border-amber-600 shadow-2xs font-extrabold"
                                  : "bg-[#6D8196] text-white border-[#5A6D81] shadow-2xs font-extrabold"
                              : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-750"
                              }`}
                          >
                            {p === "HIGH" ? "High" : p === "MEDIUM" ? "Medium" : "Low"}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <button
                        onClick={() => handleReviewSubmit(false)}
                        disabled={submittingReview}
                        className="py-2.5 px-4 bg-white dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900/60 hover:border-rose-300 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs disabled:opacity-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Request Redo
                      </button>
                      <button
                        onClick={() => handleReviewSubmit(true)}
                        disabled={submittingReview}
                        className="py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
                      >
                        <Check className="w-4 h-4 stroke-[3]" />
                        Approve Article
                      </button>
                    </div>
                  </div>
                )}

              {/* STATE 2: REDO IN PROGRESS - LOCKED UNTIL WRITER RESUBMITS */}
              {article.status === "REDO" && (
                <div className="space-y-4">
                  <div className="p-4 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-2xl space-y-3">
                    <div className="flex items-center gap-2 text-rose-800 dark:text-rose-300 font-bold text-xs">
                      <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 flex-shrink-0" />
                      <span>Revision Requested - Waiting for Writer Resubmission</span>
                    </div>
                    <p className="text-xs text-rose-900 dark:text-rose-200 leading-relaxed font-medium">
                      You have sent revision instructions to <strong className="text-rose-950 dark:text-rose-100">{article.writer?.name || "the assigned writer"}</strong>.
                      Per workflow rules, the writer must fix the problem in the article and resubmit before another review command can be issued.
                    </p>
                    {latestReview?.suggestion && (
                      <div className="p-3 bg-white/80 dark:bg-slate-900/90 rounded-xl border border-rose-200 dark:border-rose-800/60 text-xs text-rose-950 dark:text-rose-100 font-medium">
                        <span className="font-bold block mb-0.5 text-rose-800 dark:text-rose-300">Latest Feedback Sent to Writer:</span>
                        &quot;{latestReview.suggestion}&quot;
                      </div>
                    )}

                    {/* Set Priority for Writer Revisions (Live control during active REDO) */}
                    <div className="pt-2.5 border-t border-rose-200/80 dark:border-rose-800/60">
                      <label className="block text-[10px] font-bold text-rose-800 dark:text-rose-300 uppercase tracking-wider mb-2">
                        Set Priority for Writer Revisions
                      </label>
                      <div className="flex gap-2">
                        {(["LOW", "MEDIUM", "HIGH"] as const).map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => handleSetRedoPriority(p)}
                            className={`flex-1 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${redoPriority === p
                              ? p === "HIGH"
                                ? "bg-rose-500 text-white border-rose-600 shadow-2xs font-extrabold"
                                : p === "MEDIUM"
                                  ? "bg-amber-500 text-white border-amber-600 shadow-2xs font-extrabold"
                                  : "bg-[#6D8196] text-white border-[#5A6D81] shadow-2xs font-extrabold"
                              : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50"
                              }`}
                          >
                            {p === "HIGH" ? "High" : p === "MEDIUM" ? "Medium" : "Low"}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-center text-xs text-slate-500 dark:text-slate-400 font-semibold flex items-center justify-center gap-2">
                    <Lock className="w-3.5 h-3.5 text-slate-400" />
                    <span>Review commands locked. Unlocks automatically when writer submits their revised draft.</span>
                  </div>

                  {article.specialApprovalRequested && renderSpecialApprovalRequestCard("PAUSE")}
                </div>
              )}

              {/* STATE 3: PENDING WRITER */}
              {normalizeArticleStatus(article.status, article.articleLink) === "PENDING" && (
                <div className="p-4 bg-amber-50/80 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 rounded-2xl space-y-2">
                  <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-bold text-xs">
                    <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>
                      {article.writer?.name
                        ? `Pending (Paused / Assigned to ${article.writer.name})`
                        : "Article Pending Assignment"}
                    </span>
                  </div>
                  <p className="text-xs text-amber-900 dark:text-amber-100 font-medium leading-relaxed">
                    {article.writer?.name
                      ? `This article is currently Pending and assigned to ${article.writer.name}. They can continue writing it anytime from their workspace or the Articles page.`
                      : "This article has not been claimed or written yet. Review controls will become available once an eligible writer claims the assignment and submits their completed article document."}
                  </p>
                </div>
              )}

              {/* STATE 4: IN PROGRESS */}
              {article.status === "IN_PROGRESS" && (
                <div className="space-y-4">
                  <div className="p-4 bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-800/60 rounded-2xl space-y-2">
                    <div className="flex items-center gap-2 text-blue-800 dark:text-blue-300 font-bold text-xs">
                      <PenTool className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                      <span>Drafting in Progress</span>
                    </div>
                    <p className="text-xs text-blue-900 dark:text-blue-100 font-medium leading-relaxed">
                      Writer <strong className="text-slate-900 dark:text-white">{article.writer?.name || "Assigned Writer"}</strong> is actively working on this article. {isManager ? "The live stopwatch is running. Review controls will unlock as soon as the article is submitted." : "Review controls will unlock as soon as the article is submitted."}
                    </p>
                  </div>

                  {article.specialApprovalRequested && renderSpecialApprovalRequestCard("PAUSE")}
                </div>
              )}

              {/* STATE 5: APPROVED */}
              {article.status === "APPROVED" && (
                <div className="space-y-4">
                  {article.specialApprovalRequested ? (
                    renderSpecialApprovalRequestCard("EDIT")
                  ) : (
                    <div className="p-4 bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 rounded-2xl space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-bold text-xs">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          <span>Article Approved & Finalized</span>
                        </div>
                        {isManager && (
                          <button
                            onClick={() => {
                              setShowFlagModal(true);
                              setFlagReason("");
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800/60 rounded-xl text-xs font-bold transition cursor-pointer shadow-2xs"
                            title="Raise a flag to the writer that this approved article requires revisions"
                          >
                            <Flag className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                            <span>Flag for Update</span>
                          </button>
                        )}
                      </div>
                      <p className="text-xs text-emerald-900 dark:text-emerald-100 font-medium leading-relaxed">
                        This article has passed all editorial checks and has been approved. If revisions are required later, you can raise a flag to reopen it for the writer.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* STATE 6: REDIRECTED */}
              {article.status === "REDIRECTED" && (
                <div className="p-4 bg-purple-50/80 dark:bg-purple-950/40 border border-purple-200/80 dark:border-purple-800/60 rounded-2xl space-y-2">
                  <div className="flex items-center gap-2 text-purple-800 dark:text-purple-300 font-bold text-xs">
                    <ExternalLink className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                    <span>Article Marked as Redirected</span>
                  </div>
                  <p className="text-xs text-purple-900 dark:text-purple-100 font-medium leading-relaxed">
                    This article is currently marked as Redirected. Super Admin can update its status anytime using the Change button.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* ─── AFFILIATE & TRACKING LINKS SECTION ─── */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#CBCBCB]/60 dark:border-slate-800 p-6 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <LinkIcon className="w-4 h-4 text-[#6D8196] dark:text-sky-400" />
              Tracked Links & GEO Networks ({consolidatedLinkLogs.length})
            </h3>

            {/* Dedicated Product Preview Link if present */}
            {product.previewLink && (
              <div className="p-3 bg-indigo-50/50 dark:bg-indigo-950/40 rounded-xl border border-indigo-200/60 dark:border-indigo-800/60 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Globe className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 flex-shrink-0" />
                  <span className="text-[10px] font-extrabold text-indigo-700 dark:text-indigo-300 uppercase flex-shrink-0">Preview Link:</span>
                  <a
                    href={ensureExternalUrl(product.previewLink)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-indigo-600 dark:text-sky-400 hover:underline truncate font-mono text-[11px]"
                  >
                    {product.previewLink}
                  </a>
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(product.previewLink || "");
                      toast.success("Preview link copied!");
                    }}
                    className="p-1 rounded hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-600 dark:text-indigo-300 cursor-pointer"
                    title="Copy Preview Link"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <a
                    href={ensureExternalUrl(product.previewLink)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1 rounded hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-600 dark:text-indigo-300"
                    title="Open Preview Link"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            )}

            {consolidatedLinkLogs.length > 0 ? (
              <div className="space-y-3">
                {consolidatedLinkLogs.map((log: any) => (
                  <div key={log.id} className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/70 dark:border-slate-700 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800 dark:text-slate-100 text-sm">{log.affiliateName}</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-transparent dark:border-blue-800/60">
                        {log.status}
                      </span>
                    </div>

                    <div className="space-y-2 text-xs">
                      {log.bridgePageLink && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold text-slate-400 uppercase flex-shrink-0">Bridge:</span>
                          <a
                            href={ensureExternalUrl(log.bridgePageLink)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-indigo-600 dark:text-sky-400 hover:underline truncate flex-1 font-mono text-[11px]"
                          >
                            {log.bridgePageLink}
                          </a>
                          <button
                            onClick={() => {
                              navigator.clipboard.writeText(log.bridgePageLink);
                              toast.success("Bridge link copied!");
                            }}
                            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 cursor-pointer"
                            title="Copy Bridge Link"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}

                      {log.buyLink && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 uppercase flex-shrink-0">Buy Now Link:</span>
                          <a
                            href={ensureExternalUrl(log.buyLink)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-emerald-600 dark:text-emerald-300 hover:underline truncate flex-1 font-mono text-[11px]"
                          >
                            {log.buyLink}
                          </a>
                          <button
                            onClick={() => {
                              navigator.clipboard.writeText(log.buyLink);
                              toast.success("Buy now link copied!");
                            }}
                            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 cursor-pointer"
                            title="Copy Buy Now Link"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}

                      {log.affiliateLink && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold text-slate-400 uppercase flex-shrink-0">Affiliate Link:</span>
                          <a
                            href={ensureExternalUrl(log.affiliateLink)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-indigo-600 dark:text-sky-400 hover:underline truncate flex-1 font-mono text-[11px]"
                          >
                            {log.affiliateLink}
                          </a>
                          <button
                            onClick={() => {
                              navigator.clipboard.writeText(log.affiliateLink);
                              toast.success("Affiliate link copied!");
                            }}
                            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 cursor-pointer"
                            title="Copy Affiliate Link"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {log.geos?.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {log.geos.map((g: any, gIdx: number) => {
                          const geoCode = typeof g === "string" ? g : (g?.geo || "");
                          if (!geoCode) return null;
                          const geoLink = typeof g === "object" && g?.affiliateLink ? g.affiliateLink : log.affiliateLink;
                          return (
                            <span
                              key={geoCode || gIdx}
                              className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-[10px] font-bold text-slate-600 dark:text-slate-200 shadow-2xs"
                            >
                              <span>{geoCode}</span>
                              {geoLink && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    navigator.clipboard.writeText(geoLink);
                                    toast.success(`${geoCode} affiliate link copied!`);
                                  }}
                                  className="p-0.5 hover:bg-slate-100 dark:hover:bg-slate-700 rounded text-slate-400 hover:text-indigo-600 dark:hover:text-sky-400 transition cursor-pointer"
                                  title={`Copy ${geoCode} link`}
                                >
                                  <Copy className="w-3 h-3" />
                                </button>
                              )}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400 dark:text-slate-500 italic">No affiliate links configured for this product yet.</p>
            )}
          </div>

          {/* ─── REMARKS & SPECIAL APPROVAL SECTION ─── */}
          {(product.remarks || writerRemarks || article.specialApprovalRequested || article.specialApproval) && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#CBCBCB]/60 dark:border-slate-800 p-6 shadow-xs space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-[#6D8196] dark:text-sky-400" />
                  Notes & Special Approvals
                </h3>
                <span className="text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider">
                  Audit Notes & Instructions
                </span>
              </div>

              {/* Special Approval Granted */}
              {article.specialApproval && (
                <div className="p-4 bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 rounded-xl space-y-2 shadow-2xs">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-bold text-xs">
                      <Shield className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <span>Special Exemption Granted</span>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 text-[10px] font-extrabold border border-emerald-300 dark:border-emerald-800">
                      Approved by {article.specialApproval.approvedBy?.name || "Team Lead"}
                    </span>
                  </div>
                  <div className="p-2.5 bg-white dark:bg-slate-900 rounded-lg border border-emerald-100 dark:border-emerald-900/40">
                    <p className="text-xs text-emerald-900 dark:text-emerald-100 italic font-medium">
                      &quot;{article.specialApproval.reason}&quot;
                    </p>
                  </div>
                </div>
              )}

              {/* Special Approval Pending */}
              {article.specialApprovalRequested && (
                <div className="p-4 bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-xl space-y-2 shadow-2xs">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-bold text-xs">
                      <Flag className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      <span>
                        {article.status === "IN_PROGRESS" || article.status === "REDO"
                          ? "Special Approval Requested (Pause to Pending)"
                          : "Special Approval Requested"}
                      </span>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300 text-[10px] font-extrabold border border-amber-300 dark:border-amber-800">
                      Awaiting Team Lead
                    </span>
                  </div>
                  <div className="p-2.5 bg-white dark:bg-slate-900 rounded-lg border border-amber-100 dark:border-amber-900/40">
                    <p className="text-xs text-amber-900 dark:text-amber-100 italic font-medium">
                      Reason: &quot;{article.specialApprovalRequestReason || "No explanation provided."}&quot;
                    </p>
                  </div>
                </div>
              )}

              {/* Writer Remarks */}
              {writerRemarks && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 uppercase tracking-wider">
                      <User className="w-3.5 h-3.5 text-indigo-500" />
                      Writer Submission Note ({article.writer?.name || "Writer"})
                    </span>
                    {writerRemarksDate && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        <Calendar className="w-3 h-3 text-slate-400" />
                        {formatRemarkDate(writerRemarksDate)}
                      </span>
                    )}
                  </div>
                  <FormattedRemarks
                    remarks={writerRemarks}
                    date={writerRemarksDate}
                    defaultBadgeTitle="Writer Remark"
                    textClass="text-xs font-semibold"
                  />
                </div>
              )}

              {/* Linker / Product Remarks */}
              {product.remarks && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 uppercase tracking-wider">
                      <Tag className="w-3.5 h-3.5 text-[#6D8196] dark:text-sky-400" />
                      Linker & Product Instructions
                    </span>
                    {product.addedAt && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        <Calendar className="w-3 h-3 text-slate-400" />
                        {formatRemarkDate(product.addedAt)}
                      </span>
                    )}
                  </div>
                  <FormattedRemarks
                    remarks={product.remarks}
                    date={product.addedAt}
                    defaultBadgeTitle="Linker Instruction"
                    textClass="text-xs font-semibold"
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: TIMELINE & AUDIT TRAIL (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          {/* Timing Metrics Card - Hidden from writers */}
          {isManager && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#CBCBCB]/60 dark:border-slate-800 p-6 shadow-xs space-y-4">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#6D8196] dark:text-sky-400" />
                Production & Velocity Metrics
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-100 dark:border-slate-700">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Started At</p>
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    {safeFormatDate(article.startedAt)}
                  </p>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-100 dark:border-slate-700">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Completed At</p>
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    {safeFormatDate(article.completedAt)}
                  </p>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-100 dark:border-slate-700">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Writing Time</p>
                  <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {article.writingTimeMin !== undefined && article.writingTimeMin !== null
                      ? article.writingTimeMin >= 60
                        ? `${Math.floor(article.writingTimeMin / 60)}h ${article.writingTimeMin % 60}m`
                        : `${article.writingTimeMin}m`
                      : "-"}
                  </p>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-100 dark:border-slate-700">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Revision Time</p>
                  <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {article.updateTimeMin !== undefined && article.updateTimeMin !== null
                      ? article.updateTimeMin >= 60
                        ? `${Math.floor(article.updateTimeMin / 60)}h ${article.updateTimeMin % 60}m`
                        : `${article.updateTimeMin}m`
                      : "-"}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Past Reviews Log */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#CBCBCB]/60 dark:border-slate-800 p-6 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#6D8196] dark:text-sky-400" />
              Editorial Reviews History ({article.reviews?.length || 0})
            </h3>

            {article.reviews && article.reviews.length > 0 ? (
              <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                {article.reviews.map((r) => (
                  <div
                    key={r.id}
                    className="p-3.5 bg-slate-50 dark:bg-slate-850 border border-slate-200/80 dark:border-slate-750 rounded-xl space-y-2 shadow-2xs"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-md bg-slate-200 dark:bg-slate-750 text-slate-700 dark:text-slate-200 flex items-center justify-center text-[10px] font-bold">
                          {(r.reviewedBy?.name || "R").charAt(0).toUpperCase()}
                        </div>
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          {r.reviewedBy?.name || "Reviewer"}
                        </span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${r.approved
                            ? "bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800"
                            : "bg-rose-100 dark:bg-rose-950/80 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-800"
                          }`}
                      >
                        {r.approved ? "APPROVED" : "NEEDS CHANGES"}
                      </span>
                    </div>
                    {r.suggestion && (
                      <div className="p-2.5 bg-white dark:bg-slate-900 rounded-lg border border-slate-200/80 dark:border-slate-750 text-xs text-slate-800 dark:text-slate-100 italic font-medium leading-relaxed">
                        &quot;{r.suggestion}&quot;
                      </div>
                    )}
                    <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 block text-right">
                      {safeFormatDate(r.reviewedAt)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400 dark:text-slate-500 italic">No previous reviews recorded yet.</p>
            )}
          </div>

          {/* Update History Audit Trail */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#CBCBCB]/60 dark:border-slate-800 p-6 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <HistoryIcon className="w-4 h-4 text-[#6D8196] dark:text-sky-400" />
              Activity & Audit Trail ({article.history?.length || 0})
            </h3>

            {article.history && article.history.length > 0 ? (
              <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                {article.history.map((h) => {
                  const hasRemarks = h.notes?.includes("Writer remarks:");
                  const parts = hasRemarks ? h.notes.split("Writer remarks:") : [h.notes, ""];

                  return (
                    <div key={h.id} className="relative pl-4 border-l-2 border-slate-200 dark:border-slate-700 py-0.5 text-left">
                      <div className="absolute -left-[5px] top-1.5 w-2 h-2 rounded-full bg-slate-400 border border-white dark:border-slate-900" />
                      <div className="flex items-center justify-between gap-2 mb-0.5">
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">{h.updatedBy?.name || "System"}</p>
                        <span className="text-[10px] text-slate-400 font-semibold">
                          {safeFormatDate(h.updatedAt)}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 font-medium leading-normal">{parts[0]}</p>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-slate-400 italic">No activity logs recorded yet.</p>
            )}
          </div>
        </div>
      </div>

      {showFlagModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-100 animate-in zoom-in-95 duration-150">
            <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Flag className="w-4 h-4 text-amber-600" />
                  Flag Approved Article for Update
                </h3>
                <p className="text-[11px] text-slate-400 font-medium mt-0.5">
                  Reopen this approved article and send update instructions to the writer
                </p>
              </div>
              <button
                onClick={() => setShowFlagModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 py-5 space-y-4">
              <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-xl text-xs space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Assigned Writer</span>
                <p className="font-bold text-slate-800">{article.writer?.name || "Unassigned"}</p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Update Instructions <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={3}
                  value={flagReason}
                  onChange={(e) => setFlagReason(e.target.value)}
                  placeholder="Specify what needs to be updated by the writer (e.g. dead link, pricing update)..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition resize-none font-medium placeholder-slate-400"
                />
              </div>

              <div className="flex gap-2.5 pt-2 border-t border-slate-100">
                <button
                  onClick={() => setShowFlagModal(false)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-bold text-xs hover:bg-slate-50 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleFlagForUpdate}
                  disabled={submittingFlag || !flagReason.trim()}
                  className="flex-1 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs transition disabled:opacity-50 cursor-pointer shadow-xs"
                >
                  {submittingFlag ? "Raising Flag..." : "Raise Flag & Unlock"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {showChangeAddedByModal && (
        <div
          onClick={() => !savingAddedBy && setShowChangeAddedByModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-100 dark:border-slate-800 animate-in zoom-in-95 duration-150"
          >
            <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <User className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  Change Product Added By
                </h3>
                <p className="text-[11px] text-slate-400 font-medium mt-0.5">
                  Reassign who added &quot;{product.name}&quot; across synced sites
                </p>
              </div>
              <button
                onClick={() => setShowChangeAddedByModal(false)}
                disabled={savingAddedBy}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 py-5 space-y-4">
              <div className="p-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 rounded-xl text-xs">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Current Added By</span>
                <p className="font-bold text-slate-800 dark:text-slate-100 mt-0.5">{product.addedBy?.name || "No User"}</p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  New Added By User <span className="text-rose-500">*</span>
                </label>
                <CustomSelect
                  value={newAddedById}
                  onChange={(val) => setNewAddedById(val)}
                  placeholder="Select user..."
                  options={allUsers.map((u) => ({
                    value: u.id,
                    label: `${u.name} (${u.role.replace(/_/g, " ")})`,
                  }))}
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={syncAddedByHistory}
                  onChange={(e) => setSyncAddedByHistory(e.target.checked)}
                  className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                />
                Also update &quot;Added to site&quot; attribution in History
              </label>

              <div className="flex gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  onClick={() => setShowChangeAddedByModal(false)}
                  disabled={savingAddedBy}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold text-xs hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleChangeAddedBy}
                  disabled={savingAddedBy || !newAddedById || newAddedById === product.addedBy?.id}
                  className="flex-1 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shadow-xs"
                >
                  {savingAddedBy ? "Saving..." : "Save User"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showChangeWriterModal && (
        <div
          onClick={() => !savingWriter && setShowChangeWriterModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-100 dark:border-slate-800 animate-in zoom-in-95 duration-150"
          >
            <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  Change Article Writer
                </h3>
                <p className="text-[11px] text-slate-400 font-medium mt-0.5">
                  Reassign writer for &quot;{product.name}&quot;
                </p>
              </div>
              <button
                onClick={() => setShowChangeWriterModal(false)}
                disabled={savingWriter}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 py-5 space-y-4">
              <div className="p-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 rounded-xl text-xs flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Current Writer</span>
                  <p className="font-bold text-slate-800 dark:text-slate-100 mt-0.5">
                    {article.writer?.name || `Open Pool (Any writer on ${product.site?.name || "site"})`}
                  </p>
                </div>
                {normalizeArticleStatus(article.status, article.articleLink) === "PENDING" && article.writer?.id && (
                  <button
                    type="button"
                    onClick={handleReleaseToSitePool}
                    disabled={savingWriter}
                    className="px-2.5 py-1.5 rounded-lg bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/60 text-[11px] font-bold transition cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    {savingWriter ? "Releasing..." : "Release to Site"}
                  </button>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  New Assigned Writer <span className="text-rose-500">*</span>
                </label>
                <CustomSelect
                  value={newWriterId}
                  onChange={(val) => setNewWriterId(val)}
                  placeholder="Select writer..."
                  searchable={true}
                  searchPlaceholder="Search writer or site access..."
                  options={allUsers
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
                        product.site?.id &&
                        u.siteAccess?.some(
                          (sa: any) =>
                            String(sa.siteId) === String(product.site?.id) &&
                            (sa.canWrite || (sa.role || "").toUpperCase() === "WRITER")
                        )
                      );
                      return hasRole || hasSiteWrite;
                    })
                    .sort((a, b) => {
                      const aOnSite = Number(
                        Boolean(product.site?.id && a.siteAccess?.some((sa: any) => String(sa.siteId) === String(product.site?.id)))
                      );
                      const bOnSite = Number(
                        Boolean(product.site?.id && b.siteAccess?.some((sa: any) => String(sa.siteId) === String(product.site?.id)))
                      );
                      return bOnSite - aOnSite || a.name.localeCompare(b.name);
                    })
                    .map((u) => {
                      const onSite = Boolean(
                        product.site?.id && u.siteAccess?.some((sa: any) => String(sa.siteId) === String(product.site?.id))
                      );
                      return {
                        value: u.id,
                        label: `${u.name} (${u.role.replace(/_/g, " ")}${onSite && product.site?.name ? ` · On ${product.site.name}` : ""})`,
                      };
                    })}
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
                  onClick={() => setShowChangeWriterModal(false)}
                  disabled={savingWriter}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold text-xs hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleChangeWriter}
                  disabled={savingWriter || !newWriterId || newWriterId === article.writer?.id}
                  className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shadow-xs"
                >
                  {savingWriter ? "Saving..." : "Save Writer"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showChangeStatusModal && (
        <div
          onClick={() => !savingStatus && setShowChangeStatusModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-100 dark:border-slate-800 animate-in zoom-in-95 duration-150"
          >
            <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Shield className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                  Change Article Status
                </h3>
                <p className="text-[11px] text-slate-400 font-medium mt-0.5">
                  Directly override workflow status for &quot;{product.name}&quot;
                </p>
              </div>
              <button
                onClick={() => setShowChangeStatusModal(false)}
                disabled={savingStatus}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 py-5 space-y-4">
              <div className="p-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 rounded-xl text-xs flex items-center justify-between">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Current Status</span>
                <span className="font-extrabold text-slate-800 dark:text-slate-100">
                  {normalizeArticleStatus(article.status, article.articleLink)}
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  New Article Status <span className="text-rose-500">*</span>
                </label>
                <CustomSelect
                  value={newArticleStatus}
                  onChange={(val) => setNewArticleStatus(val)}
                  placeholder="Select status..."
                  options={[
                    { value: "PENDING", label: "Pending (Pending Writer)" },
                    { value: "IN_PROGRESS", label: "In Progress" },
                    { value: "UPDATED", label: "Updated" },
                    { value: "COMPLETED", label: "Completed (Awaiting Review)" },
                    { value: "APPROVED", label: "Approved" },
                    { value: "REDO", label: "Redo / Needs Changes" },
                    { value: "REDIRECTED", label: "Redirected" },
                  ]}
                />
                {newArticleStatus === "PENDING" && article.articleLink && article.articleLink.trim().length > 0 && (
                  <p className="text-[11px] text-cyan-700 dark:text-cyan-300 font-medium mt-1.5">
                    Note: Because a document link exists on this article, it will automatically normalize to UPDATED.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  Reason / Audit Note <span className="text-slate-400 font-medium">(optional)</span>
                </label>
                <textarea
                  rows={3}
                  value={statusChangeReason}
                  onChange={(e) => setStatusChangeReason(e.target.value)}
                  placeholder="Optional note recorded in article history..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs font-medium text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500/30 resize-none"
                />
              </div>

              <div className="flex gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  onClick={() => setShowChangeStatusModal(false)}
                  disabled={savingStatus}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold text-xs hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleChangeStatus}
                  disabled={
                    savingStatus ||
                    !newArticleStatus ||
                    newArticleStatus === normalizeArticleStatus(article.status, article.articleLink)
                  }
                  className="flex-1 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-bold text-xs transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shadow-xs"
                >
                  {savingStatus ? "Updating..." : "Update Status"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
