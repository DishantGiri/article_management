"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { normalizeArticleStatus, formatArticleStatusLabel } from "@/lib/article-status";
import {
  X,
  ExternalLink,
  Globe,
  ShoppingCart,
  Link2,
  Copy,
  Check,
  Building2,
  Tag,
  LayoutGrid,
  TrendingUp,
  AlertTriangle,
  AlertCircle,
  PlayCircle,
  FileText,
  User,
  UserCheck,
  Clock,
  Send,
  Share2,
  Calendar,
  RotateCcw,
  CheckCircle2,
  PlusCircle,
  Search,
  Loader2,
  Layers,
  Plus,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Lock,
} from "lucide-react";
import { toast } from "react-hot-toast";
import FormattedRemarks, { formatRemarkDate } from "@/components/FormattedRemarks";
import SearchInput from "@/components/SearchInput";
import { fuzzyMatchAny } from "@/lib/fuzzy";
import { getCountryFlag, COUNTRY_NAMES } from "@/lib/geo-constants";
import { cleanOptionalText, cleanUrl, getValidLogGeos, isValidLinkLog } from "@/lib/geo-link-parser";
import { consolidateLinkLogs, formatShortId } from "@/lib/utils";
import { isResearchSite } from "@/lib/researchSiteUtils";

export interface AssignmentProduct {
  id: string;
  name: string;
  slug?: string | null;
  country?: string | null;
  isNative?: boolean;
  siteId?: string | null;
  targetSites?: string | null;
  categoryId: string;
  productCategory?: string | null;
  trendLink?: string;
  trendLevel?: string;
  affiliateName?: string | null;
  previewLink?: string;
  remarks?: string;
  addedAt: string;
  site?: {
    id?: string;
    name: string;
    url?: string;
    allowCountrySpecific?: boolean;
    articlesPerProduct?: number;
    countries?: string[] | string | null;
  } | null;
  category: { id?: string; name: string };
  addedBy: { id?: string; name: string; role?: string };
  researchedBy?: string | null;
  updatedBy?: { id?: string; name: string; role?: string } | null;
  updatedAt?: string | null;
  article?: {
    id: string;
    status: string;
    priority?: string;
    country?: string | null;
    articleLink?: string | null;
    startedAt?: string | null;
    completedAt?: string | null;
    productCreatedAt?: string | null;
    writer?: { id?: string; name: string };
  };
  articles?: Array<{
    id: string;
    status: string;
    priority?: string;
    country?: string | null;
    articleLink?: string | null;
    startedAt?: string | null;
    completedAt?: string | null;
    productCreatedAt?: string | null;
    writer?: { id?: string; name: string };
  }>;
  linkLogs?: Array<{
    id: string;
    productId?: string;
    siteName?: string | null;
    affiliateName: string;
    affiliateLink: string;
    bridgePageLink?: string | null;
    buyLink?: string | null;
    status: string;
    linkerRemarks?: string | null;
    addedAt?: string;
    updatedAt?: string;
    geos?: Array<{
      geo: string;
      affiliateLink?: string | null;
      affiliateName?: string | null;
    }>;
  }>;
}

export interface SiteAvailabilityItem {
  siteId: string;
  siteName: string;
  siteUrl?: string | null;
  allowCountrySpecific?: boolean;
  articlesPerProduct?: number;
  countries?: string[];
  isAvailable: boolean;
  isResearchedTarget?: boolean;
  product?: {
    id: string;
    name: string;
    slug?: string | null;
    country?: string | null;
    categoryId?: string;
    categoryName?: string;
    productCategory?: string | null;
    previewLink?: string | null;
    trendLink?: string | null;
    addedAt?: string;
    addedBy?: string;
    addedByRole?: string | null;
    researchedBy?: string | null;
    researchedByRole?: string | null;
    addedToSiteBy?: string | null;
    addedToSiteByRole?: string | null;
    updatedAt?: string | null;
    articles?: Array<{
      id: string;
      country?: string | null;
      status: string;
      writerName?: string;
      writerId?: string | null;
      articleLink?: string | null;
      startedAt?: string | null;
      completedAt?: string | null;
      productCreatedAt?: string | null;
      isWritten?: boolean;
    }>;
    article?: {
      id: string;
      country?: string | null;
      status: string;
      writerName?: string;
      writerId?: string | null;
      articleLink?: string | null;
      startedAt?: string | null;
      completedAt?: string | null;
      productCreatedAt?: string | null;
      isWritten?: boolean;
    } | null;
    linkCount?: number;
    linkLogs?: AssignmentProduct["linkLogs"];
  } | null;
}

interface AssignmentDetailsModalProps {
  product: AssignmentProduct;
  currentUserRole?: string;
  currentUserId?: string | number;
  onClose: () => void;
  onReportIssue?: (product: AssignmentProduct) => void;
  onUpdate?: () => void;
}

const LINK_STATUS_STYLES: Record<string, { bg: string; text: string; border: string }> = {
  ACCEPTED: {
    bg: "bg-emerald-50 dark:bg-emerald-950/60",
    text: "text-emerald-700 dark:text-emerald-300",
    border: "border-emerald-200 dark:border-emerald-800/60",
  },
  REQUESTED: {
    bg: "bg-sky-50 dark:bg-sky-950/60",
    text: "text-sky-700 dark:text-sky-300",
    border: "border-sky-200 dark:border-sky-800/60",
  },
  ISSUE: {
    bg: "bg-rose-50 dark:bg-rose-950/60",
    text: "text-rose-700 dark:text-rose-300",
    border: "border-rose-200 dark:border-rose-800/60",
  },
  NEED_TO_CHECK: {
    bg: "bg-amber-50 dark:bg-amber-950/60",
    text: "text-amber-700 dark:text-amber-300",
    border: "border-amber-200 dark:border-amber-800/60",
  },
  PRESELL_PAGE: {
    bg: "bg-purple-50 dark:bg-purple-950/60",
    text: "text-purple-700 dark:text-purple-300",
    border: "border-purple-200 dark:border-purple-800/60",
  },
  REDIRECTED: {
    bg: "bg-indigo-50 dark:bg-indigo-950/60",
    text: "text-indigo-700 dark:text-indigo-300",
    border: "border-indigo-200 dark:border-indigo-800/60",
  },
  CANCELED: {
    bg: "bg-slate-100 dark:bg-slate-800",
    text: "text-slate-600 dark:text-slate-400",
    border: "border-slate-200 dark:border-slate-700",
  },
};

const ARTICLE_STATUS_STYLES: Record<string, { bg: string; text: string }> = {
  PENDING: { bg: "bg-amber-100 dark:bg-amber-950/60", text: "text-amber-800 dark:text-amber-300" },
  IN_PROGRESS: { bg: "bg-blue-100 dark:bg-blue-950/60", text: "text-blue-800 dark:text-blue-300" },
  COMPLETED: { bg: "bg-indigo-100 dark:bg-indigo-950/60", text: "text-indigo-800 dark:text-indigo-300" },
  APPROVED: { bg: "bg-emerald-100 dark:bg-emerald-950/60", text: "text-emerald-800 dark:text-emerald-300" },
  REDO: { bg: "bg-rose-100 dark:bg-rose-950/60", text: "text-rose-800 dark:text-rose-300" },
  REDIRECTED: { bg: "bg-amber-100 dark:bg-amber-950/60", text: "text-amber-800 dark:text-amber-300" },
  UPDATED: { bg: "bg-cyan-100 dark:bg-cyan-950/60", text: "text-cyan-800 dark:text-cyan-300" },
};

const ensureExternalUrl = (url: string | null | undefined) => {
  if (!url) return "#";
  const trimmed = url.trim();
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }
  return `https://${trimmed}`;
};

export default function AssignmentDetailsModal({
  product,
  currentUserRole,
  currentUserId,
  onClose,
  onReportIssue,
  onUpdate,
}: AssignmentDetailsModalProps) {
  const { data: session } = useSession();
  const router = useRouter();
  const [mounted, setMounted] = useState<boolean>(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [activeLogIndex, setActiveLogIndex] = useState<number>(0);
  const [selectedGeo, setSelectedGeo] = useState<string | null>(null);
  const [startingWriting, setStartingWriting] = useState<boolean>(false);
  const linkTabsScrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLinksLeft, setCanScrollLinksLeft] = useState<boolean>(false);
  const [canScrollLinksRight, setCanScrollLinksRight] = useState<boolean>(false);

  useEffect(() => {
    setMounted(true);
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, []);

  // Site Network Availability & Publishing states
  const [siteAvailability, setSiteAvailability] = useState<SiteAvailabilityItem[]>([]);
  const [loadingSites, setLoadingSites] = useState<boolean>(false);
  const [addingSiteId, setAddingSiteId] = useState<string | null>(null);
  const [removingSiteId, setRemovingSiteId] = useState<string | null>(null);
  const [siteToRemove, setSiteToRemove] = useState<SiteAvailabilityItem | null>(null);
  const [batchAdding, setBatchAdding] = useState<boolean>(false);
  const [siteFilterTab, setSiteFilterTab] = useState<"all" | "available" | "missing">("all");
  const [siteSearchQuery, setSiteSearchQuery] = useState<string>("");

  const activeUserId = String(currentUserId || session?.user?.id || "");
  const isWriterView = currentUserRole === "WRITER";
  const canWriteArticle = currentUserRole === "WRITER" || currentUserRole === "TEAM_LEAD";
  const canManageSites =
    currentUserRole === "LINKER" ||
    currentUserRole === "ADMIN" ||
    currentUserRole === "SUPER_ADMIN" ||
    currentUserRole === "PRODUCT_RESEARCHER";

  // Resolve original Product Researcher name (never overwritten by linker/admin)
  const originalResearcher = useMemo(() => {
    if (product.researchedBy) return product.researchedBy;
    if (product.remarks) {
      const match = product.remarks.match(/Researched by:\s*([^.\n,]+)/i);
      if (match && match[1]?.trim()) return match[1].trim();
    }
    if (product.addedBy?.role === "PRODUCT_RESEARCHER") {
      return product.addedBy.name;
    }
    return null;
  }, [product]);

  const fetchSiteAvailability = useCallback(async (silent = false) => {
    if (!product?.id) return;
    if (!silent) setLoadingSites(true);
    try {
      const roleQuery = currentUserRole ? `?role=${encodeURIComponent(currentUserRole)}` : "";
      const res = await fetch(`/api/products/${product.id}/site-availability${roleQuery}`);
      if (res.ok) {
        const data = await res.json();
        setSiteAvailability(data.sites || []);
      }
    } catch (err) {
      console.error("Failed to load site availability:", err);
    } finally {
      if (!silent) setLoadingSites(false);
    }
  }, [product?.id, currentUserRole]);

  useEffect(() => {
    fetchSiteAvailability();
  }, [fetchSiteAvailability]);

  const handleAddToSite = async (targetSiteId: string, targetSiteName: string) => {
    setAddingSiteId(targetSiteId);
    try {
      const res = await fetch(`/api/products/${product.id}/site-availability`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetSiteId }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to add product to site");
      }
      toast.success(`Successfully added "${product.name}" to ${targetSiteName}! Assigned for writing.`);

      // Optimistic / smooth in-place update of site card
      setSiteAvailability((prev) =>
        prev.map((s) => {
          if (s.siteId === targetSiteId) {
            const createdItem = data.created?.find((c: any) => c.product?.siteId === targetSiteId);
            const prod = createdItem?.product;
            return {
              ...s,
              isAvailable: true,
              product: {
                id: prod?.id || s.product?.id || 0,
                name: prod?.name || s.product?.name || product.name,
                addedBy: session?.user?.name || "You",
                addedToSiteBy: session?.user?.name || "You",
                researchedBy: s.product?.researchedBy || originalResearcher || product.researchedBy || null,
                linkCount: 0,
                article: createdItem?.article
                  ? {
                      id: createdItem.article.id,
                      status: createdItem.article.status || "PENDING",
                      writerName: "Unassigned",
                    }
                  : null,
              },
            };
          }
          return s;
        })
      );

      // Silent background refresh to guarantee clean data without showing the full loader
      await fetchSiteAvailability(true);
      onUpdate?.();
    } catch (err: any) {
      toast.error(err.message || "Failed to add product to site");
    } finally {
      setAddingSiteId(null);
    }
  };

  const handleAddAllMissingSites = async () => {
    const missingSiteIds = siteAvailability.filter((s) => !s.isAvailable).map((s) => s.siteId);
    if (missingSiteIds.length === 0) return;
    setBatchAdding(true);
    try {
      const res = await fetch(`/api/products/${product.id}/site-availability`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetSiteIds: missingSiteIds }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to add product to sites");
      }
      toast.success(`Successfully added "${product.name}" to ${data.createdCount} sites!`);

      // Optimistic / smooth in-place update
      setSiteAvailability((prev) =>
        prev.map((s) => {
          if (missingSiteIds.includes(s.siteId)) {
            const createdItem = data.created?.find((c: any) => c.product?.siteId === s.siteId);
            const prod = createdItem?.product;
            return {
              ...s,
              isAvailable: true,
              product: {
                id: prod?.id || s.product?.id || 0,
                name: prod?.name || s.product?.name || product.name,
                addedBy: session?.user?.name || "You",
                addedToSiteBy: session?.user?.name || "You",
                researchedBy: s.product?.researchedBy || originalResearcher || product.researchedBy || null,
                linkCount: 0,
                article: createdItem?.article
                  ? {
                      id: createdItem.article.id,
                      status: createdItem.article.status || "PENDING",
                      writerName: "Unassigned",
                    }
                  : null,
              },
            };
          }
          return s;
        })
      );

      // Silent background refresh
      await fetchSiteAvailability(true);
      onUpdate?.();
    } catch (err: any) {
      toast.error(err.message || "Failed to add to all missing sites");
    } finally {
      setBatchAdding(false);
    }
  };

  const handleRemoveFromSite = async (targetSite: SiteAvailabilityItem, force: boolean = false) => {
    setRemovingSiteId(targetSite.siteId);
    try {
      const res = await fetch(`/api/products/${product.id}/site-availability`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetSiteId: targetSite.siteId,
          targetProductId: targetSite.product?.id,
          force,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (data.requiresConfirmation) {
          setSiteToRemove(targetSite);
          return;
        }
        throw new Error(data.error || "Failed to remove product from site");
      }

      toast.success(`Removed "${product.name}" from ${targetSite.siteName}!`);
      setSiteToRemove(null);

      // In-place optimistic update
      setSiteAvailability((prev) =>
        prev.map((s) =>
          s.siteId === targetSite.siteId
            ? { ...s, isAvailable: false, product: null }
            : s
        )
      );

      // If this was the current modal product itself
      if (data.wasCurrentModalProduct || targetSite.siteId === product.siteId) {
        toast("Current product was removed from this site. Closing details.", { icon: "ℹ️" });
        onUpdate?.();
        onClose();
        return;
      }

      await fetchSiteAvailability(true);
      onUpdate?.();
    } catch (err: any) {
      toast.error(err.message || "Failed to remove product from site");
    } finally {
      setRemovingSiteId(null);
    }
  };

  const availableCount = siteAvailability.filter((s) => s.isAvailable).length;
  const missingCount = siteAvailability.length - availableCount;

  const isSlotStartableForUser = useCallback(
    (
      slot: { id: string; status: string; articleLink?: string | null; writerId?: string | null },
      siteArts: Array<{ id: string; status: string; articleLink?: string | null; writerId?: string | null }>
    ) => {
      const norm = normalizeArticleStatus(slot.status, slot.articleLink);
      if (norm !== "PENDING") return false;
      if (slot.writerId && (!activeUserId || String(slot.writerId) !== activeUserId)) return false;
      const heldSameSite = Boolean(
        activeUserId &&
          siteArts.some(
            (other) =>
              other.id !== slot.id &&
              String(other.writerId || "") === activeUserId &&
              ["IN_PROGRESS", "COMPLETED", "APPROVED", "REDO"].includes(
                normalizeArticleStatus(other.status, other.articleLink)
              )
          )
      );
      return !heldSameSite;
    },
    [activeUserId]
  );

  const startableSlotsFromSites = useMemo(() => {
    const slots: Array<{
      id: string;
      siteId: string;
      siteName: string;
      country: string | null;
      writerId: string | null;
    }> = [];
    for (const s of siteAvailability) {
      if (!s.isAvailable) continue;
      const siteArts =
        s.product?.articles && s.product.articles.length > 0
          ? s.product.articles
          : s.product?.article
          ? [s.product.article]
          : [];
      for (const slot of siteArts) {
        if (isSlotStartableForUser(slot, siteArts)) {
          slots.push({
            id: slot.id,
            siteId: s.siteId,
            siteName: s.siteName,
            country: slot.country || null,
            writerId: slot.writerId || null,
          });
        }
      }
    }
    return slots;
  }, [siteAvailability, isSlotStartableForUser]);

  const filteredSites = useMemo(() => {
    return siteAvailability.filter((s) => {
      if (isWriterView && !s.isAvailable) return false;
      if (siteFilterTab === "available" && !s.isAvailable) return false;
      if (!isWriterView && siteFilterTab === "missing" && s.isAvailable) return false;
      if (siteSearchQuery.trim()) {
        return fuzzyMatchAny([s.siteName, s.siteUrl], siteSearchQuery);
      }
      return true;
    });
  }, [siteAvailability, siteFilterTab, siteSearchQuery, isWriterView]);

  const linkLogs = useMemo(() => {
    const prodIdToSiteName = new Map<string, string>();
    for (const s of siteAvailability) {
      if (s.isAvailable && s.product?.id) {
        prodIdToSiteName.set(s.product.id, s.siteName);
      }
    }

    const byId = new Map<string, NonNullable<AssignmentProduct["linkLogs"]>[0]>();
    for (const l of product.linkLogs || []) {
      const sanitizedGeos = getValidLogGeos(l);
      const siteLabel =
        l.siteName ||
        (l.productId ? prodIdToSiteName.get(l.productId) : undefined) ||
        (!isResearchSite(product.site?.name) ? product.site?.name : undefined);
      const entry = {
        ...l,
        productId: l.productId || product.id,
        siteName: siteLabel || null,
        geos: sanitizedGeos,
      };
      if (isValidLinkLog(entry)) {
        byId.set(entry.id, entry);
      }
    }

    for (const s of siteAvailability) {
      if (!s.isAvailable || !s.product?.linkLogs) continue;
      for (const l of s.product.linkLogs) {
        const sanitizedGeos = getValidLogGeos(l);
        const entry = {
          ...l,
          productId: l.productId || s.product.id,
          siteName: l.siteName || s.siteName,
          geos: sanitizedGeos,
        };
        if (isValidLinkLog(entry) && !byId.has(entry.id)) {
          byId.set(entry.id, entry);
        }
      }
    }

    return consolidateLinkLogs(Array.from(byId.values()));
  }, [product.linkLogs, product.id, product.site?.name, siteAvailability]);

  const effectivePreviewLink = useMemo(() => {
    return (
      cleanUrl(product.previewLink) ||
      siteAvailability.map((s) => cleanUrl(s.product?.previewLink)).find(Boolean) ||
      null
    );
  }, [product.previewLink, siteAvailability]);

  const effectiveTrendLink = useMemo(() => {
    return (
      cleanUrl(product.trendLink) ||
      siteAvailability.map((s) => cleanUrl(s.product?.trendLink)).find(Boolean) ||
      null
    );
  }, [product.trendLink, siteAvailability]);

  const effectiveArticleLink = useMemo(() => {
    return (
      cleanUrl(product.article?.articleLink) ||
      siteAvailability.map((s) => cleanUrl(s.product?.article?.articleLink)).find(Boolean) ||
      null
    );
  }, [product.article?.articleLink, siteAvailability]);

  const hasLinkLogs = linkLogs.length > 0;
  const currentLog = linkLogs[activeLogIndex] || linkLogs[0];
  const validCurrentGeos = useMemo(() => getValidLogGeos(currentLog), [currentLog]);

  useEffect(() => {
    if (activeLogIndex >= linkLogs.length && linkLogs.length > 0) {
      setActiveLogIndex(0);
    }
  }, [activeLogIndex, linkLogs.length]);

  useEffect(() => {
    setSelectedGeo(null);
  }, [activeLogIndex, product.id]);

  const checkLinkTabsScroll = useCallback(() => {
    const el = linkTabsScrollRef.current;
    if (!el) {
      setCanScrollLinksLeft(false);
      setCanScrollLinksRight(false);
      return;
    }
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanScrollLinksLeft(scrollLeft > 4);
    setCanScrollLinksRight(scrollLeft + clientWidth < scrollWidth - 4);
  }, []);

  const scrollLinkTabs = (direction: "left" | "right") => {
    const el = linkTabsScrollRef.current;
    if (!el) return;
    const scrollAmount = 260;
    el.scrollBy({
      left: direction === "left" ? -scrollAmount : scrollAmount,
      behavior: "smooth",
    });
    setTimeout(checkLinkTabsScroll, 280);
  };

  useEffect(() => {
    const raf = requestAnimationFrame(checkLinkTabsScroll);
    window.addEventListener("resize", checkLinkTabsScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", checkLinkTabsScroll);
    };
  }, [checkLinkTabsScroll, linkLogs.length]);

  useEffect(() => {
    const el = linkTabsScrollRef.current;
    if (!el) return;
    const activeEl = el.querySelector<HTMLElement>('[data-active="true"]');
    if (activeEl) {
      activeEl.scrollIntoView({ behavior: "smooth", inline: "nearest", block: "nearest" });
      setTimeout(checkLinkTabsScroll, 280);
    }
  }, [activeLogIndex, checkLinkTabsScroll]);

  const activeGeoEntry = validCurrentGeos.find(
    (g) => g.geo.toUpperCase() === selectedGeo?.toUpperCase()
  );

  const activeAffiliateName =
    activeGeoEntry?.affiliateName?.trim() ||
    currentLog?.affiliateName?.trim() ||
    validCurrentGeos[0]?.affiliateName?.trim() ||
    "Standard Affiliate";

  const activeAffiliateLink =
    cleanUrl(activeGeoEntry?.affiliateLink) ||
    cleanUrl(currentLog?.affiliateLink) ||
    cleanUrl(validCurrentGeos[0]?.affiliateLink) ||
    "";

  const handleCopy = (text: string, key: string, label: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    toast.success(`Copied ${label}!`);
    setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  const handleCopyAllLinks = (log: (typeof linkLogs)[0]) => {
    const validLogGeos = getValidLogGeos(log);
    const activeGeo = selectedGeo
      ? validLogGeos.find((g) => g.geo.toUpperCase() === selectedGeo.toUpperCase())
      : null;
    const affLink = cleanUrl(activeGeo?.affiliateLink) || cleanUrl(log.affiliateLink);
    const affName = activeGeo?.affiliateName || log.affiliateName;
    const bridge = cleanUrl(log.bridgePageLink);
    const buy = cleanUrl(log.buyLink);

    const lines = [
      `Product: ${product.name}`,
      log.siteName || product.site?.name ? `Site: ${log.siteName || product.site?.name}` : null,
      selectedGeo
        ? (() => {
            const fullName = COUNTRY_NAMES[selectedGeo.toUpperCase()];
            return fullName && fullName.toUpperCase() !== selectedGeo.toUpperCase()
              ? `Selected Geo: ${selectedGeo} (${fullName})`
              : `Selected Geo: ${selectedGeo}`;
          })()
        : null,
      affName ? `Affiliate Network: ${affName}` : null,
      bridge ? `Bridge Page: ${bridge}` : null,
      buy ? `Buy Link: ${buy}` : null,
      effectivePreviewLink ? `Preview Link: ${effectivePreviewLink}` : null,
      affLink ? `Affiliate Link: ${affLink}` : null,
      !selectedGeo && validLogGeos.length > 0
        ? `Country Links:\n${validLogGeos
            .map((g) => `  - ${g.geo}: ${cleanUrl(g.affiliateLink) || affLink || ""}`)
            .filter((line) => !line.endsWith(": "))
            .join("\n")}`
        : null,
    ].filter(Boolean);

    navigator.clipboard.writeText(lines.join("\n"));
    setCopiedKey("all-links");
    toast.success(
      selectedGeo
        ? `Copied all routing links for ${selectedGeo} to clipboard!`
        : "Copied all routing links to clipboard!"
    );
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const [startingWritingArticleId, setStartingWritingArticleId] = useState<string | null>(null);

  const handleStartWritingForArticle = async (articleId: string, targetSiteName: string) => {
    if (!articleId) return;
    setStartingWritingArticleId(articleId);
    try {
      const uId = currentUserId || "";
      const res = await fetch(`/api/articles/${articleId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "IN_PROGRESS", writerId: uId, callerId: uId }),
      });
      if (res.ok) {
        toast.success(`Started writing on ${targetSiteName}! Navigating to tracker...`);
        onUpdate?.();
        onClose();
        router.push("/#writer-tracker");
      } else {
        const err = await res.json();
        toast.error(err.error || "Failed to start writing");
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to start writing");
    } finally {
      setStartingWritingArticleId(null);
    }
  };

  const handleStartWriting = async () => {
    if (!product.article) return;
    setStartingWriting(true);
    try {
      const uId = currentUserId || 1;
      const res = await fetch(`/api/articles/${product.article.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "IN_PROGRESS", writerId: uId, callerId: uId }),
      });
      if (res.ok) {
        toast.success("Started writing! Navigating to tracker...");
        onUpdate?.();
        onClose();
        router.push("/#writer-tracker");
      } else {
        const err = await res.json();
        toast.error(err.error || "Failed to start writing");
        setStartingWriting(false);
      }
    } catch (e: any) {
      toast.error(e.message || "Failed to start writing");
      setStartingWriting(false);
    }
  };

  if (!mounted) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col border border-slate-200 dark:border-slate-800 overflow-hidden animate-in zoom-in-95 duration-150">
        {/* Top Header Bar */}
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#6D8196]/10 dark:bg-[#6D8196]/20 border border-[#6D8196]/20 flex items-center justify-center text-[#6D8196] dark:text-sky-400 shadow-2xs">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                  Assignment Details
                </h2>
                <span
                  title={product.id}
                  className="text-[11px] font-mono font-bold text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700"
                >
                  {formatShortId(product.id)}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                Product specifications, affiliate routing, and target country links
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center justify-center transition cursor-pointer"
            title="Close (ESC)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 sm:space-y-6 flex-1 text-slate-800 dark:text-slate-200">
          {/* Product Title & Metadata Section */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex-1 min-w-0 sm:min-w-[240px]">
                <div className="flex items-center gap-2 group">
                  <h3 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                    {product.name}
                  </h3>
                  <button
                    onClick={() => handleCopy(product.name, "product-name", "Product Name")}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-[#6D8196] hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                    title="Copy Product Name"
                  >
                    {copiedKey === "product-name" ? (
                      <Check className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                </div>

                {/* Product Slug */}
                {(() => {
                  const slug = product.slug || product.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
                  return (
                    <div className="flex items-center gap-2 mt-1">
                      <span className="inline-flex items-center gap-1 text-xs font-mono font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 rounded-md border border-indigo-200/80 dark:border-indigo-800/60">
                        /{slug}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(slug, "product-slug", "Product Slug")}
                        className="text-[11px] text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-300 cursor-pointer flex items-center gap-1 transition"
                        title="Copy Product Slug"
                      >
                        {copiedKey === "product-slug" ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-600" />
                            <span className="text-emerald-600">Copied!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copy Slug</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })()}

                {/* Metadata Pills */}
                <div className="flex flex-wrap items-center gap-2 mt-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 text-xs font-semibold border border-slate-200 dark:border-slate-700/60 shadow-2xs">
                    <Building2 className="w-3.5 h-3.5 text-[#6D8196]" />
                    <span>{(!product.site?.name || isResearchSite(product.site.name)) ? "No Site" : product.site.name}</span>
                  </span>

                  {product.targetSites && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-xs font-semibold border border-amber-200 dark:border-amber-800/60 shadow-2xs">
                      <Globe className="w-3.5 h-3.5 text-amber-500" />
                      <span>Target Sites: {product.targetSites}</span>
                    </span>
                  )}

                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 text-xs font-semibold border border-slate-200 dark:border-slate-700/60 shadow-2xs">
                    <LayoutGrid className="w-3.5 h-3.5 text-[#6D8196]" />
                    <span>Type: {product.category?.name || "-"}</span>
                  </span>

                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 text-xs font-semibold border border-slate-200 dark:border-slate-700/60 shadow-2xs">
                    <Tag className="w-3.5 h-3.5 text-[#6D8196]" />
                    <span>Category: {product.productCategory || "-"}</span>
                  </span>

                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border shadow-2xs ${
                      product.isNative
                        ? "bg-zinc-950 text-white dark:bg-[#8EAAC4] dark:text-[#0B0D10] border-zinc-950 dark:border-[#8EAAC4]"
                        : "bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 border-zinc-300 dark:border-zinc-700"
                    }`}
                  >
                    <span>{product.isNative ? "Native Product" : "Standard Product"}</span>
                  </span>

                  {product.trendLevel && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-xs font-bold border border-amber-200 dark:border-amber-800/60 shadow-2xs">
                      <TrendingUp className="w-3.5 h-3.5 text-amber-500" />
                      <span>{product.trendLevel} Trend</span>
                    </span>
                  )}

                  {(() => {
                    const effectiveCountry = cleanOptionalText(product.country || product.article?.country);
                    if (!effectiveCountry) return null;
                    return (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-xs font-bold border border-indigo-200 dark:border-indigo-800/60 shadow-2xs">
                        <span>{getCountryFlag(effectiveCountry)}</span>
                        <span className="uppercase">{effectiveCountry}</span>
                      </span>
                    );
                  })()}

                  {/* Researched by attribution */}
                  {originalResearcher ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300 text-xs font-semibold border border-blue-200/80 dark:border-blue-800/60 shadow-2xs">
                      <User className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      <span>
                        Researched by: <strong>{originalResearcher}</strong>
                      </span>
                    </span>
                  ) : product.addedBy?.role === "PRODUCT_RESEARCHER" ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300 text-xs font-semibold border border-blue-200/80 dark:border-blue-800/60 shadow-2xs">
                      <User className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      <span>
                        Researched by: <strong>{product.addedBy.name}</strong>
                        <span className="text-[10px] text-blue-500/80 ml-1">
                          (Product Researcher)
                        </span>
                      </span>
                    </span>
                  ) : null}

                  {/* Added by attribution (shows who created or imported this product entry) */}
                  {product.addedBy?.name && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 text-xs font-semibold border border-slate-200 dark:border-slate-700/60 shadow-2xs">
                      <UserCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>
                        Added by: <strong>{product.addedBy.name}</strong>
                        {product.addedBy.role && (
                          <span className="text-[10px] text-slate-400 ml-1">
                            ({product.addedBy.role.replace(/_/g, " ")})
                          </span>
                        )}
                      </span>
                    </span>
                  )}

                  {product.addedAt && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 text-xs font-semibold border border-slate-200 dark:border-slate-700/60 shadow-2xs">
                      <Calendar className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                      <span>
                        Added:{" "}
                        <strong>
                          {new Date(product.addedAt).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </strong>
                      </span>
                    </span>
                  )}

                  {product.article?.startedAt && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-800 dark:text-indigo-300 text-xs font-semibold border border-indigo-200/80 dark:border-indigo-800/60 shadow-2xs">
                      <Calendar className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400" />
                      <span>
                        Write Date:{" "}
                        <strong>
                          {new Date(product.article.startedAt).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </strong>
                      </span>
                    </span>
                  )}

                  {(product.article?.completedAt || product.article?.productCreatedAt) && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 text-xs font-semibold border border-emerald-200/80 dark:border-emerald-800/60 shadow-2xs">
                      <Calendar className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>
                        Publish Date:{" "}
                        <strong>
                          {new Date(
                            product.article.completedAt || product.article.productCreatedAt!
                          ).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </strong>
                      </span>
                    </span>
                  )}

                  {product.updatedBy?.name && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 text-xs font-semibold border border-slate-200 dark:border-slate-700/60 shadow-2xs">
                      <User className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      <span>
                        {(!product.site?.name || isResearchSite(product.site.name)) ? "Modified by: " : "Added to site by: "}
                        <strong>{product.updatedBy.name}</strong>
                        {product.updatedBy.role && (
                          <span className="text-[10px] text-slate-400 ml-1">
                            ({product.updatedBy.role.replace(/_/g, " ")})
                          </span>
                        )}
                        {product.updatedAt && (
                          <span className="text-[10px] text-slate-400 ml-1">
                            on {new Date(product.updatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                          </span>
                        )}
                      </span>
                    </span>
                  )}
                </div>
              </div>

              {/* Trend, Preview & Article External Links */}
              {(() => {
                const cleanTrend = effectiveTrendLink || "";
                const cleanPreview = effectivePreviewLink || "";
                const normalizeUrl = (u: string) =>
                  u.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/+$/, "");
                const isSameLink = cleanTrend && cleanPreview && normalizeUrl(cleanTrend) === normalizeUrl(cleanPreview);
                const showTrendLink = Boolean(cleanTrend && !isSameLink);
                const showPreviewLink = Boolean(cleanPreview);
                const showArticleLink = Boolean(effectiveArticleLink);

                if (!showTrendLink && !showPreviewLink && !showArticleLink) return null;

                return (
                  <div className="flex flex-wrap items-center gap-2">
                    {showTrendLink && (
                      <a
                        href={ensureExternalUrl(cleanTrend)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 shadow-2xs transition"
                      >
                        <TrendingUp className="w-3.5 h-3.5 text-[#6D8196]" />
                        <span>Trend Link</span>
                        <ExternalLink className="w-3 h-3 text-slate-400" />
                      </a>
                    )}

                    {showPreviewLink && (
                      <a
                        href={ensureExternalUrl(cleanPreview)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50/70 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 rounded-xl text-xs font-semibold border border-indigo-200/80 dark:border-indigo-800/50 shadow-2xs transition"
                      >
                        <Globe className="w-3.5 h-3.5 text-indigo-500" />
                        <span>Preview Link</span>
                        <ExternalLink className="w-3 h-3 text-indigo-400" />
                      </a>
                    )}

                    {showArticleLink && effectiveArticleLink && (
                      <a
                        href={ensureExternalUrl(effectiveArticleLink)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50/70 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 rounded-xl text-xs font-semibold border border-emerald-200/80 dark:border-emerald-800/50 shadow-2xs transition"
                      >
                        <FileText className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Article Link</span>
                        <ExternalLink className="w-3 h-3 text-emerald-400" />
                      </a>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Product Remarks */}
            {product.remarks && (
              <div className="p-3.5 bg-amber-50/70 dark:bg-amber-950/30 rounded-2xl border border-amber-200/80 dark:border-amber-900/50 text-xs text-amber-900 dark:text-amber-200 space-y-1.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span className="font-bold uppercase tracking-wider text-[10px] text-amber-700 dark:text-amber-400">
                      Product Instructions / Remarks
                    </span>
                  </div>
                  {product.addedAt && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-400 bg-white/80 dark:bg-slate-900/80 px-2 py-0.5 rounded-md border border-amber-200/60 dark:border-amber-900/60 shadow-2xs">
                      <Calendar className="w-3 h-3 text-amber-500 shrink-0" />
                      {formatRemarkDate(product.addedAt)}
                    </span>
                  )}
                </div>
                <FormattedRemarks remarks={product.remarks} date={product.addedAt} textClass="text-xs font-medium" />
              </div>
            )}

            {/* Article Assignment Info (supports single or multi-article e.g. EN & DE) */}
            {(() => {
              const prodArts =
                Array.isArray(product.articles) && product.articles.length > 0
                  ? product.articles
                  : product.article
                  ? [product.article]
                  : [];
              if (prodArts.length === 0) return null;
              return (
                <div className="space-y-2">
                  {prodArts.map((artItem, idx) => {
                    const modalStatus = normalizeArticleStatus(artItem.status, artItem.articleLink);
                    return (
                      <div
                        key={artItem.id}
                        className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200/80 dark:border-slate-700/60 flex flex-wrap items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold">
                            <User className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-slate-900 dark:text-slate-100">
                                {artItem.writer?.name || "Unassigned Writer"}
                              </span>
                              {(artItem.country || prodArts.length > 1) && (
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60">
                                  {artItem.country || `Slot #${idx + 1}`}
                                </span>
                              )}
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase ${ARTICLE_STATUS_STYLES[modalStatus]?.bg || "bg-slate-100"
                                  } ${ARTICLE_STATUS_STYLES[modalStatus]?.text || "text-slate-700"}`}
                              >
                                {formatArticleStatusLabel(modalStatus)}
                              </span>
                            </div>
                            <span title={artItem.id} className="text-[11px] text-slate-500 dark:text-slate-400">
                              Article ID {formatShortId(artItem.id)} • {artItem.country ? `${artItem.country} edition` : "Assigned for content creation"}
                            </span>
                          </div>
                        </div>

                        {currentUserRole !== "WRITER" && currentUserRole !== "LINKER" && (
                          <Link
                            href={`/articles/${artItem.id}`}
                            className="px-3 py-1.5 bg-white dark:bg-slate-700 hover:bg-slate-100 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-600 shadow-2xs transition flex items-center gap-1.5"
                          >
                            <span>View Article</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </Link>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>

          {/* ─── WEBSITE NETWORK AVAILABILITY & LINKER PUBLISHING ─── */}
          <div className="p-4 sm:p-5 bg-gradient-to-br from-slate-50 via-slate-50/80 to-indigo-50/20 dark:from-slate-850 dark:via-slate-850/90 dark:to-indigo-950/20 rounded-2xl border border-slate-200 dark:border-slate-750 shadow-2xs space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200/80 dark:border-slate-700/80">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <Globe className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <h4 className="text-sm font-extrabold text-slate-900 dark:text-white tracking-tight">
                    Website Network Availability
                  </h4>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${
                      availableCount === siteAvailability.length && siteAvailability.length > 0
                        ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                        : "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800"
                    }`}
                  >
                    {loadingSites
                      ? "Checking..."
                      : isWriterView
                      ? `${availableCount} Assigned ${availableCount === 1 ? "Site" : "Sites"}`
                      : `${availableCount} of ${siteAvailability.length} Sites Published`}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isWriterView
                    ? "Track your assigned websites for this product and start writing on available pending slots"
                    : "Track which network websites have this product and assign it to missing sites"}
                </p>
              </div>

              {/* Action: Add to All Missing Sites */}
              {canManageSites && missingCount > 0 && !loadingSites && (
                <button
                  type="button"
                  disabled={batchAdding}
                  onClick={handleAddAllMissingSites}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition shadow-xs disabled:opacity-50 cursor-pointer self-start sm:self-auto shrink-0"
                  title={`Publish ${product.name} to all ${missingCount} missing websites with 1 click`}
                >
                  {batchAdding ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Adding to all...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>Publish to All Missing ({missingCount})</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {/* Filter Tabs & Quick Search */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
              <div className="flex items-center p-1 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 text-xs">
                <button
                  type="button"
                  onClick={() => setSiteFilterTab("all")}
                  className={`px-3 py-1 rounded-lg font-bold transition cursor-pointer ${
                    siteFilterTab === "all"
                      ? "bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs"
                      : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  All ({siteAvailability.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSiteFilterTab("available")}
                  className={`px-3 py-1 rounded-lg font-bold transition cursor-pointer flex items-center gap-1 ${
                    siteFilterTab === "available"
                      ? "bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 shadow-2xs"
                      : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Available ({availableCount})
                </button>
                {!isWriterView && (
                  <button
                    type="button"
                    onClick={() => setSiteFilterTab("missing")}
                    className={`px-3 py-1 rounded-lg font-bold transition cursor-pointer flex items-center gap-1 ${
                      siteFilterTab === "missing"
                        ? "bg-slate-200/70 dark:bg-slate-750 text-slate-800 dark:text-slate-200 shadow-2xs"
                        : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                    Not Added ({missingCount})
                  </button>
                )}
              </div>

              {siteAvailability.length > 4 && (
                <SearchInput
                  value={siteSearchQuery}
                  onChange={setSiteSearchQuery}
                  placeholder="Filter site..."
                  className="relative w-full sm:w-48"
                  iconClassName="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  inputClassName="w-full pl-8 pr-7 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              )}
            </div>

            {/* Sites Grid Display */}
            {loadingSites ? (
              <div className="py-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-indigo-500" />
                <span>Checking network availability across all websites...</span>
              </div>
            ) : filteredSites.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400 italic bg-white/50 dark:bg-slate-900/50 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                No sites match the current filter.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-80 overflow-y-auto pr-1">
                {filteredSites.map((site) => {
                  const isCurrentModalSite = site.siteId === product.siteId;
                  const isAdding = addingSiteId === site.siteId;

                  return (
                    <div
                      key={site.siteId}
                      className={`p-3.5 rounded-xl border transition flex flex-col justify-between gap-2.5 ${
                        site.isAvailable
                          ? isCurrentModalSite
                            ? "bg-indigo-50/60 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800 shadow-2xs"
                            : "bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-800 shadow-2xs"
                          : "bg-slate-100/50 dark:bg-slate-900/40 border-dashed border-slate-200 dark:border-slate-800"
                      }`}
                    >
                      {/* Top: Site Name & Status */}
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2 min-w-0 flex-1">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 mt-1 ${
                                site.isAvailable
                                  ? "bg-emerald-500 ring-2 ring-emerald-500/20"
                                  : "bg-slate-300 dark:bg-slate-600"
                              }`}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <h4
                                  className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white break-words leading-tight"
                                  title={site.siteName}
                                >
                                  {site.siteName}
                                </h4>
                                {isCurrentModalSite && (
                                  <span className="text-[9px] px-1.5 py-0.2 rounded font-extrabold uppercase bg-indigo-100 dark:bg-indigo-900 text-indigo-800 dark:text-indigo-200 shrink-0">
                                    Current
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Top-right Status Badge */}
                          <div className="shrink-0">
                            {site.isAvailable ? (
                              <span className="font-extrabold text-[10px] text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/80 px-2 py-0.5 rounded-md border border-emerald-200/50 dark:border-emerald-800/50">
                                Available
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-400 dark:text-slate-500 font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700/60">
                                Not Added
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Status detail line */}
                        <div className="flex items-center gap-1.5 flex-wrap text-[10px] text-slate-500 dark:text-slate-400 pl-4">
                          {site.isAvailable ? (
                            <>
                              {(() => {
                                const siteArts =
                                  site.product?.articles && site.product.articles.length > 0
                                    ? site.product.articles
                                    : site.product?.article
                                    ? [site.product.article]
                                    : [];
                                if (siteArts.length === 0) {
                                  return <span className="text-slate-400 font-medium">Ready for Writer</span>;
                                }
                                if (siteArts.length === 1) {
                                  const a0 = siteArts[0];
                                  return (
                                    <span className="font-semibold text-slate-600 dark:text-slate-300">
                                      Article{a0.country ? ` (${a0.country})` : ""}: <strong>{a0.status}</strong> ({a0.writerName})
                                    </span>
                                  );
                                }
                                return (
                                  <span className="inline-flex items-center gap-1 flex-wrap font-semibold text-slate-600 dark:text-slate-300">
                                    {siteArts.map((sa, idx) => (
                                      <span
                                        key={sa.id}
                                        className="px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[9px] font-bold"
                                      >
                                        {sa.country || `#${idx + 1}`}: {sa.status} ({sa.writerName})
                                      </span>
                                    ))}
                                  </span>
                                );
                              })()}
                              {site.product?.addedAt && (
                                <span className="text-slate-500 dark:text-slate-400" title="Product Added Date">
                                  • Add:{" "}
                                  <strong className="text-slate-700 dark:text-slate-200">
                                    {new Date(site.product.addedAt).toLocaleDateString("en-US", {
                                      month: "short",
                                      day: "numeric",
                                      year: "numeric",
                                    })}
                                  </strong>
                                </span>
                              )}
                              {site.product?.article?.startedAt && (
                                <span className="text-indigo-600 dark:text-indigo-400" title="Article Write Date">
                                  • Write:{" "}
                                  <strong>
                                    {new Date(site.product.article.startedAt).toLocaleDateString("en-US", {
                                      month: "short",
                                      day: "numeric",
                                      year: "numeric",
                                    })}
                                  </strong>
                                </span>
                              )}
                              {(site.product?.article?.completedAt || site.product?.article?.productCreatedAt) && (
                                <span className="text-emerald-600 dark:text-emerald-400" title="Publish Date">
                                  • Pub:{" "}
                                  <strong>
                                    {new Date(
                                      site.product.article.completedAt || site.product.article.productCreatedAt!
                                    ).toLocaleDateString("en-US", {
                                      month: "short",
                                      day: "numeric",
                                      year: "numeric",
                                    })}
                                  </strong>
                                </span>
                              )}
                              {site.product?.linkCount !== undefined && site.product.linkCount > 0 && (() => {
                                const siteGeos = Array.from(
                                  new Set(
                                    (site.product?.linkLogs || []).flatMap((l) =>
                                      getValidLogGeos(l).map((g) => g.geo.toUpperCase())
                                    )
                                  )
                                );
                                const targetIdx = linkLogs.findIndex(
                                  (l) => l.productId === site.product?.id || l.siteName === site.siteName
                                );
                                return (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (targetIdx >= 0) setActiveLogIndex(targetIdx);
                                    }}
                                    className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-bold bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/60 px-1.5 py-0.2 rounded hover:bg-emerald-100 transition cursor-pointer"
                                    title="Click to inspect links for this site"
                                  >
                                    <span>• {site.product.linkCount} Link{site.product.linkCount !== 1 ? "s" : ""}</span>
                                    {siteGeos.length > 0 && (
                                      <span className="text-[9px] text-indigo-700 dark:text-indigo-300">
                                        ({siteGeos.join(", ")})
                                      </span>
                                    )}
                                  </button>
                                );
                              })()}
                              {site.product?.researchedBy && (
                                <span className="text-blue-600 dark:text-blue-400">
                                  • Researched by: <strong className="text-blue-700 dark:text-blue-300">{site.product.researchedBy}</strong>
                                </span>
                              )}
                              {site.product?.addedBy && (
                                <span className="text-slate-500 dark:text-slate-400">
                                  • Added by: <strong className="text-slate-700 dark:text-slate-200">{site.product.addedBy}</strong>
                                </span>
                              )}
                              {site.product?.addedToSiteBy && site.product.addedToSiteBy !== site.product.addedBy && (
                                <span className="text-indigo-600 dark:text-indigo-400">
                                  • Added to site by: <strong className="text-indigo-700 dark:text-indigo-300">{site.product.addedToSiteBy}</strong>
                                </span>
                              )}
                            </>
                          ) : (
                            <div className="flex items-center gap-1 flex-wrap">
                              {site.isResearchedTarget && (
                                <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                                  ★ Researched Target
                                </span>
                              )}
                              <span className="text-slate-400 italic">
                                Not published on this site yet
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Bottom Actions Row */}
                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-end gap-1.5 flex-wrap">
                        {site.isAvailable ? (
                          <>
                            {/* Toggle / Unselect button */}
                            {canManageSites ? (
                              <button
                                type="button"
                                disabled={removingSiteId === site.siteId}
                                onClick={() => setSiteToRemove(site)}
                                className="w-6 h-6 rounded-lg bg-emerald-50 hover:bg-rose-50 dark:bg-emerald-950/80 dark:hover:bg-rose-950/80 text-emerald-600 hover:text-rose-600 dark:text-emerald-400 dark:hover:text-rose-400 flex items-center justify-center border border-emerald-200/60 hover:border-rose-300 dark:border-emerald-800/60 dark:hover:border-rose-800 transition cursor-pointer group shrink-0"
                                title={`Published on ${site.siteName}. Click to unselect / remove`}
                              >
                                <Check className="w-3.5 h-3.5 group-hover:hidden" />
                                <X className="w-3.5 h-3.5 hidden group-hover:block" />
                              </button>
                            ) : (
                              <span className="w-6 h-6 rounded-lg bg-emerald-50 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400 flex items-center justify-center border border-emerald-200/60 dark:border-emerald-800/60 shrink-0" title={`Published on ${site.siteName}`}>
                                <Check className="w-3.5 h-3.5" />
                              </span>
                            )}

                            {/* Explicit Remove / Unselect button */}
                            {canManageSites && (
                              <button
                                type="button"
                                disabled={removingSiteId === site.siteId}
                                onClick={() => setSiteToRemove(site)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-700 dark:bg-slate-800 dark:hover:bg-rose-950/60 dark:text-slate-300 dark:hover:text-rose-300 border border-slate-200 hover:border-rose-300 dark:border-slate-750 dark:hover:border-rose-800 text-[11px] font-bold transition shadow-2xs cursor-pointer disabled:opacity-50"
                                title={`Unselect / Remove ${product.name} from ${site.siteName}`}
                              >
                                {removingSiteId === site.siteId ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Trash2 className="w-3 h-3 text-slate-400 hover:text-rose-600" />
                                )}
                                <span>Remove</span>
                              </button>
                            )}

                            {/* Add / Edit Link */}
                            {canManageSites && site.product && (
                              <Link
                                href={`/links?productId=${site.product.id}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white dark:bg-emerald-950/60 dark:hover:bg-emerald-600 dark:text-emerald-300 dark:hover:text-white border border-emerald-200 dark:border-emerald-800/60 text-[11px] font-bold transition shadow-2xs cursor-pointer"
                                title={`Add or configure links for ${site.siteName}`}
                              >
                                <Plus className="w-3 h-3" />
                                <span>{site.product.linkCount && site.product.linkCount > 0 ? "Edit Link" : "Add Link"}</span>
                              </Link>
                            )}

                            {/* Site-Specific Start Writing / Taken badges for Writer / Team Lead (per article slot, e.g. EN & DE) */}
                            {canWriteArticle &&
                              (() => {
                                const siteArts =
                                  site.product?.articles && site.product.articles.length > 0
                                    ? site.product.articles
                                    : site.product?.article
                                    ? [site.product.article]
                                    : [];
                                const pendingSlots = siteArts.filter((a) =>
                                  isSlotStartableForUser(a, siteArts)
                                );
                                const blockedOrTakenSlots = siteArts.filter(
                                  (a) => !isSlotStartableForUser(a, siteArts)
                                );
                                const isActiveByYou = blockedOrTakenSlots.some(
                                  (a) =>
                                    activeUserId &&
                                    String(a.writerId || "") === activeUserId &&
                                    normalizeArticleStatus(a.status, a.articleLink) === "IN_PROGRESS"
                                );

                                return (
                                  <>
                                    {pendingSlots.map((slot, sIdx) => (
                                      <button
                                        key={slot.id}
                                        type="button"
                                        disabled={startingWritingArticleId === slot.id}
                                        onClick={() =>
                                          handleStartWritingForArticle(
                                            slot.id,
                                            `${site.siteName}${slot.country ? ` (${slot.country})` : ""}`
                                          )
                                        }
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold transition shadow-2xs cursor-pointer disabled:opacity-50"
                                        title={`Start writing${slot.country ? ` ${slot.country}` : ""} article for ${site.siteName}`}
                                      >
                                        {startingWritingArticleId === slot.id ? (
                                          <Loader2 className="w-3 h-3 animate-spin" />
                                        ) : (
                                          <PlayCircle className="w-3 h-3" />
                                        )}
                                        <span>
                                          {slot.writerId && activeUserId && String(slot.writerId) === activeUserId
                                            ? slot.country
                                              ? `Continue ${slot.country}`
                                              : "Continue Writing"
                                            : siteArts.length > 1 || slot.country
                                            ? `Write ${slot.country || `#${sIdx + 1}`}`
                                            : "Start Writing"}
                                        </span>
                                      </button>
                                    ))}
                                    {pendingSlots.length === 0 && siteArts.length > 0 && (
                                      <span
                                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                                          isActiveByYou
                                            ? "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/60"
                                            : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                                        }`}
                                        title={
                                          isActiveByYou
                                            ? "You are currently writing this article"
                                            : "All article slots on this site are already taken or completed"
                                        }
                                      >
                                        <Lock className="w-3 h-3" />
                                        <span>{isActiveByYou ? "In Progress (You)" : "Taken"}</span>
                                      </span>
                                    )}
                                  </>
                                );
                              })()}

                            {/* Add remaining article slot when site.articlesPerProduct > existing slots */}
                            {site.product &&
                              (site.product.articles?.length ?? (site.product.article ? 1 : 0)) <
                                (site.articlesPerProduct ?? 1) && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      const existingCodes = new Set(
                                        (site.product?.articles || [])
                                          .map((a) => (a.country || "").trim().toUpperCase())
                                          .filter(Boolean)
                                      );
                                      const nextCountry = (site.countries || []).find(
                                        (c) => !existingCodes.has(c.toUpperCase())
                                      );
                                      const res = await fetch("/api/articles", {
                                        method: "POST",
                                        headers: { "Content-Type": "application/json" },
                                        body: JSON.stringify({
                                          productId: site.product!.id,
                                          country: nextCountry || undefined,
                                        }),
                                      });
                                      const d = await res.json().catch(() => ({}));
                                      if (!res.ok) throw new Error(d.error || "Failed to add article slot");
                                      toast.success(
                                        `Added ${d.country ? `${d.country} ` : ""}article slot on ${site.siteName}`
                                      );
                                      fetchSiteAvailability(true);
                                      onUpdate?.();
                                    } catch (e: any) {
                                      toast.error(e.message || "Failed to add article slot");
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60 text-[11px] font-bold transition shadow-2xs cursor-pointer"
                                  title={`Add another article slot (max ${site.articlesPerProduct}) on ${site.siteName}`}
                                >
                                  <Plus className="w-3 h-3" />
                                  <span>Add Slot</span>
                                </button>
                              )}
                          </>
                        ) : (
                          canManageSites && (
                            <button
                              type="button"
                              disabled={isAdding || batchAdding}
                              onClick={() => handleAddToSite(site.siteId, site.siteName)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-600 text-indigo-700 hover:text-white dark:bg-indigo-950/60 dark:hover:bg-indigo-600 dark:text-indigo-300 dark:hover:text-white border border-indigo-200 dark:border-indigo-800/60 text-xs font-bold transition shadow-2xs disabled:opacity-50 cursor-pointer"
                              title={`Add ${product.name} to ${site.siteName}`}
                            >
                              {isAdding ? (
                                <>
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                  <span>Adding...</span>
                                </>
                              ) : (
                                <>
                                  <Plus className="w-3 h-3" />
                                  <span>Add to Site</span>
                                </>
                              )}
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Links & Geos Section */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                  Links & Geos
                </h4>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#6D8196]/10 dark:bg-[#6D8196]/30 text-[#3D4F61] dark:text-sky-300 border border-[#6D8196]/20">
                  {linkLogs.length} {linkLogs.length === 1 ? "Link Configuration" : "Configurations"}
                </span>
              </div>

              {/* Quick Actions (Copy All Links, Report Issue) */}
              {hasLinkLogs && (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleCopyAllLinks(currentLog)}
                    className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-semibold transition cursor-pointer shadow-2xs"
                    title="Copy all links formatted for this network"
                  >
                    {copiedKey === "all-links" ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Copied All!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-slate-500" />
                        <span>Copy All Links</span>
                      </>
                    )}
                  </button>

                  {onReportIssue && (
                    <button
                      onClick={() => onReportIssue(product)}
                      className="flex items-center gap-1 px-2.5 py-1 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 rounded-lg text-xs font-semibold border border-rose-200/80 dark:border-rose-800/60 transition cursor-pointer shadow-2xs"
                      title="Report dead, broken, or misconfigured link"
                    >
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
                      <span>Report Issue</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Multiple Link Logs Tabs Selector */}
            {linkLogs.length > 1 && (
              <div className="flex items-center gap-1.5 pb-1">
                <button
                  type="button"
                  onClick={() => scrollLinkTabs("left")}
                  disabled={!canScrollLinksLeft}
                  aria-label="Scroll link configurations left"
                  title="Scroll left"
                  className="w-7 h-7 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 hover:border-[#6D8196] flex items-center justify-center shrink-0 transition cursor-pointer shadow-2xs disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-white disabled:dark:hover:bg-slate-800"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <div
                  ref={linkTabsScrollRef}
                  onScroll={checkLinkTabsScroll}
                  className="flex items-center gap-1.5 overflow-x-auto no-scrollbar scroll-smooth flex-1 min-w-0"
                >
                  {linkLogs.map((log, idx) => {
                    const statusStyle = LINK_STATUS_STYLES[log.status] || LINK_STATUS_STYLES.REQUESTED;
                    const isActive = activeLogIndex === idx;
                    const logGeos = getValidLogGeos(log);
                    return (
                      <button
                        key={`${log.id}-${idx}`}
                        type="button"
                        data-active={isActive ? "true" : "false"}
                        onClick={() => setActiveLogIndex(idx)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 border ${isActive
                            ? "bg-[#6D8196] text-white border-[#6D8196] shadow-xs"
                            : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50"
                          }`}
                      >
                        <span title={log.id}>{log.affiliateName || `Network ${formatShortId(log.id)}`}</span>
                        {log.siteName && (
                          <span
                            className={`text-[9px] px-1.5 py-0.2 rounded font-semibold ${isActive ? "bg-white/20 text-white" : "bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                              }`}
                          >
                            {log.siteName}
                          </span>
                        )}
                        {logGeos.length > 0 && (
                          <span
                            className={`text-[9px] px-1.5 py-0.2 rounded font-semibold ${isActive ? "bg-white/20 text-white" : "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300"
                              }`}
                          >
                            {logGeos.length} Geo{logGeos.length !== 1 ? "s" : ""}
                          </span>
                        )}
                        <span
                          className={`text-[9px] px-1.5 py-0.2 rounded-full font-extrabold ${isActive ? "bg-white/20 text-white" : `${statusStyle.bg} ${statusStyle.text}`
                            }`}
                        >
                          {log.status}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => scrollLinkTabs("right")}
                  disabled={!canScrollLinksRight}
                  aria-label="Scroll link configurations right"
                  title="Scroll right"
                  className="w-7 h-7 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 hover:border-[#6D8196] flex items-center justify-center shrink-0 transition cursor-pointer shadow-2xs disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-white disabled:dark:hover:bg-slate-800"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Main Link Log Display (Full-Width Adaptive Card) */}
            {!hasLinkLogs ? (
              <div className="space-y-3">
                {effectivePreviewLink && (
                  <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-700/80 shadow-2xs hover:border-[#6D8196]/60 transition-colors">
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <div className="flex items-center gap-1.5">
                        <Globe className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                          PREVIEW LINK
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={() =>
                            handleCopy(
                              effectivePreviewLink,
                              `preview-main`,
                              "Preview Link"
                            )
                          }
                          className="p-1 px-2 rounded-md bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer border border-slate-200 dark:border-slate-700"
                          title="Copy Preview Link"
                        >
                          {copiedKey === `preview-main` ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span className="text-emerald-600">Copied!</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3 text-slate-400" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>

                        <a
                          href={ensureExternalUrl(effectivePreviewLink)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1 px-1.5 rounded-md bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition border border-slate-200 dark:border-slate-700"
                          title="Open Preview Link in New Tab"
                        >
                          <ExternalLink className="w-3 h-3 text-slate-400" />
                        </a>
                      </div>
                    </div>

                    <a
                      href={ensureExternalUrl(effectivePreviewLink)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-mono font-medium text-slate-600 dark:text-slate-300 hover:underline break-all block"
                    >
                      {effectivePreviewLink}
                    </a>
                  </div>
                )}

                {effectiveArticleLink && (
                  <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-700/80 shadow-2xs hover:border-[#6D8196]/60 transition-colors">
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <div className="flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                          ARTICLE LINK
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleCopy(effectiveArticleLink, "article-main", "Article Link")}
                          className="p-1 px-2 rounded-md bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer border border-slate-200 dark:border-slate-700"
                        >
                          {copiedKey === "article-main" ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3 text-slate-400" />}
                          <span>{copiedKey === "article-main" ? "Copied!" : "Copy"}</span>
                        </button>
                        <a
                          href={ensureExternalUrl(effectiveArticleLink)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1 px-1.5 rounded-md bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition border border-slate-200 dark:border-slate-700"
                        >
                          <ExternalLink className="w-3 h-3 text-slate-400" />
                        </a>
                      </div>
                    </div>
                    <a
                      href={ensureExternalUrl(effectiveArticleLink)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-mono font-medium text-emerald-600 dark:text-emerald-400 hover:underline break-all block"
                    >
                      {effectiveArticleLink}
                    </a>
                  </div>
                )}

                {(!product.site?.name || isResearchSite(product.site.name)) ? (
                  <div className="p-8 text-center bg-amber-50/60 dark:bg-amber-950/30 rounded-2xl border border-dashed border-amber-300 dark:border-amber-800 space-y-1.5">
                    <Link2 className="w-8 h-8 text-amber-500/70 mx-auto mb-1" />
                    <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                      Cannot add links: This product has No Site assigned
                    </p>
                    <p className="text-[11px] text-amber-800 dark:text-amber-300 max-w-md mx-auto">
                      Links can only be configured once this product is added/published to a website. Use the <strong>&quot;Website Network Availability&quot;</strong> section above to add it to a website first.
                    </p>
                  </div>
                ) : (
                  <div className="p-8 text-center bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700">
                    <Link2 className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      No affiliate links or bridge pages configured for this product yet.
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Linkers will configure routing URLs and target country geos shortly.
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-5 bg-slate-50/70 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-4 shadow-2xs">
                {/* Network & Status Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-slate-700/80">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                      {activeAffiliateName}
                    </span>
                    {currentLog.siteName && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md bg-slate-200/70 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                        <Building2 className="w-3 h-3" />
                        <span>{currentLog.siteName}</span>
                      </span>
                    )}
                    {selectedGeo && (() => {
                      const geoFullName = COUNTRY_NAMES[selectedGeo.toUpperCase()];
                      return (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800/60 shadow-2xs">
                          <span>{getCountryFlag(selectedGeo)}</span>
                          <span className="uppercase">{selectedGeo}</span>
                          {geoFullName && geoFullName.toUpperCase() !== selectedGeo.toUpperCase() && (
                            <span className="text-[10px] font-normal text-indigo-500 dark:text-indigo-400">
                              ({geoFullName})
                            </span>
                          )}
                        </span>
                      );
                    })()}
                    <span
                      className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${LINK_STATUS_STYLES[currentLog.status]?.bg || "bg-blue-50"
                        } ${LINK_STATUS_STYLES[currentLog.status]?.text || "text-blue-700"} ${LINK_STATUS_STYLES[currentLog.status]?.border || "border-blue-200"
                        }`}
                    >
                      {currentLog.status}
                    </span>
                  </div>

                  <span title={currentLog.id} className="text-[11px] font-mono text-slate-400 dark:text-slate-500">
                    Log {formatShortId(currentLog.id)}
                  </span>
                </div>

                {/* Destination Routing Cards Grid */}
                <div className="grid grid-cols-1 gap-3">
                  {/* Bridge Page Link */}
                  {cleanUrl(currentLog.bridgePageLink) && (
                    <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-700/80 shadow-2xs hover:border-[#6D8196]/60 transition-colors">
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-1.5">
                          <Globe className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                            Bridge Page URL
                          </span>
                          <span className="text-[10px] text-slate-400 font-medium">
                            (Used in Article Buttons)
                          </span>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            onClick={() =>
                              handleCopy(
                                currentLog.bridgePageLink!,
                                `bridge-${currentLog.id}`,
                                "Bridge Page URL"
                              )
                            }
                            className="p-1 px-2 rounded-md bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer border border-slate-200 dark:border-slate-700"
                            title="Copy Bridge Page URL"
                          >
                            {copiedKey === `bridge-${currentLog.id}` ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600" />
                                <span className="text-emerald-600">Copied!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3 text-slate-400" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>

                          <a
                            href={ensureExternalUrl(currentLog.bridgePageLink)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1 px-1.5 rounded-md bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition border border-slate-200 dark:border-slate-700"
                            title="Open Bridge Page in New Tab"
                          >
                            <ExternalLink className="w-3 h-3 text-slate-400" />
                          </a>
                        </div>
                      </div>

                      <a
                        href={ensureExternalUrl(currentLog.bridgePageLink)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-mono font-semibold text-indigo-600 dark:text-indigo-400 hover:underline break-all block"
                      >
                        {currentLog.bridgePageLink}
                      </a>
                    </div>
                  )}

                  {/* Buy Now Link */}
                  {cleanUrl(currentLog.buyLink) && (
                    <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-700/80 shadow-2xs hover:border-[#6D8196]/60 transition-colors">
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-1.5">
                          <ShoppingCart className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                            Buy Now Link
                          </span>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            onClick={() =>
                              handleCopy(currentLog.buyLink!, `buy-${currentLog.id}`, "Buy Now Link")
                            }
                            className="p-1 px-2 rounded-md bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer border border-slate-200 dark:border-slate-700"
                            title="Copy Buy Now Link"
                          >
                            {copiedKey === `buy-${currentLog.id}` ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600" />
                                <span className="text-emerald-600">Copied!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3 text-slate-400" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>

                          <a
                            href={ensureExternalUrl(currentLog.buyLink)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1 px-1.5 rounded-md bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition border border-slate-200 dark:border-slate-700"
                            title="Open Buy Now Link in New Tab"
                          >
                            <ExternalLink className="w-3 h-3 text-slate-400" />
                          </a>
                        </div>
                      </div>

                      <a
                        href={ensureExternalUrl(currentLog.buyLink)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-mono font-semibold text-emerald-600 dark:text-emerald-400 hover:underline break-all block"
                      >
                        {currentLog.buyLink}
                      </a>
                    </div>
                  )}

                  {/* Dedicated Preview Link (displayed if present on product) */}
                  {effectivePreviewLink && (
                    <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-700/80 shadow-2xs hover:border-[#6D8196]/60 transition-colors">
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-1.5">
                          <Globe className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                            PREVIEW LINK
                          </span>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            onClick={() =>
                              handleCopy(
                                effectivePreviewLink,
                                `preview-${currentLog.id}`,
                                "Preview Link"
                              )
                            }
                            className="p-1 px-2 rounded-md bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer border border-slate-200 dark:border-slate-700"
                            title="Copy Preview Link"
                          >
                            {copiedKey === `preview-${currentLog.id}` ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600" />
                                <span className="text-emerald-600">Copied!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3 text-slate-400" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>

                          <a
                            href={ensureExternalUrl(effectivePreviewLink)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1 px-1.5 rounded-md bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition border border-slate-200 dark:border-slate-700"
                            title="Open Preview Link in New Tab"
                          >
                            <ExternalLink className="w-3 h-3 text-slate-400" />
                          </a>
                        </div>
                      </div>

                      <a
                        href={ensureExternalUrl(effectivePreviewLink)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-mono font-medium text-slate-600 dark:text-slate-300 hover:underline break-all block"
                      >
                        {effectivePreviewLink}
                      </a>
                    </div>
                  )}

                  {/* Affiliate Destination Link (displayed whenever available) */}
                  {activeAffiliateLink && (
                    <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-700/80 shadow-2xs hover:border-[#6D8196]/60 transition-colors">
                      <div className="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Link2 className="w-3.5 h-3.5 text-[#6D8196] shrink-0" />
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                            Affiliate Destination Link
                          </span>
                          {selectedGeo && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800/60 shadow-2xs">
                              <span>{getCountryFlag(selectedGeo)}</span>
                              <span className="uppercase">{selectedGeo}</span>
                            </span>
                          )}
                          {activeGeoEntry?.affiliateName && (
                            <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                              • {activeGeoEntry.affiliateName}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            onClick={() =>
                              handleCopy(
                                activeAffiliateLink,
                                `aff-${currentLog.id}-${selectedGeo || "default"}`,
                                selectedGeo ? `${selectedGeo} Affiliate Link` : "Affiliate Link"
                              )
                            }
                            className="p-1 px-2 rounded-md bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer border border-slate-200 dark:border-slate-700"
                            title={`Copy ${selectedGeo ? `${selectedGeo} ` : ""}Affiliate Link`}
                          >
                            {copiedKey === `aff-${currentLog.id}-${selectedGeo || "default"}` ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600" />
                                <span className="text-emerald-600">Copied!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3 text-slate-400" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>

                          <a
                            href={ensureExternalUrl(activeAffiliateLink)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1 px-1.5 rounded-md bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition border border-slate-200 dark:border-slate-700"
                            title="Open Destination Link in New Tab"
                          >
                            <ExternalLink className="w-3 h-3 text-slate-400" />
                          </a>
                        </div>
                      </div>

                      <a
                        href={ensureExternalUrl(activeAffiliateLink)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-mono font-medium text-slate-600 dark:text-slate-300 hover:underline break-all block"
                      >
                        {activeAffiliateLink}
                      </a>
                    </div>
                  )}

                  {/* Fallback if no routing URLs exist */}
                  {!cleanUrl(currentLog.bridgePageLink) && !cleanUrl(currentLog.buyLink) && !effectivePreviewLink && !activeAffiliateLink && validCurrentGeos.length === 0 && (
                    <div className="p-4 text-center text-xs text-slate-400 italic bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700">
                      No routing URLs, buy now links, or preview links configured for this network yet.
                    </div>
                  )}
                </div>

                {/* Remarks */}
                {currentLog.linkerRemarks && (
                  <div className="pt-1">
                    <FormattedRemarks remarks={currentLog.linkerRemarks} date={currentLog.addedAt} textClass="text-xs" />
                  </div>
                )}

                {/* Target Geos & All Country Links Section */}
                <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700/80 space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                        Target Geos &amp; Country Links ({validCurrentGeos.length})
                      </span>
                      {selectedGeo && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 rounded-md border border-indigo-200/60 dark:border-indigo-800/60">
                          <span>{getCountryFlag(selectedGeo)}</span>
                          <span>Active: {selectedGeo}</span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {selectedGeo && (
                        <button
                          type="button"
                          onClick={() => setSelectedGeo(null)}
                          className="text-[11px] text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300 font-semibold cursor-pointer underline flex items-center gap-1 transition"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Show All / Default</span>
                        </button>
                      )}
                      <span className="text-[10px] text-slate-400">
                        Click country pill or copy country link directly
                      </span>
                    </div>
                  </div>

                  {validCurrentGeos.length > 0 ? (
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {validCurrentGeos.map((g) => {
                          const flag = getCountryFlag(g.geo);
                          const countryName =
                            COUNTRY_NAMES[g.geo.toUpperCase()] ||
                            COUNTRY_NAMES[g.geo] ||
                            g.geo;
                          const isSelected = selectedGeo?.toUpperCase() === g.geo.toUpperCase();

                          return (
                            <button
                              key={g.geo}
                              type="button"
                              onClick={() => setSelectedGeo(isSelected ? null : g.geo)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border shadow-2xs ${
                                isSelected
                                  ? "bg-[#6D8196] text-white border-[#6D8196] ring-2 ring-[#6D8196]/30 shadow-xs dark:bg-indigo-600 dark:border-indigo-500"
                                  : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#6D8196]/80 hover:bg-slate-50 dark:hover:bg-slate-800/80"
                              }`}
                              title={`Click to focus ${g.geo}${countryName.toUpperCase() !== g.geo.toUpperCase() ? ` (${countryName})` : ""} link${
                                g.affiliateName ? ` • ${g.affiliateName}` : ""
                              }`}
                            >
                              <span className="text-sm leading-none">{flag}</span>
                              <span className="uppercase tracking-wide">{g.geo}</span>
                              {countryName.toUpperCase() !== g.geo.toUpperCase() && (
                                <span
                                  className={`text-[10px] font-normal hidden sm:inline ${
                                    isSelected ? "text-white/80" : "text-slate-400"
                                  }`}
                                >
                                  ({countryName})
                                </span>
                              )}
                              {g.affiliateName && (
                                <span
                                  className={`text-[9px] px-1.5 py-0.2 rounded font-semibold ${
                                    isSelected
                                      ? "bg-white/20 text-white"
                                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                                  }`}
                                >
                                  {g.affiliateName}
                                </span>
                              )}
                              {isSelected && (
                                <Check className="w-3.5 h-3.5 text-white shrink-0 ml-0.5" />
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {/* Visible Country Links Cards (shows every non-null country link directly in preview) */}
                      <div className="grid grid-cols-1 gap-2">
                        {validCurrentGeos.map((g) => {
                          const geoUrl = cleanUrl(g.affiliateLink) || cleanUrl(currentLog.affiliateLink) || "";
                          if (!geoUrl) return null;
                          const countryName =
                            COUNTRY_NAMES[g.geo.toUpperCase()] ||
                            COUNTRY_NAMES[g.geo] ||
                            g.geo;
                          const isSelected = selectedGeo?.toUpperCase() === g.geo.toUpperCase();
                          const copyId = `geo-link-${currentLog.id}-${g.geo}`;

                          return (
                            <div
                              key={g.geo}
                              className={`p-2.5 rounded-xl border transition flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                                isSelected
                                  ? "bg-indigo-50/70 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700"
                                  : "bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-700/80"
                              }`}
                            >
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-[10px] font-extrabold uppercase">
                                    {g.geo}
                                  </span>
                                  <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                                    {countryName}
                                  </span>
                                  {g.affiliateName && (
                                    <span className="text-[10px] text-slate-400">• {g.affiliateName}</span>
                                  )}
                                </div>
                                <a
                                  href={ensureExternalUrl(geoUrl)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-xs font-mono text-indigo-600 dark:text-indigo-400 hover:underline break-all block"
                                >
                                  {geoUrl}
                                </a>
                              </div>

                              <div className="flex items-center gap-1 shrink-0 self-end sm:self-center">
                                <button
                                  type="button"
                                  onClick={() => handleCopy(geoUrl, copyId, `${g.geo} Link`)}
                                  className="p-1 px-2 rounded-md bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer border border-slate-200 dark:border-slate-700"
                                  title={`Copy ${g.geo} Link`}
                                >
                                  {copiedKey === copyId ? (
                                    <>
                                      <Check className="w-3 h-3 text-emerald-600" />
                                      <span className="text-emerald-600">Copied!</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3 h-3 text-slate-400" />
                                      <span>Copy</span>
                                    </>
                                  )}
                                </button>
                                <a
                                  href={ensureExternalUrl(geoUrl)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="p-1 px-1.5 rounded-md bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition border border-slate-200 dark:border-slate-700"
                                  title={`Open ${g.geo} Link`}
                                >
                                  <ExternalLink className="w-3 h-3 text-slate-400" />
                                </a>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400 italic">
                      No specific countries assigned (Global / Default)
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer Controls */}
        <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3 shrink-0 rounded-b-3xl">
          <div className="flex items-center gap-2">
            {onReportIssue && hasLinkLogs && (
              <button
                onClick={() => onReportIssue(product)}
                className="px-3.5 py-2 rounded-xl text-xs font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-transparent hover:border-rose-200 transition flex items-center gap-1.5 cursor-pointer"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
                <span>Report Issue</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-white font-bold text-xs transition cursor-pointer shadow-2xs"
            >
              Close
            </button>

            {/* Writer Action: Start Writing / Taken */}
            {canWriteArticle && (() => {
              if (!loadingSites) {
                if (startableSlotsFromSites.length === 1) {
                  const targetSlot = startableSlotsFromSites[0];
                  const isAssignedToYou = Boolean(
                    targetSlot.writerId && activeUserId && String(targetSlot.writerId) === activeUserId
                  );
                  return (
                    <button
                      onClick={() =>
                        handleStartWritingForArticle(
                          targetSlot.id,
                          `${targetSlot.siteName}${targetSlot.country ? ` (${targetSlot.country})` : ""}`
                        )
                      }
                      disabled={startingWritingArticleId === targetSlot.id}
                      className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs transition flex items-center gap-2 cursor-pointer shadow-xs disabled:opacity-50"
                    >
                      <PlayCircle className="w-4 h-4" />
                      <span>
                        {startingWritingArticleId === targetSlot.id
                          ? "Starting..."
                          : `${isAssignedToYou ? "Continue Writing" : "Start Writing"} on ${targetSlot.siteName}${
                              targetSlot.country ? ` (${targetSlot.country})` : ""
                            }`}
                      </span>
                    </button>
                  );
                }
                if (startableSlotsFromSites.length > 1) {
                  return (
                    <span className="px-4 py-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 font-bold text-xs flex items-center gap-2">
                      <Globe className="w-4 h-4" />
                      <span>Select a site card above to Start Writing ({startableSlotsFromSites.length} available)</span>
                    </span>
                  );
                }
                return (
                  <span className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 font-bold text-xs flex items-center gap-2">
                    <Lock className="w-3.5 h-3.5" />
                    <span>All Assigned Sites Taken</span>
                  </span>
                );
              }

              const fallbackStartable =
                product.article?.status === "PENDING" &&
                (!product.article?.writer?.id ||
                  (activeUserId && String(product.article.writer.id) === activeUserId));
              if (!fallbackStartable) return null;
              return (
                <button
                  onClick={handleStartWriting}
                  disabled={startingWriting}
                  className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs transition flex items-center gap-2 cursor-pointer shadow-xs disabled:opacity-50"
                >
                  <PlayCircle className="w-4 h-4" />
                  <span>{startingWriting ? "Starting..." : `Start Writing on ${product.site?.name || "Site"}`}</span>
                </button>
              );
            })()}

            {/* Non-Writer Action: View Article */}
            {currentUserRole !== "WRITER" && currentUserRole !== "LINKER" && product.article && (
              <Link
                href={`/articles/${product.article.id}`}
                className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs transition flex items-center gap-2 cursor-pointer shadow-xs"
              >
                <ExternalLink className="w-4 h-4" />
                <span>View Article Tracking</span>
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* ─── REMOVE FROM SITE CONFIRMATION / WARNING MODAL ─── */}
      {siteToRemove && (() => {
        const art = siteToRemove.product?.article;
        const isArticleWritten = Boolean(
          art && (
            art.isWritten ||
            art.status === "COMPLETED" ||
            art.status === "APPROVED" ||
            art.status === "IN_PROGRESS" ||
            art.status === "REDO" ||
            art.articleLink ||
            (art.writerName && art.writerName !== "Unassigned")
          )
        );

        return (
          <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
            <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 max-w-md w-full overflow-hidden animate-scaleIn">
              {/* Header */}
              <div
                className={`px-5 py-4 border-b flex items-center justify-between ${
                  isArticleWritten
                    ? "bg-rose-50/80 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900"
                    : "bg-amber-50/80 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      isArticleWritten
                        ? "bg-rose-100 text-rose-600 dark:bg-rose-900/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800"
                        : "bg-amber-100 text-amber-700 dark:bg-amber-900/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800"
                    }`}
                  >
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {isArticleWritten ? "Warning: Article Already Written" : "Remove Product from Site"}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {siteToRemove.siteName}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSiteToRemove(null)}
                  disabled={Boolean(removingSiteId)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Body */}
              <div className="p-5 space-y-3.5 text-xs text-slate-700 dark:text-slate-300">
                <p className="leading-relaxed">
                  Are you sure you want to remove <strong className="text-slate-900 dark:text-white">"{product.name}"</strong> from <strong className="text-slate-900 dark:text-white">{siteToRemove.siteName}</strong>?
                </p>

                {isArticleWritten ? (
                  <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 space-y-2 text-rose-900 dark:text-rose-200">
                    <div className="flex items-center gap-1.5 font-bold text-xs text-rose-700 dark:text-rose-300">
                      <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                      <span>Article Status: {art?.status}</span>
                    </div>
                    <div className="text-[11px] space-y-1 text-rose-800 dark:text-rose-300/90">
                      {art?.writerName && (
                        <div>• Assigned Writer: <strong>{art.writerName}</strong></div>
                      )}
                      {art?.articleLink && (
                        <div className="truncate">• Link: <span className="font-mono text-[10px]">{art.articleLink}</span></div>
                      )}
                      <p className="font-semibold text-rose-600 dark:text-rose-400 pt-1 leading-normal">
                        ⚠️ An article has already been written or is in progress on this site. Removing this product will permanently delete this article assignment and any links on this website.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-400">
                    This will unpublish the product entry from <strong>{siteToRemove.siteName}</strong>.
                  </div>
                )}

                {siteToRemove.siteId === product.siteId && (
                  <p className="text-[11px] text-amber-700 dark:text-amber-300 font-semibold bg-amber-50 dark:bg-amber-950/40 p-2.5 rounded-lg border border-amber-200 dark:border-amber-800">
                    ℹ️ Note: This is the current product entry you are viewing. Removing it will close this details modal.
                  </p>
                )}
              </div>

              {/* Actions: Cancel and Remove on Own Risk */}
              <div className="p-4 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-end gap-2.5 bg-slate-50/50 dark:bg-slate-900/50">
                <button
                  type="button"
                  onClick={() => setSiteToRemove(null)}
                  disabled={Boolean(removingSiteId)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={Boolean(removingSiteId)}
                  onClick={() => handleRemoveFromSite(siteToRemove, true)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-xs transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {removingSiteId === siteToRemove.siteId ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Removing...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{isArticleWritten ? "Remove on Own Risk" : "Remove from Site"}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>,
    document.body
  );
}
