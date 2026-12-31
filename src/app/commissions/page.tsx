"use client";

import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { formatShortId } from "@/lib/utils";
import { formatDualDateShort } from "@/lib/bs-date";
import {
  ReceiptText,
  Search,
  CheckCircle2,
  Clock,
  Coins,
  Globe,
  PenTool,
  Link2,
  Pill,
  ShoppingBag,
  Plus,
  Calculator,
  RefreshCw,
  X,
  Calendar,
  AlertCircle,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  ShieldAlert,
  Check,
  Layers,
  ArrowRight,
  SlidersHorizontal,
  Users,
  Award,
  TrendingUp,
  Gift,
  PartyPopper,
  Info,
  Eye,
  ArrowUpDown,
  Filter,
  Package,
  Wallet,
  Share2,
  Pencil,
  Trash2,
  Minus,
} from "lucide-react";
import { toast } from "react-hot-toast";
import LoadingScreen from "@/components/LoadingScreen";
import CustomSelect from "@/components/CustomSelect";
import DateRangePicker from "@/components/DateRangePicker";
import SearchInput from "@/components/SearchInput";
import SearchFilterBar, { FilterResetButton, FilterSegmentedTabs } from "@/components/SearchFilterBar";
import CommissionTestModal from "@/components/CommissionTestModal";
import ConfirmDialog from "@/components/ConfirmDialog";
import { fuzzyMatchAny } from "@/lib/fuzzy";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import {
  type CommissionSaleTypeValue,
  isRedirectSaleType,
  isFirstSaleType,
  formatSaleTypeLabel,
} from "@/lib/commission-sale-type";

function renderSaleTypeBadge(saleType: string, size: "sm" | "md" = "md") {
  const label = formatSaleTypeLabel(saleType);
  const padClass = size === "sm" ? "px-2 py-0.5" : "px-2.5 py-0.5";
  if (isRedirectSaleType(saleType)) {
    return (
      <span className={`inline-flex items-center gap-1 ${padClass} rounded-full text-[10px] font-black bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/40 shadow-2xs`}>
        <Share2 className="w-3 h-3 text-amber-600 dark:text-amber-400" />
        <span>{label}</span>
      </span>
    );
  }
  if (saleType === "FIRST_SALE") {
    return (
      <span className={`inline-flex items-center gap-1 ${padClass} rounded-full text-[10px] font-black bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/40 shadow-2xs`}>
        <Award className="w-3 h-3 text-blue-600 dark:text-blue-400" />
        <span>{label}</span>
      </span>
    );
  }
  return (
    <span className={`inline-flex items-center gap-1 ${padClass} rounded-full text-[10px] font-black bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800/40 shadow-2xs`}>
      <RefreshCw className="w-3 h-3 text-purple-600 dark:text-purple-400" />
      <span>{label}</span>
    </span>
  );
}

// Flat Commission Sale for the Commission List view
export interface CommissionSaleItem {
  id: string;
  productId: string;
  productName: string;
  siteId: string;
  siteName: string;
  siteUrl: string | null;
  categoryName: string;
  categoryKey: "NUTRA" | "ECOM";
  enforcedBySite?: boolean;
  articleLink: string | null;
  articleStatus: string;
  saleType: CommissionSaleTypeValue;
  saleDate: string;
  writerId: string | null;
  writerName: string;
  writerAmount: number;
  linkerId: string | null;
  linkerName: string;
  linkerAmount: number;
  teamLeadId: string | null;
  teamLeadName: string | null;
  tlAmount: number;
  seoAmount: number;
  bonusAmount: number;
  partyAmount: number;
  writerLeftCompany?: boolean;
  writerTransferredToParty?: number;
  writerPaid?: boolean;
  linkerPaid?: boolean;
  tlPaid?: boolean;
  amount: number;
  paymentStatus: "PENDING" | "PAID";
  paidAt: string | null;
  notes: string | null;
  createdAt: string;
}

// Grouped Product Row for "By Products" view
export interface ProductCommissionRow {
  id: string;
  slug?: string;
  name: string;
  siteId: string;
  siteName: string;
  siteUrl: string | null;
  categoryName: string;
  categoryKey: "NUTRA" | "ECOM";
  enforcedBySite?: boolean;
  linkerId: string | null;
  linkerName: string;
  affiliateName?: string | null;
  affiliateOwner?: string | null;
  writerId: string | null;
  writerName: string;
  isUnassigned?: boolean;
  writerHasLeft?: boolean;
  articleStatus: string;
  articleLink: string | null;
  firstSalesCount: number;
  resalesCount: number;
  redirectSalesCount?: number;
  totalSalesCount: number;
  totalCommissionAmount: number;
  paidCommissionAmount: number;
  pendingCommissionAmount: number;
  pendingWriterAmount?: number;
  pendingLinkerAmount?: number;
  pendingTlAmount?: number;
  overallPaymentStatus: "PAID" | "PENDING" | "PARTIAL" | "NO_SALES";
  latestDate: string;
  sales: any[];
  rates: {
    firstSaleTotal: number;
    resaleTotal: number;
    firstSaleBreakdown: any;
    resaleBreakdown: any;
  };
}

export interface SiteTab {
  id: string;
  name: string;
  url: string | null;
  _count: {
    products: number;
    commissionSales: number;
  };
}

export default function CommissionsPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [hasLoadedInitial, setHasLoadedInitial] = useState(false);

  // View Mode: "LIST" (Commission List) or "PRODUCTS" (Grouped by Products)
  const initialTab = searchParams.get("tab") === "products" ? "PRODUCTS" : "LIST";
  const [activeViewTab, setActiveViewTab] = useState<"LIST" | "PRODUCTS">(initialTab);

  const [sites, setSites] = useState<SiteTab[]>([]);
  const [products, setProducts] = useState<ProductCommissionRow[]>([]);
  const [sales, setSales] = useState<CommissionSaleItem[]>([]);
  const [productPage, setProductPage] = useState(1);
  const productLimit = 25;
  const [productTotalCount, setProductTotalCount] = useState(0);
  const [productScopeCount, setProductScopeCount] = useState(0);
  const [productTotalPages, setProductTotalPages] = useState(1);
  const [serverProductSummary, setServerProductSummary] = useState<{
    totalCommission: number;
    totalPaid: number;
    totalPending: number;
    totalFirstSales: number;
    totalResales: number;
    totalSales: number;
  } | null>(null);
  const [recordSaleOptions, setRecordSaleOptions] = useState<ProductCommissionRow[]>([]);
  const [recordSaleSearchResults, setRecordSaleSearchResults] = useState<ProductCommissionRow[] | null>(null);
  const [recordSaleSearchQuery, setRecordSaleSearchQuery] = useState("");
  const [loadingRecordSaleOptions, setLoadingRecordSaleOptions] = useState(false);
  const recordSaleSearchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recordSaleSearchAbortRef = useRef<AbortController | null>(null);
  const [debouncedSearch, setDebouncedSearch] = useState("");

  // 5 Core Metric Pools + Turnover Stats
  const [metrics, setMetrics] = useState({
    totalProducts: 0,
    totalSales: 0,
    totalCommissions: 0,
    totalPaid: 0,
    totalPending: 0,
    totalFirstSales: 0,
    totalFirstSalesAmount: 0,
    totalResales: 0,
    totalResalesAmount: 0,
    totalBonusPool: 0,
    totalSeoPool: 0,
    totalPartyFunds: 0,
    totalTransferredToParty: 0,
    totalLinkerAmount: 0,
    totalWriterAmount: 0,
    totalTlAmount: 0,
  });

  // Active Site Tab: "ALL" or siteId string
  const [activeSiteTab, setActiveSiteTab] = useState<string>("ALL");

  // Filters
  const [search, setSearch] = useState("");
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [dateCalendarMode, setDateCalendarMode] = useState<"BOTH" | "ENG" | "NP">("BOTH");
  const [saleTypeFilter, setSaleTypeFilter] = useState<string>("ALL"); // "ALL" | "FIRST_SALE" | "RESALE"
  const [statusFilter, setStatusFilter] = useState<string>("ALL");     // "ALL" | "PAID" | "PENDING"
  const assignmentParam = searchParams.get("assignment")?.toUpperCase();
  const initialAssignment =
    assignmentParam && ["ALL", "ASSIGNED", "UNASSIGNED"].includes(assignmentParam)
      ? assignmentParam
      : initialTab === "PRODUCTS"
        ? "ASSIGNED"
        : "ALL";
  const [assignmentFilter, setAssignmentFilter] = useState<string>(initialAssignment); // "ALL" | "ASSIGNED" | "UNASSIGNED"
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL"); // "ALL" | "NUTRA" | "ECOM"
  const [sortBy, setSortBy] = useState<string>("dateDesc");
  const [productSortBy, setProductSortBy] = useState<string>("salesDesc");
  const [showPoolDetails, setShowPoolDetails] = useState<boolean>(false);

  // Modal: Record Sale (Works for both specific product or any product selector)
  const [isRecordSaleModalOpen, setIsRecordSaleModalOpen] = useState(false);
  const [isTestCalcOpen, setIsTestCalcOpen] = useState(false);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    variant: "danger" | "warning";
    onConfirm: () => void;
  } | null>(null);
  const [selectedProductForSale, setSelectedProductForSale] = useState<ProductCommissionRow | null>(null);
  const [modalProductId, setModalProductId] = useState<string>("");
  const [modalSaleType, setModalSaleType] = useState<"FIRST_SALE" | "RESALE" | "REDIRECT">("FIRST_SALE");
  const [modalRedirectBaseType, setModalRedirectBaseType] = useState<"FIRST_SALE" | "RESALE">("FIRST_SALE");
  const [modalSaleDate, setModalSaleDate] = useState<string>(
    new Date().toISOString().split("T")[0]
  );
  const [modalPaymentStatus, setModalPaymentStatus] = useState<"PENDING" | "PAID">("PENDING");
  const [modalNotes, setModalNotes] = useState<string>("");
  const [modalWriterLeftCompany, setModalWriterLeftCompany] = useState<boolean>(false);
  const [submittingSale, setSubmittingSale] = useState(false);

  // Modal: Single Sale Details Breakdown
  const [detailsSale, setDetailsSale] = useState<CommissionSaleItem | null>(null);

  // Modal: Product History Modal (for "By Products" view)
  const [historyProduct, setHistoryProduct] = useState<ProductCommissionRow | null>(null);
  const [updatingSaleId, setUpdatingSaleId] = useState<string | null>(null);
  const [adjustingProductId, setAdjustingProductId] = useState<string | null>(null);

  // Modal: Edit Commission Sale (Paid, Status, Role Payouts, Sale Type & Amounts)
  const [editingSale, setEditingSale] = useState<CommissionSaleItem | null>(null);
  const [editSaleType, setEditSaleType] = useState<CommissionSaleTypeValue>("FIRST_SALE");
  const [editPaymentStatus, setEditPaymentStatus] = useState<"PENDING" | "PAID">("PENDING");
  const [editWriterPaid, setEditWriterPaid] = useState<boolean>(false);
  const [editLinkerPaid, setEditLinkerPaid] = useState<boolean>(false);
  const [editTlPaid, setEditTlPaid] = useState<boolean>(false);
  const [editWriterAmount, setEditWriterAmount] = useState<string>("0");
  const [editLinkerAmount, setEditLinkerAmount] = useState<string>("0");
  const [editTlAmount, setEditTlAmount] = useState<string>("0");
  const [editSeoAmount, setEditSeoAmount] = useState<string>("0");
  const [editBonusAmount, setEditBonusAmount] = useState<string>("0");
  const [editPartyAmount, setEditPartyAmount] = useState<string>("0");
  const [editSaleDate, setEditSaleDate] = useState<string>("");
  const [editWriterLeftCompany, setEditWriterLeftCompany] = useState<boolean>(false);
  const [editNotes, setEditNotes] = useState<string>("");
  const [savingEditedSale, setSavingEditedSale] = useState<boolean>(false);
  const [deletingSaleId, setDeletingSaleId] = useState<string | null>(null);

  // Product-Based Payout Modal
  const [payoutProduct, setPayoutProduct] = useState<ProductCommissionRow | null>(null);
  const [payoutRoles, setPayoutRoles] = useState<string[]>(["WRITER", "LINKER", "TEAM_LEAD"]);
  const [submittingPayout, setSubmittingPayout] = useState<boolean>(false);

  // Bulk Payout Modal (By Time Period)
  const [isBulkPayoutModalOpen, setIsBulkPayoutModalOpen] = useState<boolean>(false);
  const [bulkTimePeriod, setBulkTimePeriod] = useState<"daily" | "weekly" | "monthly" | "custom">("monthly");
  const [bulkCustomStart, setBulkCustomStart] = useState<string>("");
  const [bulkCustomEnd, setBulkCustomEnd] = useState<string>("");
  const [bulkRoles, setBulkRoles] = useState<string[]>(["WRITER", "LINKER", "TEAM_LEAD"]);
  const [submittingBulkPayout, setSubmittingBulkPayout] = useState<boolean>(false);

  // Handle Tab Change with URL sync (pure client-side toggle without triggering App Router loading transitions)
  const handleTabChange = (tab: "LIST" | "PRODUCTS") => {
    setActiveViewTab(tab);
    if (tab === "PRODUCTS") {
      setAssignmentFilter("ASSIGNED");
    }
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (tab === "PRODUCTS") {
        url.searchParams.set("tab", "products");
      } else {
        url.searchParams.delete("tab");
      }
      window.history.replaceState(null, "", url.toString());
    }
  };

  const userRoles: string[] = (session?.user as any)?.roles || (session?.user?.role ? [session?.user?.role] : []);
  const isSuperAdmin = session?.user?.role === "SUPER_ADMIN" || userRoles.includes("SUPER_ADMIN");
  const isGuest = session?.user?.role === "GUEST" || userRoles.includes("GUEST");
  const canAccess = isSuperAdmin || isGuest;

  // Debounce search query before triggering server-side /api/commissions fetch
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  // Reset product page to 1 when server-side product filters or sort change
  useEffect(() => {
    setProductPage(1);
  }, [activeSiteTab, debouncedSearch, statusFilter, assignmentFilter, categoryFilter, productSortBy, startDate, endDate]);

  // Fetch Commission Data
  const fetchData = async (
    siteId = activeSiteTab,
    start = startDate,
    end = endDate,
    isBackground = false,
    targetPage = productPage
  ) => {
    if (!canAccess) {
      setLoading(false);
      return;
    }

    if (!hasLoadedInitial && !isBackground) setLoading(true);
    else setRefreshing(true);

    try {
      const params = new URLSearchParams();
      if (siteId && siteId !== "ALL") {
        params.append("siteId", siteId);
      }
      if (start) params.append("startDate", start);
      if (end) params.append("endDate", end);
      params.append("tab", activeViewTab.toLowerCase());

      if (activeViewTab === "PRODUCTS") {
        params.append("page", String(targetPage));
        params.append("limit", String(productLimit));
        if (debouncedSearch) params.append("search", debouncedSearch);
        if (statusFilter && statusFilter !== "ALL") params.append("paymentStatus", statusFilter);
        if (assignmentFilter && assignmentFilter !== "ALL") params.append("assignment", assignmentFilter);
        if (categoryFilter && categoryFilter !== "ALL") params.append("category", categoryFilter);
        if (productSortBy) params.append("sortBy", productSortBy);
      }

      const res = await fetch(`/api/commissions?${params.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || "Failed to load commissions data");
      }

      const data = await res.json();
      setSites(data.sites || []);
      if (activeViewTab === "PRODUCTS") {
        setProducts(Array.isArray(data.products) ? data.products : []);
        if (data.pagination) {
          setProductTotalCount(data.pagination.total ?? 0);
          setProductScopeCount(data.pagination.scopeTotal ?? data.pagination.total ?? 0);
          setProductTotalPages(Math.max(1, data.pagination.totalPages ?? 1));
        }
        if (data.productSummary) {
          setServerProductSummary(data.productSummary);
        }
      } else {
        if (Array.isArray(data.products) && data.products.length > 0) {
          setProducts(data.products);
        }
        setSales(data.sales || []);
      }
      if (data.metrics) setMetrics(data.metrics);
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Failed to load commissions");
    } finally {
      setLoading(false);
      setRefreshing(false);
      setHasLoadedInitial(true);
    }
  };

  useEffect(() => {
    if (status !== "loading") {
      if (canAccess) {
        fetchData(activeSiteTab, startDate, endDate, hasLoadedInitial, productPage);
      } else {
        setLoading(false);
      }
    }
  }, [
    activeSiteTab,
    activeViewTab,
    startDate,
    endDate,
    status,
    canAccess,
    ...(activeViewTab === "PRODUCTS"
      ? [productPage, debouncedSearch, statusFilter, assignmentFilter, categoryFilter, productSortBy]
      : [null, null, null, null, null, null]),
  ]);

  useRealtimeSync(
    () => {
      if (status !== "loading" && canAccess) {
        fetchData(activeSiteTab, startDate, endDate, true, productPage);
      }
    },
    {
      types: ["COMMISSION_UPDATED", "PRODUCT_UPDATED", "ARTICLE_STATUS_UPDATED", "LINK_STATUS_UPDATED"],
      debounceMs: 120,
    }
  );

  // Settle Product Payout
  const handleExecuteProductPayout = async () => {
    if (!payoutProduct) return;
    if (payoutRoles.length === 0) {
      toast.error("Please select at least one role to settle");
      return;
    }
    setSubmittingPayout(true);
    try {
      const res = await fetch("/api/commissions/users/payout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: payoutProduct.id,
          roles: payoutRoles,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to settle product commission");
      }
      toast.success(data.message || "Product payout settled successfully!");
      setPayoutProduct(null);
      fetchData(activeSiteTab, startDate, endDate, true);
    } catch (err: any) {
      toast.error(err.message || "Failed to settle product payout");
    } finally {
      setSubmittingPayout(false);
    }
  };

  // Settle Bulk Payout by Time Period
  const handleExecuteBulkPayout = async () => {
    if (bulkRoles.length === 0) {
      toast.error("Please select at least one role to settle");
      return;
    }
    if (bulkTimePeriod === "custom") {
      if (!bulkCustomStart?.trim() || !bulkCustomEnd?.trim()) {
        toast.error("Please select both start date and end date.");
        return;
      }
      if (new Date(bulkCustomStart) > new Date(bulkCustomEnd)) {
        toast.error("Start date cannot be after end date.");
        return;
      }
    }
    setSubmittingBulkPayout(true);
    try {
      const res = await fetch("/api/commissions/users/payout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          timePeriod: bulkTimePeriod,
          startDate: bulkCustomStart || undefined,
          endDate: bulkCustomEnd || undefined,
          roles: bulkRoles,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to process bulk payout");
      }
      toast.success(data.message || "Bulk payout processed successfully!");
      setIsBulkPayoutModalOpen(false);
      fetchData(activeSiteTab, startDate, endDate, true);
    } catch (err: any) {
      toast.error(err.message || "Failed to process bulk payout");
    } finally {
      setSubmittingBulkPayout(false);
    }
  };

  const fetchRecordSaleOptions = useCallback(
    async (
      query?: string,
      signal?: AbortSignal
    ): Promise<ProductCommissionRow[]> => {
      setLoadingRecordSaleOptions(true);
      try {
        const optParams = new URLSearchParams({ mode: "options" });
        if (activeSiteTab && activeSiteTab !== "ALL") {
          optParams.set("siteId", activeSiteTab);
        }
        const trimmed = query?.trim() || "";
        if (trimmed) {
          optParams.set("search", trimmed);
        }
        const res = await fetch(`/api/commissions?${optParams.toString()}`, {
          signal,
        });
        if (!res.ok) return [];
        const optData = await res.json();
        const opts: ProductCommissionRow[] = Array.isArray(optData?.options)
          ? optData.options
          : [];
        if (trimmed) {
          setRecordSaleSearchResults(opts);
        } else {
          setRecordSaleOptions(opts);
          setRecordSaleSearchResults(null);
        }
        return opts;
      } catch (err: any) {
        if (err?.name !== "AbortError") {
          // Non-fatal fallback to already loaded products
        }
        return [];
      } finally {
        setLoadingRecordSaleOptions(false);
      }
    },
    [activeSiteTab]
  );

  const handleRecordSaleProductSearch = useCallback(
    (nextQuery: string) => {
      setRecordSaleSearchQuery(nextQuery);
      if (recordSaleSearchTimerRef.current) {
        clearTimeout(recordSaleSearchTimerRef.current);
        recordSaleSearchTimerRef.current = null;
      }
      if (recordSaleSearchAbortRef.current) {
        recordSaleSearchAbortRef.current.abort();
        recordSaleSearchAbortRef.current = null;
      }

      const trimmed = nextQuery.trim();
      if (!trimmed) {
        setRecordSaleSearchResults(null);
        setLoadingRecordSaleOptions(false);
        return;
      }

      if (trimmed.length < 2) {
        return;
      }

      recordSaleSearchTimerRef.current = setTimeout(() => {
        const controller = new AbortController();
        recordSaleSearchAbortRef.current = controller;
        fetchRecordSaleOptions(trimmed, controller.signal);
      }, 180);
    },
    [fetchRecordSaleOptions]
  );

  useEffect(() => {
    return () => {
      if (recordSaleSearchTimerRef.current) clearTimeout(recordSaleSearchTimerRef.current);
      if (recordSaleSearchAbortRef.current) recordSaleSearchAbortRef.current.abort();
    };
  }, []);

  // Open Record Sale Modal
  const handleOpenRecordSale = (
    product?: ProductCommissionRow | null,
    defaultType: "FIRST_SALE" | "RESALE" | "REDIRECT" = "FIRST_SALE"
  ) => {
    if (product && defaultType !== "REDIRECT") {
      const isUnassigned =
        product.isUnassigned ||
        !product.writerId ||
        product.writerName.trim().toLowerCase() === "unassigned" ||
        product.writerName.trim().toLowerCase() === "n/a";
      if (isUnassigned) {
        toast.error("Assign this article to a user before recording commission");
        return;
      }
    }

    const mergedCandidates = [
      ...recordSaleOptions,
      ...products.filter((p) => !recordSaleOptions.some((opt) => opt.id === p.id)),
    ];

    const isEligible = (p: ProductCommissionRow) =>
      defaultType === "REDIRECT"
        ? Boolean(p.linkerName) && p.linkerName.trim().toLowerCase() !== "unassigned"
        : !p.isUnassigned &&
        Boolean(p.writerId) &&
        p.writerName.trim().toLowerCase() !== "unassigned" &&
        p.writerName.trim().toLowerCase() !== "n/a";

    const firstAssignedProduct = mergedCandidates.find(isEligible) || null;

    const targetProduct = product || firstAssignedProduct || (mergedCandidates[0] || null);
    setSelectedProductForSale(targetProduct);
    setModalProductId(targetProduct ? String(targetProduct.id) : "");
    setModalWriterLeftCompany(Boolean(targetProduct?.writerHasLeft));

    // A product defaults to RESALE if a first sale already exists,
    // while Super Admin can still explicitly switch back to FIRST_SALE if needed.
    const alreadyHasFirst = (targetProduct?.firstSalesCount || 0) >= 1;
    setModalRedirectBaseType(alreadyHasFirst ? "RESALE" : "FIRST_SALE");
    if (defaultType === "REDIRECT") {
      setModalSaleType("REDIRECT");
    } else if (defaultType === "FIRST_SALE" && isSuperAdmin) {
      setModalSaleType("FIRST_SALE");
    } else {
      setModalSaleType(alreadyHasFirst ? "RESALE" : defaultType);
    }

    setModalSaleDate(new Date().toISOString().split("T")[0]);
    setModalPaymentStatus("PENDING");
    setModalNotes("");
    setRecordSaleSearchQuery("");
    setRecordSaleSearchResults(null);
    setIsRecordSaleModalOpen(true);

    // Load all assigned products so the dropdown lists every assignable product across the site scope
    fetchRecordSaleOptions().then((opts) => {
      if (!product && !targetProduct && opts.length > 0) {
        const firstOpt = opts.find(isEligible) || opts[0];
        setSelectedProductForSale(firstOpt);
        setModalProductId(String(firstOpt.id));
        setModalWriterLeftCompany(Boolean(firstOpt.writerHasLeft));
        const optHasFirst = (firstOpt.firstSalesCount || 0) >= 1;
        setModalRedirectBaseType(optHasFirst ? "RESALE" : "FIRST_SALE");
        if (defaultType !== "REDIRECT") {
          setModalSaleType(optHasFirst ? "RESALE" : defaultType);
        }
      }
    });
  };

  // Submit Sale Recording
  const handleSubmitSale = async (e: React.FormEvent) => {
    e.preventDefault();
    const prodId = selectedProductForSale?.id || modalProductId;
    if (!prodId) {
      toast.error("Please select a product");
      return;
    }

    const currentProd =
      selectedProductForSale ||
      products.find((p) => p.id === prodId) ||
      recordSaleOptions.find((p) => p.id === prodId);
    const isRedirect = modalSaleType === "REDIRECT";

    if (!isRedirect) {
      const isUnassigned =
        currentProd?.isUnassigned ||
        !currentProd?.writerId ||
        currentProd?.writerName?.trim().toLowerCase() === "unassigned" ||
        currentProd?.writerName?.trim().toLowerCase() === "n/a";
      if (isUnassigned) {
        toast.error("Assign this article to a user before recording commission");
        return;
      }
    } else {
      const hasLinker =
        currentProd?.linkerId &&
        currentProd?.linkerName &&
        currentProd?.linkerName.trim().toLowerCase() !== "unassigned";
      if (!hasLinker) {
        toast.error("A linker must be assigned to this product or its affiliate links to record a redirect sale");
        return;
      }
    }

    const alreadyHasFirst = (currentProd?.firstSalesCount || 0) >= 1;
    const allowMultipleFirstSales =
      isSuperAdmin &&
      alreadyHasFirst &&
      ((isRedirect && modalRedirectBaseType === "FIRST_SALE") ||
        (!isRedirect && modalSaleType === "FIRST_SALE"));

    const resolvedRedirectBase: "FIRST_SALE" | "RESALE" =
      alreadyHasFirst && !allowMultipleFirstSales
        ? "RESALE"
        : modalRedirectBaseType;
    const effectiveSaleType: CommissionSaleTypeValue = isRedirect
      ? resolvedRedirectBase === "FIRST_SALE"
        ? "REDIRECT_FIRST_SALE"
        : "REDIRECT_RESALE"
      : alreadyHasFirst && !allowMultipleFirstSales
        ? "RESALE"
        : modalSaleType;

    setSubmittingSale(true);
    try {
      const res = await fetch("/api/commissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: prodId,
          saleType: effectiveSaleType,
          redirectBaseType: isRedirect ? resolvedRedirectBase : undefined,
          saleDate: modalSaleDate,
          paymentStatus: modalPaymentStatus,
          notes: modalNotes,
          writerLeftCompany: modalWriterLeftCompany,
          allowMultipleFirstSales,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Failed to record sale");
      }

      const resData = await res.json().catch(() => ({}));
      toast.success(
        resData.message ||
        (isRedirectSaleType(effectiveSaleType)
          ? `${formatSaleTypeLabel(effectiveSaleType)} logged successfully!`
          : effectiveSaleType === "FIRST_SALE"
            ? "1st Sale logged successfully!"
            : "Resale logged successfully!")
      );
      setIsRecordSaleModalOpen(false);
      setSelectedProductForSale(null);
      await fetchData(activeSiteTab, startDate, endDate, true, productPage);
    } catch (err: any) {
      toast.error(err.message || "Error saving sale");
    } finally {
      setSubmittingSale(false);
    }
  };

  // Toggle Single Sale Payment Status
  const handleTogglePaymentStatus = async (saleId: string, currentStatus: string) => {
    setUpdatingSaleId(saleId);
    const nextStatus: "PENDING" | "PAID" = currentStatus === "PAID" ? "PENDING" : "PAID";

    try {
      const res = await fetch(`/api/commissions/${saleId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentStatus: nextStatus }),
      });

      if (!res.ok) throw new Error("Failed to update status");

      toast.success(`Sale ${formatShortId(saleId)} marked as ${nextStatus}!`);

      // Update in sales state
      setSales((prev) =>
        prev.map((s) => (s.id === saleId ? { ...s, paymentStatus: nextStatus } : s))
      );

      // Update in products state
      setProducts((prev) =>
        prev.map((p) => {
          if (p.sales && p.sales.some((s: any) => s.id === saleId)) {
            const updatedSales = p.sales.map((s: any) =>
              s.id === saleId ? { ...s, paymentStatus: nextStatus } : s
            );
            const newPaid = updatedSales
              .filter((s: any) => s.paymentStatus === "PAID")
              .reduce((acc: number, s: any) => acc + (s.amount || 0), 0);
            const newPending = updatedSales
              .filter((s: any) => s.paymentStatus === "PENDING")
              .reduce((acc: number, s: any) => acc + (s.amount || 0), 0);
            const newOverallStatus =
              updatedSales.length === 0
                ? "NO_SALES"
                : newPending === 0
                  ? "PAID"
                  : newPaid === 0
                    ? "PENDING"
                    : "PARTIAL";

            return {
              ...p,
              sales: updatedSales,
              paidCommissionAmount: parseFloat(newPaid.toFixed(2)),
              pendingCommissionAmount: parseFloat(newPending.toFixed(2)),
              overallPaymentStatus: newOverallStatus,
            };
          }
          return p;
        })
      );

      // Update in details modal if active
      if (detailsSale && detailsSale.id === saleId) {
        setDetailsSale({ ...detailsSale, paymentStatus: nextStatus });
      }

      // Update in history modal if active
      if (historyProduct) {
        const updatedSales = historyProduct.sales.map((s) =>
          s.id === saleId ? { ...s, paymentStatus: nextStatus } : s
        );
        const newPaid = updatedSales
          .filter((s) => s.paymentStatus === "PAID")
          .reduce((acc, s) => acc + (s.amount || 0), 0);
        const newPending = updatedSales
          .filter((s) => s.paymentStatus === "PENDING")
          .reduce((acc, s) => acc + (s.amount || 0), 0);
        const newOverallStatus =
          updatedSales.length === 0
            ? "NO_SALES"
            : newPending === 0
              ? "PAID"
              : newPaid === 0
                ? "PENDING"
                : "PARTIAL";

        setHistoryProduct({
          ...historyProduct,
          sales: updatedSales,
          paidCommissionAmount: parseFloat(newPaid.toFixed(2)),
          pendingCommissionAmount: parseFloat(newPending.toFixed(2)),
          overallPaymentStatus: newOverallStatus,
        });
      }

      fetchData(activeSiteTab, startDate, endDate, true);
    } catch (err: any) {
      toast.error(err.message || "Failed to update");
    } finally {
      setUpdatingSaleId(null);
    }
  };

  // Sync open historyProduct modal when products list refreshes
  useEffect(() => {
    if (!historyProduct) return;
    const refreshed = products.find((p) => p.id === historyProduct.id);
    if (refreshed) {
      setHistoryProduct(refreshed);
    }
  }, [products]);

  // Open Edit Sale Modal (supports CommissionSaleItem or raw product history sale row)
  const handleOpenEditSale = (rawSale: any, parentProduct?: ProductCommissionRow | null) => {
    const normalized: CommissionSaleItem = {
      id: rawSale.id,
      productId: rawSale.productId || parentProduct?.id || "",
      productName: rawSale.productName || parentProduct?.name || "Product",
      siteId: rawSale.siteId || parentProduct?.siteId || "",
      siteName: rawSale.siteName || parentProduct?.siteName || "General",
      siteUrl: rawSale.siteUrl ?? parentProduct?.siteUrl ?? null,
      categoryName: rawSale.categoryName || parentProduct?.categoryName || "Nutra",
      categoryKey: rawSale.categoryKey || parentProduct?.categoryKey || "NUTRA",
      enforcedBySite: rawSale.enforcedBySite ?? parentProduct?.enforcedBySite,
      articleLink: rawSale.articleLink ?? parentProduct?.articleLink ?? null,
      articleStatus: rawSale.articleStatus || parentProduct?.articleStatus || "PENDING",
      saleType: (rawSale.saleType || "FIRST_SALE") as CommissionSaleTypeValue,
      saleDate: rawSale.saleDate ? new Date(rawSale.saleDate).toISOString() : new Date().toISOString(),
      writerId: rawSale.writerId ?? parentProduct?.writerId ?? null,
      writerName: rawSale.writerName || parentProduct?.writerName || "Unassigned",
      writerAmount: Number(rawSale.writerAmount ?? 0),
      linkerId: rawSale.linkerId ?? parentProduct?.linkerId ?? null,
      linkerName: rawSale.linkerName || parentProduct?.linkerName || "Unassigned",
      linkerAmount: Number(rawSale.linkerAmount ?? 0),
      teamLeadId: rawSale.teamLeadId ?? null,
      teamLeadName: rawSale.teamLeadName ?? null,
      tlAmount: Number(rawSale.tlAmount ?? 0),
      seoAmount: Number(rawSale.seoAmount ?? 0),
      bonusAmount: Number(rawSale.bonusAmount ?? 0),
      partyAmount: Number(rawSale.partyAmount ?? 0),
      writerLeftCompany: Boolean(rawSale.writerLeftCompany),
      writerTransferredToParty: Number(rawSale.writerTransferredToParty ?? 0),
      writerPaid: Boolean(rawSale.writerPaid),
      linkerPaid: Boolean(rawSale.linkerPaid),
      tlPaid: Boolean(rawSale.tlPaid),
      amount: Number(rawSale.amount ?? 0),
      paymentStatus: (rawSale.paymentStatus === "PAID" ? "PAID" : "PENDING") as "PENDING" | "PAID",
      paidAt: rawSale.paidAt ? new Date(rawSale.paidAt).toISOString() : null,
      notes: rawSale.notes ?? null,
      createdAt: rawSale.createdAt ? new Date(rawSale.createdAt).toISOString() : new Date().toISOString(),
    };

    setEditingSale(normalized);
    setEditSaleType(normalized.saleType);
    setEditPaymentStatus(normalized.paymentStatus);
    setEditWriterPaid(Boolean(normalized.writerPaid));
    setEditLinkerPaid(Boolean(normalized.linkerPaid));
    setEditTlPaid(Boolean(normalized.tlPaid));
    setEditWriterAmount(String(normalized.writerAmount));
    setEditLinkerAmount(String(normalized.linkerAmount));
    setEditTlAmount(String(normalized.tlAmount));
    setEditSeoAmount(String(normalized.seoAmount));
    setEditBonusAmount(String(normalized.bonusAmount));
    setEditPartyAmount(String(normalized.partyAmount));
    setEditSaleDate(new Date(normalized.saleDate).toISOString().split("T")[0]);
    setEditWriterLeftCompany(Boolean(normalized.writerLeftCompany));
    setEditNotes(normalized.notes || "");
  };

  // Save changes made in Edit Commission Sale modal
  const handleSaveEditedSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSale) return;

    setSavingEditedSale(true);
    try {
      const res = await fetch(`/api/commissions/${editingSale.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          saleType: editSaleType,
          paymentStatus: editPaymentStatus,
          writerPaid: editWriterPaid,
          linkerPaid: editLinkerPaid,
          tlPaid: editTlPaid,
          writerAmount: Math.max(0, Number(editWriterAmount) || 0),
          linkerAmount: Math.max(0, Number(editLinkerAmount) || 0),
          tlAmount: Math.max(0, Number(editTlAmount) || 0),
          seoAmount: Math.max(0, Number(editSeoAmount) || 0),
          bonusAmount: Math.max(0, Number(editBonusAmount) || 0),
          partyAmount: Math.max(0, Number(editPartyAmount) || 0),
          saleDate: editSaleDate,
          writerLeftCompany: editWriterLeftCompany,
          notes: editNotes,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to update commission record");

      toast.success("Commission record updated successfully!");
      if (detailsSale && detailsSale.id === editingSale.id && data.sale) {
        setDetailsSale({
          ...detailsSale,
          saleType: data.sale.saleType,
          paymentStatus: data.sale.paymentStatus,
          writerPaid: data.sale.writerPaid,
          linkerPaid: data.sale.linkerPaid,
          tlPaid: data.sale.tlPaid,
          writerAmount: data.sale.writerAmount,
          linkerAmount: data.sale.linkerAmount,
          tlAmount: data.sale.tlAmount,
          seoAmount: data.sale.seoAmount,
          bonusAmount: data.sale.bonusAmount,
          partyAmount: data.sale.partyAmount,
          amount: data.sale.amount,
          writerLeftCompany: data.sale.writerLeftCompany,
          notes: data.sale.notes,
        });
      }
      setEditingSale(null);
      fetchData(activeSiteTab, startDate, endDate, true);
    } catch (err: any) {
      toast.error(err.message || "Failed to save changes");
    } finally {
      setSavingEditedSale(false);
    }
  };

  // Quick toggle individual role paid status inside Sale Details modal
  const handleToggleRolePaid = async (
    sale: CommissionSaleItem,
    role: "WRITER" | "LINKER" | "TEAM_LEAD"
  ) => {
    setUpdatingSaleId(sale.id);
    const payload: Record<string, any> = {};
    if (role === "WRITER") payload.writerPaid = !sale.writerPaid;
    if (role === "LINKER") payload.linkerPaid = !sale.linkerPaid;
    if (role === "TEAM_LEAD") payload.tlPaid = !sale.tlPaid;

    try {
      const res = await fetch(`/api/commissions/${sale.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to update role payment status");

      toast.success("Role payment status updated!");
      if (detailsSale && detailsSale.id === sale.id && data.sale) {
        setDetailsSale({
          ...detailsSale,
          paymentStatus: data.sale.paymentStatus,
          writerPaid: data.sale.writerPaid,
          linkerPaid: data.sale.linkerPaid,
          tlPaid: data.sale.tlPaid,
        });
      }
      fetchData(activeSiteTab, startDate, endDate, true);
    } catch (err: any) {
      toast.error(err.message || "Failed to update role payout status");
    } finally {
      setUpdatingSaleId(null);
    }
  };

  // Delete a recorded commission sale
  const handleDeleteSale = (saleId: string, label?: string) => {
    setConfirmState({
      title: "Delete Commission Sale",
      message: `Delete ${label || `sale ${formatShortId(saleId)}`}? This cannot be undone.`,
      confirmLabel: "Delete",
      variant: "danger",
      onConfirm: async () => {
        setConfirmState(null);
        setDeletingSaleId(saleId);
        try {
          const res = await fetch(`/api/commissions/${saleId}`, {
            method: "DELETE",
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || "Failed to delete sale");

          toast.success("Sale record deleted!");
          if (detailsSale?.id === saleId) setDetailsSale(null);
          if (editingSale?.id === saleId) setEditingSale(null);
          fetchData(activeSiteTab, startDate, endDate, true);
        } catch (err: any) {
          toast.error(err.message || "Failed to delete sale");
        } finally {
          setDeletingSaleId(null);
        }
      },
    });
  };

  // Product-level Paid <-> Pending toggle
  const handleSetProductPaymentStatus = async (
    product: ProductCommissionRow,
    nextStatus: "PAID" | "PENDING"
  ) => {
    setAdjustingProductId(product.id);
    try {
      const res = await fetch("/api/commissions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SET_PRODUCT_STATUS",
          productId: product.id,
          paymentStatus: nextStatus,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to update product status");

      toast.success(data.message || `Updated all sales for ${product.name} to ${nextStatus}`);
      fetchData(activeSiteTab, startDate, endDate, true);
    } catch (err: any) {
      toast.error(err.message || "Failed to update product status");
    } finally {
      setAdjustingProductId(null);
    }
  };

  // Super Admin decrease (-) or increase (+) 1st Sale / Resale count on By Products row
  const handleAdjustSaleCount = async (
    product: ProductCommissionRow,
    saleCategory: "FIRST_SALE" | "RESALE",
    delta: -1 | 1
  ) => {
    if (delta === 1) {
      handleOpenRecordSale(product, saleCategory);
      return;
    }

    const typeLabel = saleCategory === "FIRST_SALE" ? "1st Sale" : "Resale";
    setConfirmState({
      title: `Decrease ${typeLabel} Count`,
      message: `Decrease ${typeLabel} count for "${product.name}" by removing the latest ${typeLabel} record?`,
      confirmLabel: "Remove Latest",
      variant: "warning",
      onConfirm: async () => {
        setConfirmState(null);
        setAdjustingProductId(product.id);
        try {
          const res = await fetch("/api/commissions", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "ADJUST_SALE_COUNT",
              productId: product.id,
              saleCategory,
              delta: -1,
            }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || `Failed to decrease ${typeLabel}`);

          toast.success(data.message || `${typeLabel} count decreased!`);
          fetchData(activeSiteTab, startDate, endDate, true);
        } catch (err: any) {
          toast.error(err.message || `Failed to decrease ${typeLabel}`);
        } finally {
          setAdjustingProductId(null);
        }
      },
    });
  };


  // 1. Sales filtered by search, category, assignment, and saleType (unaffected by statusFilter)
  const scopeSales = useMemo(() => {
    let result = [...sales];

    if (search.trim()) {
      result = result.filter((s) =>
        fuzzyMatchAny(
          [
            s.productName,
            s.siteName,
            s.writerName,
            s.linkerName,
            s.teamLeadName,
            s.categoryName,
            s.notes,
          ],
          search
        )
      );
    }

    if (saleTypeFilter !== "ALL") {
      if (saleTypeFilter === "REDIRECT") {
        result = result.filter((s) => isRedirectSaleType(s.saleType));
      } else {
        result = result.filter((s) => s.saleType === saleTypeFilter);
      }
    }

    if (assignmentFilter === "ASSIGNED") {
      result = result.filter(
        (s) =>
          Boolean(
            s.writerName &&
            s.writerName.trim().toLowerCase() !== "unassigned" &&
            s.writerName.trim().toLowerCase() !== "n/a" &&
            s.writerId !== null
          )
      );
    } else if (assignmentFilter === "UNASSIGNED") {
      result = result.filter(
        (s) =>
          !s.writerName ||
          s.writerName.trim().toLowerCase() === "unassigned" ||
          s.writerName.trim().toLowerCase() === "n/a" ||
          s.writerId === null
      );
    }

    if (categoryFilter !== "ALL") {
      result = result.filter((s) => s.categoryKey === categoryFilter);
    }

    return result;
  }, [sales, search, saleTypeFilter, assignmentFilter, categoryFilter]);

  // 2. Filter & Sort for the Commission List table view (applies statusFilter)
  const filteredSales = useMemo(() => {
    let result = scopeSales;

    if (statusFilter !== "ALL") {
      result = result.filter((s) => s.paymentStatus === statusFilter);
    }

    // Sorting
    const sorted = [...result];
    sorted.sort((a, b) => {
      switch (sortBy) {
        case "dateDesc":
          return new Date(b.saleDate).getTime() - new Date(a.saleDate).getTime();
        case "dateAsc":
          return new Date(a.saleDate).getTime() - new Date(b.saleDate).getTime();
        case "amountDesc":
          return b.amount - a.amount;
        case "bonusDesc":
          return b.bonusAmount - a.bonusAmount;
        case "seoDesc":
          return b.seoAmount - a.seoAmount;
        case "partyDesc":
          return b.partyAmount - a.partyAmount;
        default:
          return new Date(b.saleDate).getTime() - new Date(a.saleDate).getTime();
      }
    });

    return sorted;
  }, [scopeSales, statusFilter, sortBy]);

  // Products filtered by search, category, and assignment (unaffected by statusFilter)
  const scopeProducts = useMemo(() => {
    return products.filter((p) => {
      if (search.trim()) {
        const match = fuzzyMatchAny(
          [p.name, p.siteName, p.writerName, p.linkerName, p.categoryName, p.affiliateName || "", p.affiliateOwner || ""],
          search
        );
        if (!match) return false;
      }
      const isAssigned = Boolean(
        p.writerName &&
        p.writerName.trim().toLowerCase() !== "unassigned" &&
        p.writerName.trim().toLowerCase() !== "n/a" &&
        p.writerId !== null
      );
      if (assignmentFilter === "ASSIGNED" && !isAssigned) return false;
      if (assignmentFilter === "UNASSIGNED" && isAssigned) return false;
      if (categoryFilter !== "ALL" && p.categoryKey !== categoryFilter) return false;
      return true;
    });
  }, [products, search, assignmentFilter, categoryFilter]);

  // Filtered Products for the "By Products" view (applies statusFilter)
  const filteredProducts = useMemo(() => {
    const list = scopeProducts.filter((p) => {
      if (statusFilter !== "ALL") {
        if (statusFilter === "PAID" && p.paidCommissionAmount <= 0) return false;
        if (statusFilter === "PENDING" && p.pendingCommissionAmount <= 0) return false;
        if (statusFilter === "PARTIAL" && p.overallPaymentStatus !== "PARTIAL") return false;
      }
      return true;
    });

    list.sort((a, b) => {
      switch (productSortBy) {
        case "salesDesc":
          if (b.totalSalesCount !== a.totalSalesCount) return b.totalSalesCount - a.totalSalesCount;
          return b.totalCommissionAmount - a.totalCommissionAmount;
        case "commissionDesc":
          return b.totalCommissionAmount - a.totalCommissionAmount;
        case "paidDesc":
          return b.paidCommissionAmount - a.paidCommissionAmount;
        case "pendingDesc":
          return b.pendingCommissionAmount - a.pendingCommissionAmount;
        case "nameAsc":
          return a.name.localeCompare(b.name);
        case "dateDesc":
          return new Date(b.latestDate).getTime() - new Date(a.latestDate).getTime();
        default:
          if (b.totalSalesCount !== a.totalSalesCount) return b.totalSalesCount - a.totalSalesCount;
          return b.totalCommissionAmount - a.totalCommissionAmount;
      }
    });

    return list;
  }, [scopeProducts, statusFilter, productSortBy]);

  // Dynamic Summaries based on active view tab (prefers server-computed totals over full matching scope)
  const productSummary = useMemo(() => {
    if (serverProductSummary) return serverProductSummary;

    let totalCommission = 0;
    let totalPaid = 0;
    let totalPending = 0;
    let totalFirstSales = 0;
    let totalResales = 0;
    let totalSales = 0;

    scopeProducts.forEach((p) => {
      totalCommission += p.totalCommissionAmount;
      totalPaid += p.paidCommissionAmount;
      totalPending += p.pendingCommissionAmount;
      totalFirstSales += p.firstSalesCount;
      totalResales += p.resalesCount;
      totalSales += p.totalSalesCount;
    });

    return {
      totalCommission,
      totalPaid,
      totalPending,
      totalFirstSales,
      totalResales,
      totalSales,
    };
  }, [serverProductSummary, scopeProducts]);

  const salesSummary = useMemo(() => {
    let totalCommission = 0;
    let totalPaid = 0;
    let totalPending = 0;
    let totalFirstSales = 0;
    let totalResales = 0;
    let totalRedirectSales = 0;

    scopeSales.forEach((s) => {
      totalCommission += s.amount;
      if (s.paymentStatus === "PAID") totalPaid += s.amount;
      else totalPending += s.amount;
      if (s.saleType === "FIRST_SALE") totalFirstSales += 1;
      else if (isRedirectSaleType(s.saleType)) {
        totalRedirectSales += 1;
        if (isFirstSaleType(s.saleType)) totalFirstSales += 1;
        else if (s.saleType === "REDIRECT_RESALE") totalResales += 1;
      } else totalResales += 1;
    });

    return {
      totalCommission,
      totalPaid,
      totalPending,
      totalFirstSales,
      totalResales,
      totalRedirectSales,
      totalSales: scopeSales.length,
    };
  }, [scopeSales]);

  const serverSearchMatchIdSet = useMemo(() => {
    if (!recordSaleSearchResults || !recordSaleSearchQuery.trim()) return null;
    return new Set(recordSaleSearchResults.map((p) => String(p.id)));
  }, [recordSaleSearchResults, recordSaleSearchQuery]);

  const allSelectableProducts = useMemo(() => {
    const map = new Map<string, ProductCommissionRow>();
    // Prefer full assigned options list and active server search matches first
    if (recordSaleSearchResults) {
      for (const p of recordSaleSearchResults) map.set(String(p.id), p);
    }
    for (const p of recordSaleOptions) {
      if (!map.has(String(p.id))) map.set(String(p.id), p);
    }
    for (const p of products) {
      if (!map.has(String(p.id))) map.set(String(p.id), p);
    }
    if (selectedProductForSale && !map.has(String(selectedProductForSale.id))) {
      map.set(String(selectedProductForSale.id), selectedProductForSale);
    }
    return Array.from(map.values());
  }, [recordSaleSearchResults, recordSaleOptions, products, selectedProductForSale]);

  const productSelectOptions = useMemo(() => {
    return allSelectableProducts
      .map((p) => {
        const isWriterUnassigned =
          p.isUnassigned ||
          !p.writerId ||
          p.writerName.trim().toLowerCase() === "unassigned" ||
          p.writerName.trim().toLowerCase() === "n/a";
        const isLinkerUnassigned =
          !p.linkerName ||
          p.linkerName.trim().toLowerCase() === "unassigned";
        const isDisabled =
          modalSaleType === "REDIRECT"
            ? isLinkerUnassigned
            : isWriterUnassigned;
        const isCurrentlySelected = String(p.id) === String(modalProductId);

        // List all assigned/eligible products cleanly without unassigned clutter
        if (isDisabled && !isCurrentlySelected) return null;

        return {
          value: String(p.id),
          label: isDisabled
            ? `${p.name} (${p.siteName}) - [${modalSaleType === "REDIRECT" ? "No Linker Assigned" : "Unassigned Article"}]`
            : modalSaleType === "REDIRECT"
              ? `${p.name} (${p.siteName} • ${p.categoryName}) • Linker: ${p.linkerName}`
              : `${p.name} (${p.siteName} • ${p.categoryName}) • ${p.writerName}`,
          disabled: isDisabled,
          searchKeywords: [
            p.name,
            p.slug,
            p.siteName,
            p.writerName,
            p.linkerName,
            p.affiliateName,
            p.affiliateOwner,
            p.categoryName,
          ]
            .filter(Boolean)
            .join(" "),
          keepWhenSearching: Boolean(
            serverSearchMatchIdSet && serverSearchMatchIdSet.has(String(p.id))
          ),
        };
      })
      .filter((opt): opt is NonNullable<typeof opt> => opt !== null);
  }, [allSelectableProducts, modalSaleType, modalProductId, serverSearchMatchIdSet]);

  const activeSummary = activeViewTab === "PRODUCTS" ? productSummary : salesSummary;

  if (!hasLoadedInitial && (status === "loading" || loading)) {
    return (
      <div className="p-4 sm:p-6 max-w-[1600px] mx-auto min-h-screen bg-[#FAF9F5] dark:bg-slate-950" suppressHydrationWarning>
        <LoadingScreen
          message={status === "loading" ? "Authenticating..." : "Loading commissions dashboard..."}
          subtext={
            status === "loading"
              ? "Checking permissions..."
              : "Retrieving 1st sales, resales, bonus pool, SEO pool, and party funds"
          }
          size="lg"
        />
      </div>
    );
  }

  // Super Admin & Guest Access Verification
  if (!session || !canAccess) {
    return (
      <div className="p-6 sm:p-12 max-w-2xl mx-auto min-h-screen flex flex-col items-center justify-center text-center bg-[#FAF9F5] dark:bg-slate-950 text-[#4A4A4A] dark:text-slate-100" suppressHydrationWarning>
        <div className="w-16 h-16 rounded-3xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 flex items-center justify-center mb-5 shadow-sm">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-[#4A4A4A] dark:text-white">
          Authorization Required
        </h1>
        <p className="text-sm text-[#737373] dark:text-slate-400 mt-2 max-w-md font-medium leading-relaxed">
          The main commissions dashboard is restricted to Super Administrators and Guest Viewers. Please sign in with an authorized account or visit your individual User Commissions page.
        </p>
        <div className="mt-6 flex items-center gap-3">
          <Link
            href="/user-commissions"
            className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold transition shadow-xs"
          >
            Go to User Commissions
          </Link>
          <Link
            href="/products"
            className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-bold transition shadow-xs"
          >
            Return to Products
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto min-h-screen bg-[#FAF9F5] dark:bg-slate-950 text-[#4A4A4A] dark:text-slate-100 space-y-6" suppressHydrationWarning>
      {/* ─── GUEST READ-ONLY NOTICE ────────────────── */}
      {isGuest && !isSuperAdmin && (
        <div className="flex items-center gap-3 px-5 py-3.5 rounded-2xl border border-blue-200 dark:border-blue-800/60 bg-blue-50/80 dark:bg-blue-950/30 shadow-2xs">
          <div className="w-8 h-8 rounded-xl bg-blue-100 dark:bg-blue-900/50 flex items-center justify-center shrink-0">
            <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-blue-900 dark:text-blue-300 uppercase tracking-wide">
              Account Pending Activation (Guest View Mode)
            </p>
            <p className="text-xs text-blue-700 dark:text-blue-400 mt-0.5">
              You have read-only access to browse commission logs and product distributions while waiting for administrator activation.
            </p>
          </div>
        </div>
      )}

      {/* ─── TOP HEADER BANNER ────────────────────────────────────────── */}
      <div className="bg-white dark:bg-slate-900 border border-[#CBCBCB]/60 dark:border-slate-800 rounded-3xl p-6 sm:p-7 shadow-xs relative overflow-hidden">
        {/* Ambient Top Glow */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-gradient-to-bl from-amber-100/30 dark:from-amber-950/20 via-sky-100/20 dark:via-sky-950/10 to-transparent rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-br from-[#6D8196] via-[#5A6D81] to-[#3D4F61] text-white flex items-center justify-center font-bold shadow-md shrink-0">
              <ReceiptText className="w-8 h-8 drop-shadow-sm" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[#4A4A4A] dark:text-white">
                  Commission List & Funds
                </h1>
                <span className="text-[11px] font-extrabold px-3 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 flex items-center gap-1.5 shadow-2xs">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  Live Pool Tracking
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[#737373] dark:text-slate-400 mt-1 font-medium max-w-2xl leading-relaxed">
                Complete overview of 1st sales, resales, team performance bonus pool, SEO growth pool, and office party funds.
              </p>
            </div>
          </div>

          {/* Action Buttons & View Switcher */}
          <div className="flex items-center gap-2.5 self-stretch sm:self-auto flex-wrap">
            {/* View Switcher Tabs */}
            <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl text-xs font-bold shrink-0">
              <button
                onClick={() => handleTabChange("LIST")}
                className={`px-3.5 py-1.5 rounded-lg transition flex items-center gap-1.5 cursor-pointer ${activeViewTab === "LIST"
                  ? "bg-white dark:bg-slate-700 text-[#4A4A4A] dark:text-white shadow-2xs font-extrabold"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
              >
                <ReceiptText className="w-3.5 h-3.5 text-[#6D8196]" />
                <span>Commission List</span>
              </button>

              <button
                onClick={() => handleTabChange("PRODUCTS")}
                className={`px-3.5 py-1.5 rounded-lg transition flex items-center gap-1.5 cursor-pointer ${activeViewTab === "PRODUCTS"
                  ? "bg-white dark:bg-slate-700 text-[#4A4A4A] dark:text-white shadow-2xs font-extrabold"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
              >
                <Package className="w-3.5 h-3.5" />
                <span>By Products</span>
              </button>

              <Link
                href="/user-commissions"
                className="px-3.5 py-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition flex items-center gap-1.5"
              >
                <Users className="w-3.5 h-3.5" />
                <span>By Users</span>
              </Link>
            </div>

            {/* Dry-Run Test Calculator (Never saves to DB) */}
            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => {
                  setIsTestCalcOpen(true);
                  handleRecordSaleProductSearch("");
                }}
                className="px-3.5 py-2 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-[#F4B740] text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                title="Test commission calculation without saving to database"
              >
                <Calculator className="w-4 h-4" />
                <span>Test Commission</span>
              </button>
            )}

            {/* Record Sale Action */}
            {isSuperAdmin && (
              <button
                onClick={() => handleOpenRecordSale(null)}
                className="px-4 py-2 rounded-xl bg-[#6D8196] hover:bg-[#5A6D81] text-white text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Record Sale</span>
              </button>
            )}

            {/* Bulk Payout Action */}
            {isSuperAdmin && (
              <button
                onClick={() => setIsBulkPayoutModalOpen(true)}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                title="Bulk Payout by Time Period (Daily, Weekly, Monthly)"
              >
                <Coins className="w-4 h-4" />
                <span>Bulk Payout</span>
              </button>
            )}

            {/* Refresh Button */}
            <button
              type="button"
              onClick={() => fetchData(activeSiteTab, startDate, endDate, true)}
              disabled={refreshing}
              className="px-3.5 py-2 rounded-xl border border-[#CBCBCB]/80 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold text-[#4A4A4A] dark:text-slate-200 transition flex items-center gap-1.5 shadow-2xs cursor-pointer"
              title="Refresh Data"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            {session?.user?.role === "SUPER_ADMIN" && (
              <Link
                href="/commission-settings"
                className="px-3.5 py-2 rounded-xl border border-purple-200 dark:border-purple-800/70 bg-purple-50 dark:bg-purple-950/40 hover:bg-purple-100 dark:hover:bg-purple-900/50 text-xs font-bold text-purple-700 dark:text-purple-300 transition flex items-center gap-1.5 shadow-2xs"
              >
                <Coins className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Settings</span>
              </Link>
            )}
          </div>
        </div>

        {/* ─── NAVBAR-STYLE SITE TABS ─────────────────────────────────── */}
        <div className="mt-6 pt-5 border-t border-[#CBCBCB]/40 dark:border-slate-800">
          <div className="flex items-center justify-between pb-2">
            <span className="text-[11px] uppercase font-bold tracking-wider text-[#737373] dark:text-slate-400 flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-[#6D8196]" />
              <span>Filter by Site:</span>
            </span>
            <span className="text-xs text-[#737373] dark:text-slate-400 font-bold">
              {sites.length} Active Sites
            </span>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700">
            {/* "All Sites" Tab */}
            <button
              onClick={() => setActiveSiteTab("ALL")}
              className={`shrink-0 px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${activeSiteTab === "ALL"
                ? "bg-[#6D8196] text-white shadow-xs"
                : "bg-[#FAF9F5] dark:bg-slate-800/80 text-[#737373] dark:text-slate-300 hover:text-[#4A4A4A] dark:hover:text-white border border-[#CBCBCB]/60 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
                }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>All Sites</span>
              <span
                className={`text-[10px] px-2 py-0.2 rounded-full font-extrabold ${activeSiteTab === "ALL"
                  ? "bg-white/20 text-white"
                  : "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300"
                  }`}
              >
                {metrics.totalSales}
              </span>
            </button>

            {/* Individual Site Tabs */}
            {sites.map((site) => {
              const isActive = activeSiteTab === String(site.id);
              return (
                <button
                  key={site.id}
                  onClick={() => setActiveSiteTab(String(site.id))}
                  className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${isActive
                    ? "bg-[#6D8196] text-white shadow-xs"
                    : "bg-[#FAF9F5] dark:bg-slate-800/80 text-[#737373] dark:text-slate-300 hover:text-[#4A4A4A] dark:hover:text-white border border-[#CBCBCB]/60 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
                    }`}
                >
                  <span>{site.name}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full font-extrabold ${isActive
                      ? "bg-white/20 text-white"
                      : "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300"
                      }`}
                  >
                    {site._count?.commissionSales || 0}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ─── 4 SIMPLIFIED PRIMARY METRIC CARDS (Total Commission, Paid, Unpaid, Volume) ─── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* CARD 1: Total Commissions */}
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-purple-200/70 dark:border-purple-900/60 shadow-xs flex flex-col justify-between relative overflow-hidden group hover:border-purple-400 transition">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase font-bold text-purple-600 dark:text-purple-400 tracking-wider flex items-center gap-1.5">
              <Coins className="w-3.5 h-3.5 text-purple-500" />
              <span>Total Commission</span>
            </span>
            <div className="w-7 h-7 rounded-lg bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-xl sm:text-2xl font-black text-slate-800 dark:text-white tracking-tight">
              Rs. {activeSummary.totalCommission.toFixed(2)}
            </div>
            <div className="flex items-center justify-between mt-1 pt-1.5 border-t border-slate-100 dark:border-slate-800">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">
                {activeSummary.totalSales} total sales
              </span>
              <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-purple-100 dark:bg-purple-950 text-purple-800 dark:text-purple-200">
                {activeSummary.totalFirstSales} 1st | {activeSummary.totalResales} re
              </span>
            </div>
          </div>
        </div>

        {/* CARD 2: Paid Commission */}
        <div
          onClick={() => setStatusFilter(statusFilter === "PAID" ? "ALL" : "PAID")}
          className={`p-4 rounded-2xl bg-white dark:bg-slate-900 border shadow-xs flex flex-col justify-between relative overflow-hidden group transition cursor-pointer ${statusFilter === "PAID"
            ? "border-emerald-500 ring-2 ring-emerald-500/20 bg-emerald-50/30 dark:bg-emerald-950/20"
            : "border-emerald-200/70 dark:border-emerald-900/60 hover:border-emerald-400"
            }`}
          title={statusFilter === "PAID" ? "Click to clear Paid filter" : "Click to filter by Paid status"}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase font-bold text-emerald-600 dark:text-emerald-400 tracking-wider flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
              <span>Paid Commission</span>
            </span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Check className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-xl sm:text-2xl font-black text-emerald-600 dark:text-emerald-400 tracking-tight">
              Rs. {activeSummary.totalPaid.toFixed(2)}
            </div>
            <div className="flex items-center justify-between mt-1 pt-1.5 border-t border-emerald-100 dark:border-emerald-950">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">
                {statusFilter === "PAID" ? "Filtered to Paid" : "Settled Payouts"}
              </span>
              <span className={`text-[10px] font-extrabold px-1.5 py-0.2 rounded ${statusFilter === "PAID"
                  ? "bg-emerald-600 text-white shadow-2xs"
                  : "bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200"
                }`}>
                {activeSummary.totalCommission > 0
                  ? `${Math.round((activeSummary.totalPaid / activeSummary.totalCommission) * 100)}% Paid`
                  : "Settled"}
              </span>
            </div>
          </div>
        </div>

        {/* CARD 3: Unpaid (Pending) Commission */}
        <div
          onClick={() => setStatusFilter(statusFilter === "PENDING" ? "ALL" : "PENDING")}
          className={`p-4 rounded-2xl bg-white dark:bg-slate-900 border shadow-xs flex flex-col justify-between relative overflow-hidden group transition cursor-pointer ${statusFilter === "PENDING"
            ? "border-amber-500 ring-2 ring-amber-500/20 bg-amber-50/30 dark:bg-amber-950/20"
            : "border-amber-200/70 dark:border-amber-900/60 hover:border-amber-400"
            }`}
          title={statusFilter === "PENDING" ? "Click to clear Unpaid filter" : "Click to filter by Unpaid / Pending status"}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase font-bold text-amber-600 dark:text-amber-400 tracking-wider flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-amber-500" />
              <span>Unpaid / Pending</span>
            </span>
            <div className="w-7 h-7 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-xl sm:text-2xl font-black text-amber-600 dark:text-amber-400 tracking-tight">
              Rs. {activeSummary.totalPending.toFixed(2)}
            </div>
            <div className="flex items-center justify-between mt-1 pt-1.5 border-t border-amber-100 dark:border-amber-950">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">
                {statusFilter === "PENDING" ? "Filtered to Pending" : "Awaiting Settlement"}
              </span>
              <span className={`text-[10px] font-extrabold px-1.5 py-0.2 rounded ${statusFilter === "PENDING"
                  ? "bg-amber-600 text-white shadow-2xs"
                  : "bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-200"
                }`}>
                {activeSummary.totalCommission > 0
                  ? `${Math.round((activeSummary.totalPending / activeSummary.totalCommission) * 100)}% Unpaid`
                  : "Unpaid"}
              </span>
            </div>
          </div>
        </div>

        {/* CARD 4: Volume / Active Catalog */}
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-blue-200/70 dark:border-blue-900/60 shadow-xs flex flex-col justify-between relative overflow-hidden group hover:border-blue-400 transition">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase font-bold text-blue-600 dark:text-blue-400 tracking-wider flex items-center gap-1.5">
              <Package className="w-3.5 h-3.5 text-blue-500" />
              <span>{activeViewTab === "PRODUCTS" ? "Catalog Overview" : "Sales Volume"}</span>
            </span>
            <div className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-xl sm:text-2xl font-black text-blue-700 dark:text-blue-300 tracking-tight">
              {activeViewTab === "PRODUCTS"
                ? (statusFilter !== "ALL" ? `${productTotalCount} of ${productScopeCount} Products` : `${productTotalCount} Products`)
                : (statusFilter !== "ALL" ? `${filteredSales.length} of ${scopeSales.length} Sales` : `${filteredSales.length} Sales`)}
            </div>
            <div className="flex items-center justify-between mt-1 pt-1.5 border-t border-blue-100 dark:border-blue-950">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">
                {statusFilter !== "ALL"
                  ? `Showing ${statusFilter === "PAID" ? "Paid" : "Pending"}`
                  : (startDate || endDate ? "In Selected Range" : "All Time")}
              </span>
              <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-200">
                {sites.length} Active Sites
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ─── SECONDARY OVERVIEW BAR: Fund Pools & Beneficiary Shares ─── */}
      <div className="bg-white dark:bg-slate-900 border border-[#CBCBCB]/60 dark:border-slate-800 rounded-2xl p-3.5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
              <Coins className="w-3.5 h-3.5 text-amber-500" />
              <span>Fund Pools:</span>
            </span>
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/40 text-[11px] font-bold text-amber-800 dark:text-amber-300">
              <Gift className="w-3 h-3 text-amber-500" />
              <span>Bonus Pool: <strong>Rs. {metrics.totalBonusPool.toFixed(2)}</strong></span>
            </div>
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200/80 dark:border-teal-800/40 text-[11px] font-bold text-teal-800 dark:text-teal-300">
              <TrendingUp className="w-3 h-3 text-teal-500" />
              <span>SEO Pool: <strong>Rs. {metrics.totalSeoPool.toFixed(2)}</strong></span>
            </div>
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200/80 dark:border-rose-800/40 text-[11px] font-bold text-rose-800 dark:text-rose-300">
              <PartyPopper className="w-3 h-3 text-rose-500" />
              <span>Party Fund: <strong>Rs. {metrics.totalPartyFunds.toFixed(2)}</strong></span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 text-[11px] text-slate-500 dark:text-slate-400 font-medium">
            <span>Writer: <strong className="text-slate-700 dark:text-slate-200">Rs. {metrics.totalWriterAmount.toFixed(2)}</strong></span>
            <span>•</span>
            <span>Linker: <strong className="text-slate-700 dark:text-slate-200">Rs. {metrics.totalLinkerAmount.toFixed(2)}</strong></span>
            <span>•</span>
            <span>TL: <strong className="text-slate-700 dark:text-slate-200">Rs. {metrics.totalTlAmount.toFixed(2)}</strong></span>
          </div>
        </div>
      </div>

      {/* ─── SEARCH & FILTER TOOLBAR ─────────────────────────────────── */}
      <SearchFilterBar
        secondaryRow={
          <div className="flex flex-wrap items-center gap-2 w-full">
            {/* Sale Type Filter (for Commission List view) */}
            {activeViewTab === "LIST" && (
              <FilterSegmentedTabs
                value={saleTypeFilter}
                onChange={setSaleTypeFilter}
                options={[
                  { key: "ALL", label: "All Sales" },
                  { key: "FIRST_SALE", label: "1st Sales" },
                  { key: "RESALE", label: "Resales" },
                  { key: "REDIRECT", label: "All Redirects" },
                  { key: "REDIRECT_FIRST_SALE", label: "Redirect (1st)" },
                  { key: "REDIRECT_RESALE", label: "Redirect (Resale)" },
                ]}
              />
            )}

            {/* Payment Status Filter */}
            <FilterSegmentedTabs
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { key: "ALL", label: "All Status" },
                { key: "PAID", label: "Paid" },
                { key: "PENDING", label: "Unpaid / Pending" },
              ]}
            />

            {/* Writer Assignment Filter */}
            <FilterSegmentedTabs
              value={assignmentFilter}
              onChange={setAssignmentFilter}
              options={[
                { key: "ALL", label: "All Writers" },
                { key: "ASSIGNED", label: "Assigned" },
                { key: "UNASSIGNED", label: "Unassigned" },
              ]}
            />

            {/* Category Filter */}
            <FilterSegmentedTabs
              value={categoryFilter}
              onChange={setCategoryFilter}
              options={[
                { key: "ALL", label: "All Types" },
                { key: "NUTRA", label: "NUTRA" },
                { key: "ECOM", label: "ECOM" },
              ]}
            />

            {/* Date Calendar Mode (ENG / NP) */}
            <FilterSegmentedTabs
              value={dateCalendarMode}
              onChange={(val) => setDateCalendarMode(val as "BOTH" | "ENG" | "NP")}
              options={[
                { key: "BOTH", label: "ENG / NP" },
                { key: "ENG", label: "ENG" },
                { key: "NP", label: "NP" },
              ]}
            />

            {(search ||
              startDate ||
              endDate ||
              statusFilter !== "ALL" ||
              assignmentFilter !== (activeViewTab === "PRODUCTS" ? "ASSIGNED" : "ALL") ||
              categoryFilter !== "ALL" ||
              saleTypeFilter !== "ALL") && (
                <FilterResetButton
                  onClick={() => {
                    setSearch("");
                    setStartDate("");
                    setEndDate("");
                    setStatusFilter("ALL");
                    setAssignmentFilter(activeViewTab === "PRODUCTS" ? "ASSIGNED" : "ALL");
                    setCategoryFilter("ALL");
                    setSaleTypeFilter("ALL");
                  }}
                />
              )}
          </div>
        }
      >
        <SearchInput
          value={search}
          onChange={setSearch}
          onSubmit={() => { }}
          placeholder={
            activeViewTab === "LIST"
              ? "Search product, writer, linker, notes..."
              : "Search product, network, owner, writer..."
          }
          className="w-full lg:flex-1 lg:max-w-md"
        />

        <div className="flex flex-wrap items-center gap-2">
          {/* Date Range Filter */}
          <DateRangePicker
            startDate={startDate}
            endDate={endDate}
            calendarMode={dateCalendarMode}
            onChange={(start, end) => {
              setStartDate(start);
              setEndDate(end);
            }}
            placeholder={
              dateCalendarMode === "NP"
                ? "Filter by BS Range"
                : "Filter by Range"
            }
            align="right"
            disableFutureDates={true}
            className="w-full sm:w-auto"
          />

          {/* Sort By for By Products view */}
          {activeViewTab === "PRODUCTS" && (
            <CustomSelect
              value={productSortBy}
              onChange={(val) => setProductSortBy(val)}
              highlightActive={false}
              options={[
                { value: "salesDesc", label: "Sales: Most Sales First" },
                { value: "commissionDesc", label: "Commission: Highest First" },
                { value: "pendingDesc", label: "Unpaid: Highest First" },
                { value: "paidDesc", label: "Paid: Highest First" },
                { value: "dateDesc", label: "Date: Most Recent" },
                { value: "nameAsc", label: "Product Name (A-Z)" },
              ]}
              className="w-full sm:w-52 shrink-0"
            />
          )}

          {/* Sort By for Commission List view */}
          {activeViewTab === "LIST" && (
            <CustomSelect
              value={sortBy}
              onChange={(val) => setSortBy(val)}
              highlightActive={false}
              options={[
                { value: "dateDesc", label: "Date: Newest First" },
                { value: "dateAsc", label: "Date: Oldest First" },
                { value: "amountDesc", label: "Amount: Highest First" },
                { value: "bonusDesc", label: "Bonus Pool: Highest" },
                { value: "seoDesc", label: "SEO Pool: Highest" },
                { value: "partyDesc", label: "Party Fund: Highest" },
              ]}
              className="w-full sm:w-48 shrink-0"
            />
          )}
        </div>
      </SearchFilterBar>

      {/* ─── MAIN VIEW 1: COMMISSION LIST TABLE (Default) ───────────── */}
      {activeViewTab === "LIST" ? (
        <div className="bg-white dark:bg-slate-900 border border-[#CBCBCB]/60 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm text-[#4A4A4A] dark:text-white">
                All Recorded Commission Sales ({filteredSales.length})
              </span>
              <span className="text-xs text-slate-400">
                • Showing 1st sales, resales & pool breakdowns
              </span>
            </div>
            {isSuperAdmin && (
              <button
                onClick={() => handleOpenRecordSale(null)}
                className="px-3 py-1.5 rounded-xl bg-[#6D8196] hover:bg-[#5A6D81] text-white text-xs font-bold transition flex items-center gap-1 shadow-2xs cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Record Sale</span>
              </button>
            )}
          </div>

          <div className="overflow-x-auto scroll-smooth">
            <table className="w-full text-left text-xs min-w-[1050px]">
              <thead className="bg-[#FAF9F5] dark:bg-slate-850/80 border-b border-[#CBCBCB]/50 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-[#737373] dark:text-slate-400">
                <tr>
                  <th className="py-3.5 px-4"># / Date</th>
                  <th className="py-3.5 px-3">Product & Site</th>
                  <th className="py-3.5 px-3 text-center">Sale Type</th>
                  <th className="py-3.5 px-3">Beneficiaries (Team)</th>
                  <th className="py-3.5 px-3 text-center">Bonus Pool</th>
                  <th className="py-3.5 px-3 text-center">SEO Pool</th>
                  <th className="py-3.5 px-3 text-center">Party Fund</th>
                  <th className="py-3.5 px-4 text-right">Total Commission</th>
                  <th className="py-3.5 px-3 text-center">Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {filteredSales.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-slate-400">
                      <p className="text-sm font-semibold">No commission sales found</p>
                      <p className="text-xs mt-1">
                        Try clearing active filters or click &quot;Record Sale&quot; to log a new commission
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredSales.map((sale) => {
                    const isNutra = sale.categoryKey === "NUTRA";

                    return (
                      <tr
                        key={sale.id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition group"
                      >
                        {/* Sale ID & Date */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div title={sale.id} className="font-extrabold font-mono text-slate-800 dark:text-slate-100">
                            {formatShortId(sale.id)}
                          </div>
                          <div className="text-[10px] text-slate-400 flex items-start gap-1 mt-0.5">
                            <Calendar className="w-3 h-3 text-slate-400 mt-0.5 shrink-0" />
                            <div className="leading-tight">
                              {dateCalendarMode !== "NP" && (
                                <div>{formatDualDateShort(sale.saleDate).ad}</div>
                              )}
                              {dateCalendarMode !== "ENG" && formatDualDateShort(sale.saleDate).bs && (
                                <div className={dateCalendarMode === "NP" ? "" : "text-[9.5px] text-slate-400/90"}>
                                  {formatDualDateShort(sale.saleDate).bs}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Product & Site */}
                        <td className="py-3.5 px-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-extrabold text-slate-900 dark:text-white truncate max-w-[200px]">
                                {sale.productName}
                              </span>
                              {sale.articleLink && (
                                <a
                                  href={sale.articleLink}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-slate-400 hover:text-sky-500"
                                  title="View Article Link"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 mt-1">
                              <span className="px-2 py-0.2 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                {sale.siteName}
                              </span>
                              <span
                                className={`px-1.5 py-0.2 rounded text-[9px] font-bold ${isNutra
                                  ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/40"
                                  : "bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/40"
                                  }`}
                              >
                                {sale.categoryName}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* Sale Type */}
                        <td className="py-3.5 px-3 text-center whitespace-nowrap">
                          {renderSaleTypeBadge(sale.saleType)}
                        </td>

                        {/* Beneficiaries Breakdown */}
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <div className="space-y-0.5 text-[10px]">
                            <div className="flex items-center gap-1">
                              <span className="text-slate-400 font-bold w-10">Writer:</span>
                              <span className="font-semibold text-slate-700 dark:text-slate-200">
                                {sale.writerName}
                              </span>
                              {sale.writerLeftCompany ? (
                                <span
                                  className="ml-auto inline-flex items-center gap-0.5 px-1 py-0.2 rounded text-[9px] font-bold bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800"
                                  title={`Writer left company - Rs. ${(sale.writerTransferredToParty || 0).toFixed(2)} commission transferred to Party Fund`}
                                >
                                  Left → Party
                                </span>
                              ) : (
                                <span className="font-bold text-emerald-600 dark:text-emerald-400 ml-auto">
                                  Rs. {sale.writerAmount.toFixed(2)}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1">
                              <span className="text-slate-400 font-bold w-14" title="Linker who added affiliate links">Linker:</span>
                              <span className="font-semibold text-slate-700 dark:text-slate-200">
                                {sale.linkerName}
                              </span>
                              <span className="font-bold text-sky-600 dark:text-sky-400 ml-auto">
                                Rs. {sale.linkerAmount.toFixed(2)}
                              </span>
                            </div>
                            {sale.teamLeadName && (
                              <div className="flex items-center gap-1">
                                <span className="text-slate-400 font-bold w-14">TL:</span>
                                <span className="font-semibold text-slate-700 dark:text-slate-200">
                                  {sale.teamLeadName}
                                </span>
                                <span className="font-bold text-indigo-600 dark:text-indigo-400 ml-auto">
                                  Rs. {sale.tlAmount.toFixed(2)}
                                </span>
                              </div>
                            )}
                          </div>
                        </td>

                        {/* Bonus Pool */}
                        <td className="py-3.5 px-3 text-center whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-black bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/40 shadow-2xs">
                            <Gift className="w-3 h-3 text-amber-500" />
                            <span>Rs. {sale.bonusAmount.toFixed(2)}</span>
                          </span>
                        </td>

                        {/* SEO Pool */}
                        <td className="py-3.5 px-3 text-center whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-black bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800/40 shadow-2xs">
                            <TrendingUp className="w-3 h-3 text-teal-500" />
                            <span>Rs. {sale.seoAmount.toFixed(2)}</span>
                          </span>
                        </td>

                        {/* Party Fund */}
                        <td className="py-3.5 px-3 text-center whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-black border shadow-2xs ${sale.writerLeftCompany
                              ? "bg-rose-100 dark:bg-rose-950/80 text-rose-800 dark:text-rose-200 border-rose-300 dark:border-rose-700"
                              : "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/40"
                              }`}
                            title={
                              sale.writerLeftCompany
                                ? `Includes +Rs. ${(sale.writerTransferredToParty || 0).toFixed(2)} from departed writer`
                                : undefined
                            }
                          >
                            <PartyPopper className="w-3 h-3 text-rose-500" />
                            <span>Rs. {sale.partyAmount.toFixed(2)}</span>
                            {sale.writerLeftCompany && (
                              <span className="text-[9px] px-1 py-0.2 rounded bg-white/70 dark:bg-slate-900/70 font-bold">
                                +Writer
                              </span>
                            )}
                          </span>
                        </td>

                        {/* Total Commission */}
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="font-black text-sm text-[#4A4A4A] dark:text-white">
                            Rs. {sale.amount.toFixed(2)}
                          </div>
                          {sale.notes && (
                            <div className="text-[10px] text-slate-400 truncate max-w-[140px] ml-auto">
                              {sale.notes}
                            </div>
                          )}
                        </td>

                        {/* Payment Status (Clickable Toggle for Super Admin, badge for Guest) */}
                        <td className="py-3.5 px-3 text-center whitespace-nowrap">
                          {isSuperAdmin ? (
                            <button
                              onClick={() => handleTogglePaymentStatus(sale.id, sale.paymentStatus)}
                              disabled={updatingSaleId === sale.id}
                              className={`px-2.5 py-1 rounded-xl text-[10px] font-extrabold border transition cursor-pointer shadow-2xs ${sale.paymentStatus === "PAID"
                                ? "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 text-emerald-700 dark:text-emerald-300 hover:bg-amber-50 hover:text-amber-700"
                                : "bg-amber-50 dark:bg-amber-950/60 border-amber-300 text-amber-700 dark:text-amber-300 hover:bg-emerald-50 hover:text-emerald-700"
                                }`}
                              title="Click to toggle Paid / Pending"
                            >
                              {sale.paymentStatus === "PAID" ? (
                                <span className="inline-flex items-center gap-1"><Check className="w-2.5 h-2.5" /> Paid</span>
                              ) : (
                                <span className="inline-flex items-center gap-1"><Clock className="w-2.5 h-2.5" /> Pending</span>
                              )}
                            </button>
                          ) : (
                            <span
                              className={`px-2.5 py-1 rounded-xl text-[10px] font-extrabold border shadow-2xs inline-flex items-center gap-1 ${sale.paymentStatus === "PAID"
                                ? "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 text-emerald-700 dark:text-emerald-300"
                                : "bg-amber-50 dark:bg-amber-950/60 border-amber-300 text-amber-700 dark:text-amber-300"
                                }`}
                            >
                              {sale.paymentStatus === "PAID" ? (
                                <span className="inline-flex items-center gap-1"><Check className="w-2.5 h-2.5" /> Paid</span>
                              ) : (
                                <span className="inline-flex items-center gap-1"><Clock className="w-2.5 h-2.5" /> Pending</span>
                              )}
                            </span>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              onClick={() => setDetailsSale(sale)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-[#6D8196] hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                              title="View Full Breakdown"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            {isSuperAdmin && (
                              <>
                                <button
                                  onClick={() => handleOpenEditSale(sale)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/60 transition cursor-pointer"
                                  title="Edit Commission Amounts, Status & Type"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() =>
                                    handleDeleteSale(
                                      sale.id,
                                      `${formatSaleTypeLabel(sale.saleType)} for ${sale.productName}`
                                    )
                                  }
                                  disabled={deletingSaleId === sale.id}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/60 disabled:opacity-40 transition cursor-pointer"
                                  title="Delete Sale Record"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* ─── MAIN VIEW 2: BY PRODUCTS VIEW ─────────────────────────── */
        <div className="bg-white dark:bg-slate-900 border border-[#CBCBCB]/60 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm text-[#4A4A4A] dark:text-white">
                Products Commission Overview ({productTotalCount})
              </span>
              <span className="text-xs text-slate-400">
                • Showing 1st sales, resales, paid & unpaid commissions
              </span>
            </div>
            {isSuperAdmin && (
              <button
                onClick={() => handleOpenRecordSale(null)}
                className="px-3 py-1.5 rounded-xl bg-[#6D8196] hover:bg-[#5A6D81] text-white text-xs font-bold transition flex items-center gap-1 shadow-2xs cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Record Sale</span>
              </button>
            )}
          </div>

          <div className="overflow-x-auto scroll-smooth">
            <table className="w-full text-left text-xs min-w-[1050px]">
              <thead className="bg-[#FAF9F5] dark:bg-slate-850/80 border-b border-[#CBCBCB]/50 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-[#737373] dark:text-slate-400">
                <tr>
                  <th className="py-3.5 px-4">Product & Site</th>
                  <th className="py-3.5 px-3">Affiliate Network</th>
                  <th className="py-3.5 px-3">Affiliate Owner</th>
                  <th className="py-3.5 px-3">Linker</th>
                  <th className="py-3.5 px-3">Writer</th>
                  <th className="py-3.5 px-3 text-center">1st Sale</th>
                  <th className="py-3.5 px-3 text-center">Resale</th>
                  <th className="py-3.5 px-3 text-center">Payment Status</th>
                  <th className="py-3.5 px-3">Date</th>
                  <th className="py-3.5 px-4 text-right">Commission (Rs.)</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {products.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-12 text-center text-slate-400">
                      <p className="text-sm font-semibold">No products found for the selected criteria</p>
                      <p className="text-xs mt-1">Try changing the site tab or clearing active filters</p>
                    </td>
                  </tr>
                ) : (
                  products.map((prod) => {
                    const hasSales = prod.totalSalesCount > 0;
                    const isNutra = prod.categoryKey === "NUTRA";
                    const isRowUnassigned = Boolean(
                      prod.isUnassigned ||
                      !prod.writerId ||
                      prod.writerName.trim().toLowerCase() === "unassigned" ||
                      prod.writerName.trim().toLowerCase() === "n/a"
                    );

                    return (
                      <tr
                        key={prod.id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition group"
                      >
                        {/* Product Name & Site */}
                        <td className="py-3.5 px-4">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-extrabold text-slate-900 dark:text-white truncate max-w-[220px]">
                                {prod.name}
                              </span>
                              {prod.articleLink && (
                                <a
                                  href={prod.articleLink}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-slate-400 hover:text-sky-500"
                                  title="View Article Link"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </div>
                            <div className="flex items-center gap-2 mt-1">
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                {prod.siteName}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold flex items-center gap-1 ${isNutra
                                  ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/40"
                                  : "bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/40"
                                  }`}
                              >
                                {isNutra ? (
                                  <Pill className="w-2.5 h-2.5 text-emerald-500" />
                                ) : (
                                  <ShoppingBag className="w-2.5 h-2.5 text-blue-500" />
                                )}
                                <span>{prod.categoryName}</span>
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* Affiliate Network */}
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          {prod.affiliateName ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200/80 dark:border-blue-800/60 text-blue-700 dark:text-blue-300 font-bold text-[11px]">
                              {prod.affiliateName}
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-400 italic">-</span>
                          )}
                        </td>

                        {/* Affiliate Owner */}
                        <td className="py-3.5 px-3">
                          {prod.affiliateOwner ? (
                            <div className="flex flex-wrap gap-1 max-w-[200px]">
                              {prod.affiliateOwner
                                .split(",")
                                .map((o) => o.trim())
                                .filter(Boolean)
                                .map((ownerLabel) => (
                                  <span
                                    key={ownerLabel}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200/80 dark:border-indigo-800/60 text-indigo-700 dark:text-indigo-300 font-bold text-[11px]"
                                  >
                                    {ownerLabel}
                                  </span>
                                ))}
                            </div>
                          ) : prod.affiliateName ? (
                            <span className="text-[11px] text-slate-400 italic">No Owner</span>
                          ) : (
                            <span className="text-[11px] text-slate-400 italic">-</span>
                          )}
                        </td>

                        {/* Linker Name */}
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <div className="w-6 h-6 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                              <Link2 className="w-3 h-3" />
                            </div>
                            <span className="font-semibold text-slate-700 dark:text-slate-200 text-xs">
                              {prod.linkerName}
                            </span>
                          </div>
                        </td>

                        {/* Writer Name */}
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <div className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${isRowUnassigned
                                ? "bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400"
                                : "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400"
                              }`}>
                              <PenTool className="w-3 h-3" />
                            </div>
                            <div className="min-w-0">
                              <span className={`font-semibold text-xs block ${isRowUnassigned
                                  ? "text-amber-600 dark:text-amber-400 italic"
                                  : "text-slate-700 dark:text-slate-200"
                                }`}>
                                {prod.writerName}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                {isRowUnassigned ? "Unassigned" : prod.articleStatus}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* 1st Sale Count: Decrease (-) & Increase (+) */}
                        <td className="py-3.5 px-3 text-center whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {isSuperAdmin && (
                              <button
                                type="button"
                                onClick={() => handleAdjustSaleCount(prod, "FIRST_SALE", -1)}
                                disabled={prod.firstSalesCount <= 0 || adjustingProductId === prod.id}
                                className={`p-1 rounded-lg transition ${prod.firstSalesCount <= 0 || adjustingProductId === prod.id
                                    ? "opacity-30 cursor-not-allowed text-slate-400"
                                    : "hover:bg-rose-50 dark:hover:bg-rose-950 text-slate-400 hover:text-rose-600 cursor-pointer"
                                  }`}
                                title={
                                  prod.firstSalesCount <= 0
                                    ? "No 1st Sale recorded to remove"
                                    : "Decrease 1st Sale count (remove latest 1st Sale)"
                                }
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-black ${prod.firstSalesCount > 0
                                ? "bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300"
                                : "bg-slate-100 dark:bg-slate-800 text-slate-400"
                                }`}
                            >
                              {prod.firstSalesCount}
                            </span>
                            {isSuperAdmin && (
                              <button
                                type="button"
                                onClick={() => handleAdjustSaleCount(prod, "FIRST_SALE", 1)}
                                disabled={isRowUnassigned || adjustingProductId === prod.id}
                                className={`p-1 rounded-lg transition ${isRowUnassigned || adjustingProductId === prod.id
                                    ? "opacity-30 cursor-not-allowed text-slate-400"
                                    : "hover:bg-emerald-50 dark:hover:bg-emerald-950 text-slate-400 hover:text-emerald-600 cursor-pointer"
                                  }`}
                                title={
                                  isRowUnassigned
                                    ? "Assign this article to a user before recording commission"
                                    : "Increase / Log 1st Sale"
                                }
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>

                        {/* Resale Count: Decrease (-) & Increase (+) */}
                        <td className="py-3.5 px-3 text-center whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {isSuperAdmin && (
                              <button
                                type="button"
                                onClick={() => handleAdjustSaleCount(prod, "RESALE", -1)}
                                disabled={prod.resalesCount <= 0 || adjustingProductId === prod.id}
                                className={`p-1 rounded-lg transition ${prod.resalesCount <= 0 || adjustingProductId === prod.id
                                    ? "opacity-30 cursor-not-allowed text-slate-400"
                                    : "hover:bg-rose-50 dark:hover:bg-rose-950 text-slate-400 hover:text-rose-600 cursor-pointer"
                                  }`}
                                title={
                                  prod.resalesCount <= 0
                                    ? "No Resale recorded to remove"
                                    : "Decrease Resale count (remove latest Resale)"
                                }
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-black ${prod.resalesCount > 0
                                ? "bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300"
                                : "bg-slate-100 dark:bg-slate-800 text-slate-400"
                                }`}
                            >
                              {prod.resalesCount}
                            </span>
                            {isSuperAdmin && (
                              <button
                                type="button"
                                onClick={() => handleAdjustSaleCount(prod, "RESALE", 1)}
                                disabled={isRowUnassigned || adjustingProductId === prod.id}
                                className={`p-1 rounded-lg transition ${isRowUnassigned || adjustingProductId === prod.id
                                    ? "opacity-30 cursor-not-allowed text-slate-400"
                                    : "hover:bg-blue-50 dark:hover:bg-blue-950 text-slate-400 hover:text-blue-600 cursor-pointer"
                                  }`}
                                title={
                                  isRowUnassigned
                                    ? "Assign this article to a user before recording commission"
                                    : "Increase / Log Resale"
                                }
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>

                        {/* Payment Status (Clickable Toggle for Super Admin) */}
                        <td className="py-3.5 px-3 text-center whitespace-nowrap">
                          {hasSales && isSuperAdmin ? (
                            <button
                              type="button"
                              disabled={adjustingProductId === prod.id}
                              onClick={() =>
                                handleSetProductPaymentStatus(
                                  prod,
                                  prod.overallPaymentStatus === "PAID" ? "PENDING" : "PAID"
                                )
                              }
                              title={
                                prod.overallPaymentStatus === "PAID"
                                  ? "Click to change all sales back to Pending/Unpaid"
                                  : "Click to mark all sales Paid"
                              }
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border transition cursor-pointer disabled:opacity-50 ${prod.overallPaymentStatus === "PAID"
                                  ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/40 hover:bg-amber-50 hover:text-amber-700 hover:border-amber-300"
                                  : prod.overallPaymentStatus === "PARTIAL"
                                    ? "bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/40 hover:bg-emerald-100 hover:text-emerald-700"
                                    : "bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/40 hover:bg-emerald-100 hover:text-emerald-700"
                                }`}
                            >
                              {prod.overallPaymentStatus === "PAID" ? (
                                <>
                                  <Check className="w-3 h-3" />
                                  <span>Paid</span>
                                </>
                              ) : prod.overallPaymentStatus === "PARTIAL" ? (
                                <>
                                  <Clock className="w-3 h-3" />
                                  <span>Partial</span>
                                </>
                              ) : (
                                <>
                                  <Clock className="w-3 h-3" />
                                  <span>Unpaid</span>
                                </>
                              )}
                            </button>
                          ) : prod.overallPaymentStatus === "PAID" ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/40">
                              <Check className="w-3 h-3" />
                              <span>Paid</span>
                            </span>
                          ) : prod.overallPaymentStatus === "PARTIAL" ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/40">
                              <Clock className="w-3 h-3" />
                              <span>Partial</span>
                            </span>
                          ) : prod.overallPaymentStatus === "PENDING" ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/40">
                              <Clock className="w-3 h-3" />
                              <span>Unpaid</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-400">
                              No Sales
                            </span>
                          )}
                        </td>

                        {/* Date */}
                        <td className="py-3.5 px-3 whitespace-nowrap text-slate-500 dark:text-slate-400 text-[11px]">
                          {dateCalendarMode !== "NP" && (
                            <div>{formatDualDateShort(prod.latestDate).ad}</div>
                          )}
                          {dateCalendarMode !== "ENG" && formatDualDateShort(prod.latestDate).bs && (
                            <div className={dateCalendarMode === "NP" ? "" : "text-[10px] text-slate-400 dark:text-slate-500"}>
                              {formatDualDateShort(prod.latestDate).bs}
                            </div>
                          )}
                        </td>

                        {/* Commission Amount: Total, Paid & Unpaid */}
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="font-black text-sm text-[#4A4A4A] dark:text-white">
                            Rs. {prod.totalCommissionAmount.toFixed(2)}
                          </div>
                          {hasSales ? (
                            <div className="space-y-0.5 mt-1">
                              <div className="flex items-center justify-end gap-1.5">
                                <span
                                  className={`inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-bold ${prod.paidCommissionAmount > 0
                                    ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/40"
                                    : "bg-slate-100 dark:bg-slate-800 text-slate-400"
                                    }`}
                                >
                                  Paid: Rs. {prod.paidCommissionAmount.toFixed(2)}
                                </span>
                                <span
                                  className={`inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-bold ${prod.pendingCommissionAmount > 0
                                    ? "bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800/40"
                                    : "bg-slate-100 dark:bg-slate-800 text-slate-400"
                                    }`}
                                >
                                  Unpaid: Rs. {prod.pendingCommissionAmount.toFixed(2)}
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-400">
                                {prod.totalSalesCount} total sales ({prod.firstSalesCount} 1st | {prod.resalesCount} re)
                              </div>
                            </div>
                          ) : (
                            <div className="text-[10px] mt-0.5">
                              {isRowUnassigned ? (
                                <span className="text-amber-600 dark:text-amber-400 font-medium">
                                  Unassigned - Commission blocked
                                </span>
                              ) : (
                                <span className="text-slate-400">
                                  1st: Rs.{prod.rates.firstSaleTotal} | Re: Rs.{prod.rates.resaleTotal}
                                </span>
                              )}
                            </div>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            {isSuperAdmin && (
                              <button
                                onClick={() => handleOpenRecordSale(prod)}
                                disabled={isRowUnassigned}
                                className={`px-2.5 py-1 rounded-xl text-[11px] font-bold shadow-2xs transition flex items-center gap-1 ${isRowUnassigned
                                    ? "bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed opacity-60"
                                    : "bg-[#6D8196] hover:bg-[#5A6D81] text-white cursor-pointer"
                                  }`}
                                title={
                                  isRowUnassigned
                                    ? "Assign this article to a user before recording commission"
                                    : "Record Sale"
                                }
                              >
                                <Plus className="w-3 h-3" />
                                <span>Sale</span>
                              </button>
                            )}

                            {isSuperAdmin && prod.pendingCommissionAmount > 0 && (
                              <button
                                onClick={() => {
                                  setPayoutProduct(prod);
                                  setPayoutRoles(["WRITER", "LINKER", "TEAM_LEAD"]);
                                }}
                                className="px-2.5 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shadow-2xs transition flex items-center gap-1 cursor-pointer"
                                title="Process product commission payout"
                              >
                                <Coins className="w-3 h-3" />
                                <span>Payout</span>
                              </button>
                            )}

                            {hasSales && (
                              <button
                                onClick={() => setHistoryProduct(prod)}
                                className="px-2 py-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#FAF9F5] dark:bg-slate-800 hover:bg-slate-100 text-slate-600 dark:text-slate-300 text-[11px] font-bold transition shadow-2xs cursor-pointer"
                                title="View Sales History"
                              >
                                History ({prod.totalSalesCount})
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {productTotalPages > 1 && (
            <div className="px-4 py-3.5 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 bg-[#FAF9F5]/60 dark:bg-slate-900/60 text-xs">
              <span className="text-slate-500 dark:text-slate-400 font-semibold">
                Showing {Math.min((productPage - 1) * productLimit + 1, productTotalCount)}–
                {Math.min(productPage * productLimit, productTotalCount)} of {productTotalCount} products
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={productPage <= 1 || refreshing}
                  onClick={() => setProductPage((prev) => Math.max(1, prev - 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Prev
                </button>
                <span className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-extrabold text-slate-700 dark:text-slate-200">
                  Page {productPage} / {productTotalPages}
                </span>
                <button
                  type="button"
                  disabled={productPage >= productTotalPages || refreshing}
                  onClick={() => setProductPage((prev) => Math.min(productTotalPages, prev + 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer"
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ─── MODAL: RECORD COMMISSION SALE ───────────────────────────── */}
      <CommissionTestModal
        open={isTestCalcOpen}
        onClose={() => setIsTestCalcOpen(false)}
        productOptions={productSelectOptions}
        onSearchChange={handleRecordSaleProductSearch}
        searchLoading={loadingRecordSaleOptions}
      />

      {isRecordSaleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-7 max-w-xl sm:max-w-2xl w-full shadow-2xl space-y-5 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-base sm:text-lg font-black text-[#4A4A4A] dark:text-white">
                  Record Commission Sale
                </h3>
                <p className="text-xs text-[#737373] dark:text-slate-400 mt-0.5">
                  Allocate Writer, Linker, TL, Bonus Pool, SEO Pool & Party Fund
                </p>
              </div>
              <button
                onClick={() => setIsRecordSaleModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitSale} className="space-y-4 text-xs">
              {/* Product Selector (if not pre-selected) */}
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                  Select Product
                </label>
                <CustomSelect
                  value={modalProductId}
                  onChange={(val) => {
                    setModalProductId(val);
                    const found = allSelectableProducts.find((p) => String(p.id) === String(val));
                    setSelectedProductForSale(found || null);
                    setModalWriterLeftCompany(Boolean(found?.writerHasLeft));
                    const foundHasFirst = (found?.firstSalesCount || 0) >= 1;
                    setModalRedirectBaseType(foundHasFirst ? "RESALE" : "FIRST_SALE");
                    if (modalSaleType !== "REDIRECT" && foundHasFirst) {
                      setModalSaleType("RESALE");
                    }
                  }}
                  options={productSelectOptions}
                  placeholder={
                    loadingRecordSaleOptions && productSelectOptions.length === 0
                      ? "Loading assigned products..."
                      : "Select an assigned product..."
                  }
                  searchable={true}
                  searchPlaceholder="Search product, site, writer, linker, or affiliate..."
                  onSearchChange={handleRecordSaleProductSearch}
                  searchLoading={loadingRecordSaleOptions}
                  maxVisibleOptions={200}
                  className="w-full"
                  triggerClassName="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF9F5] dark:bg-slate-850 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-white font-semibold focus:outline-none hover:border-[#6D8196] shadow-2xs"
                />
              </div>

              {/* Warning if unassigned */}
              {modalSaleType === "REDIRECT" ? (
                selectedProductForSale &&
                (!selectedProductForSale.linkerName ||
                  selectedProductForSale.linkerName.trim().toLowerCase() === "unassigned") && (
                  <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800/80 flex items-start gap-2.5 animate-in fade-in">
                    <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <p className="text-xs font-bold text-rose-900 dark:text-rose-200">
                        Linker Required for Redirect Sale
                      </p>
                      <p className="text-[11px] text-rose-700 dark:text-rose-300 font-medium leading-relaxed">
                        A linker must be assigned to this product or its affiliate links to record a redirect sale.
                      </p>
                    </div>
                  </div>
                )
              ) : (
                selectedProductForSale &&
                (selectedProductForSale.isUnassigned ||
                  !selectedProductForSale.writerId ||
                  selectedProductForSale.writerName?.trim().toLowerCase() === "unassigned" ||
                  selectedProductForSale.writerName?.trim().toLowerCase() === "n/a") && (
                  <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800/80 flex items-start gap-2.5 animate-in fade-in">
                    <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                        Cannot Record Commission (Unassigned Article)
                      </p>
                      <p className="text-[11px] text-amber-700 dark:text-amber-300 font-medium leading-relaxed">
                        Commission cannot be recorded or calculated for an unassigned article. Assign this article to a user before recording commission.
                      </p>
                    </div>
                  </div>
                )
              )}

              {/* Sale Type Selector: 1st Sale vs Resale vs Redirect Sale */}
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                  Sale Type
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={!isSuperAdmin && (selectedProductForSale?.firstSalesCount || 0) >= 1}
                    onClick={() => setModalSaleType("FIRST_SALE")}
                    className={`py-2 px-3 rounded-xl font-bold flex items-center justify-center gap-1.5 border transition ${!isSuperAdmin && (selectedProductForSale?.firstSalesCount || 0) >= 1
                        ? "opacity-40 cursor-not-allowed bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400"
                        : modalSaleType === "FIRST_SALE"
                          ? "bg-blue-50 dark:bg-blue-950/60 border-blue-500 text-blue-700 dark:text-blue-300 shadow-2xs cursor-pointer font-extrabold"
                          : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 cursor-pointer"
                      }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-blue-500" />
                    <span>1st Sale</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setModalSaleType("RESALE")}
                    className={`py-2 px-3 rounded-xl font-bold flex items-center justify-center gap-1.5 border transition cursor-pointer ${modalSaleType === "RESALE"
                        ? "bg-purple-50 dark:bg-purple-950/60 border-purple-500 text-purple-700 dark:text-purple-300 shadow-2xs font-extrabold"
                        : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50"
                      }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-purple-500" />
                    <span>Resale</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setModalSaleType("REDIRECT")}
                    className={`py-2 px-3 rounded-xl font-bold flex items-center justify-center gap-1.5 border transition cursor-pointer ${modalSaleType === "REDIRECT"
                        ? "bg-amber-50 dark:bg-amber-950/60 border-amber-500 text-amber-700 dark:text-amber-300 shadow-2xs font-extrabold"
                        : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50"
                      }`}
                  >
                    <Share2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span>Redirect Sale</span>
                  </button>
                </div>

                {modalSaleType === "REDIRECT" ? (
                  <div className="mt-2.5 space-y-2">
                    <div>
                      <label className="block text-[10px] font-extrabold text-amber-800 dark:text-amber-300 uppercase tracking-wider mb-1">
                        Redirect Base Type (1st Sale vs Resale)
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={!isSuperAdmin && (selectedProductForSale?.firstSalesCount || 0) >= 1}
                          onClick={() => setModalRedirectBaseType("FIRST_SALE")}
                          className={`py-2 px-3 rounded-xl font-bold flex items-center justify-center gap-1.5 border text-xs transition ${!isSuperAdmin && (selectedProductForSale?.firstSalesCount || 0) >= 1
                              ? "opacity-40 cursor-not-allowed bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400"
                              : modalRedirectBaseType === "FIRST_SALE"
                                ? "bg-blue-50 dark:bg-blue-950/60 border-blue-500 text-blue-700 dark:text-blue-300 shadow-2xs cursor-pointer font-extrabold"
                                : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 cursor-pointer"
                            }`}
                        >
                          <span className="w-2 h-2 rounded-full bg-blue-500" />
                          <span>Redirect · 1st Sale</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setModalRedirectBaseType("RESALE")}
                          className={`py-2 px-3 rounded-xl font-bold flex items-center justify-center gap-1.5 border text-xs transition cursor-pointer ${modalRedirectBaseType === "RESALE"
                              ? "bg-purple-50 dark:bg-purple-950/60 border-purple-500 text-purple-700 dark:text-purple-300 shadow-2xs font-extrabold"
                              : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50"
                            }`}
                        >
                          <span className="w-2 h-2 rounded-full bg-purple-500" />
                          <span>Redirect · Resale</span>
                        </button>
                      </div>
                      {(selectedProductForSale?.firstSalesCount || 0) >= 1 && (
                        <p className="text-[10px] text-amber-700 dark:text-amber-300 font-medium mt-1 flex items-center gap-1">
                          <AlertCircle className="w-3 h-3 shrink-0" />
                          <span>
                            {isSuperAdmin
                              ? "Product already has a 1st sale (Super Admin override enabled if logging another 1st Sale)."
                              : "1st sale is already recorded for this product; this redirect sale will use Resale rates."}
                          </span>
                        </p>
                      )}
                    </div>

                    <div className="p-3 rounded-2xl bg-amber-50/80 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 flex items-start gap-2.5">
                      <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <div className="text-[11px] leading-relaxed">
                        <p className="font-extrabold text-amber-900 dark:text-amber-200">
                          ⚡ Redirect ({modalRedirectBaseType === "RESALE" ? "Resale" : "1st Sale"}): Linker receives +50% Bonus
                        </p>
                        <p className="text-amber-700 dark:text-amber-300 font-medium">
                          The Linker receives their {modalRedirectBaseType === "RESALE" ? "Resale" : "1st Sale"} commission plus a 50% extra bonus. Writer, Team Lead, SEO Pool, and Bonus Pool receive normal {modalRedirectBaseType === "RESALE" ? "Resale" : "1st Sale"} commissions.
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (selectedProductForSale?.firstSalesCount || 0) >= 1 ? (
                  <p className="text-[10px] text-zinc-600 dark:text-zinc-400 font-medium mt-1.5 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3 shrink-0" />
                    <span>
                      {isSuperAdmin
                        ? `Product already has ${selectedProductForSale?.firstSalesCount} 1st Sale(s). Super Admin can still record another 1st Sale or log as Resale.`
                        : "1st sale is already recorded for this product. Additional standard sales are classified as Resales."}
                    </span>
                  </p>
                ) : null}
              </div>

              {/* Rate & Pool Preview */}
              {selectedProductForSale &&
                (modalSaleType === "REDIRECT" ||
                  (!selectedProductForSale.isUnassigned &&
                    selectedProductForSale.writerId &&
                    selectedProductForSale.writerName?.trim().toLowerCase() !== "unassigned" &&
                    selectedProductForSale.writerName?.trim().toLowerCase() !== "n/a")) &&
                (() => {
                  const isRedirect = modalSaleType === "REDIRECT";
                  const isAlreadyFirstSold = !isSuperAdmin && (selectedProductForSale.firstSalesCount || 0) >= 1;
                  const effectivePreviewBase = isRedirect
                    ? (isAlreadyFirstSold ? "RESALE" : modalRedirectBaseType)
                    : modalSaleType;
                  const brk =
                    effectivePreviewBase === "FIRST_SALE"
                      ? selectedProductForSale.rates.firstSaleBreakdown
                      : selectedProductForSale.rates.resaleBreakdown;
                  const baseLinker = Number(brk?.linker ?? 0);
                  const redirectBonus = parseFloat((baseLinker * 0.5).toFixed(2));
                  const redirectLinker = parseFloat((baseLinker * 1.5).toFixed(2));
                  const normalTotal =
                    effectivePreviewBase === "FIRST_SALE"
                      ? selectedProductForSale.rates.firstSaleTotal
                      : selectedProductForSale.rates.resaleTotal;
                  const totalCommissionAmount = isRedirect
                    ? parseFloat((normalTotal + redirectBonus).toFixed(2))
                    : normalTotal;

                  return (
                    <div className="p-3.5 sm:p-4 rounded-2xl bg-[#FAF9F5] dark:bg-slate-850 border border-slate-200 dark:border-slate-800 space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                            Total Commission ({selectedProductForSale.categoryKey}
                            {selectedProductForSale.enforcedBySite ? " · Site Rule" : ""}):
                          </span>
                          {isRedirect && (
                            <span className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold">
                              Base Rs. {normalTotal.toFixed(2)} + Linker 50% bonus Rs. {redirectBonus.toFixed(2)}
                            </span>
                          )}
                        </div>
                        <span className="text-base font-black text-emerald-600 dark:text-emerald-400">
                          Rs. {totalCommissionAmount.toFixed(2)}
                        </span>
                      </div>

                      {/* Writer Box */}
                      <div
                        className={`p-2.5 rounded-xl border space-y-1.5 transition-all ${modalWriterLeftCompany
                            ? "bg-rose-50/70 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900/60"
                            : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700"
                          }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-[10px] font-bold text-slate-400 uppercase">Writer:</span>
                            <span className="font-extrabold text-slate-800 dark:text-white truncate text-xs">
                              {selectedProductForSale.writerName || "Unassigned"}
                            </span>
                            {modalWriterLeftCompany && (
                              <span className="px-1.5 py-0.2 rounded text-[9px] font-extrabold bg-rose-100 dark:bg-rose-900/80 text-rose-700 dark:text-rose-300 shrink-0">
                                Left Company
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                              Rs. {Number(brk?.writer ?? 0).toFixed(2)}
                            </span>
                            <label className="flex items-center gap-1.5 cursor-pointer select-none text-[11px] font-bold text-slate-700 dark:text-slate-300 shrink-0">
                              <input
                                type="checkbox"
                                checked={modalWriterLeftCompany}
                                onChange={(e) => setModalWriterLeftCompany(e.target.checked)}
                                className="w-3.5 h-3.5 text-rose-600 rounded border-slate-300 focus:ring-rose-500 cursor-pointer"
                              />
                              <span>Left Company</span>
                            </label>
                          </div>
                        </div>

                        {modalWriterLeftCompany && (
                          <p className="text-[11px] text-zinc-700 dark:text-zinc-300 font-medium leading-tight">
                            Writer commission will be transferred directly to the <strong>Office Party Fund</strong>.
                          </p>
                        )}
                      </div>

                      {/* Linker Box */}
                      <div
                        className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 transition-all ${isRedirect
                            ? "bg-amber-50/70 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 shadow-2xs"
                            : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700"
                          }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-[10px] font-bold text-slate-400 uppercase">Linker:</span>
                          <span className="font-extrabold text-slate-800 dark:text-white truncate text-xs">
                            {selectedProductForSale.linkerName || "Unassigned"}
                          </span>
                          {isRedirect && (
                            <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-amber-200 dark:bg-amber-900 text-amber-800 dark:text-amber-200 shrink-0 border border-amber-300 dark:border-amber-700">
                              +50% Extra Redirect Bonus
                            </span>
                          )}
                        </div>
                        <span className={`text-xs font-black ${isRedirect ? "text-amber-700 dark:text-amber-300" : "text-sky-600 dark:text-sky-400"}`}>
                          Rs. {isRedirect ? redirectLinker.toFixed(2) : Number(brk?.linker ?? 0).toFixed(2)}
                        </span>
                      </div>

                      {/* Fund Distribution Breakdown (All 6 Pools) */}
                      {brk && (
                        <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-6 gap-2 pt-2 border-t border-slate-200/60 dark:border-slate-800 text-[10px]">
                          <div className={`p-2 rounded-xl border text-center transition ${isRedirect ? "bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700 shadow-2xs" : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700"}`}>
                            <span className="text-slate-400 block font-semibold truncate">Link / PR</span>
                            <span className={`font-extrabold ${isRedirect ? "text-amber-700 dark:text-amber-300 font-black" : "text-sky-600 dark:text-sky-400"}`}>
                              Rs. {isRedirect ? redirectLinker.toFixed(2) : Number(brk.linker ?? 0).toFixed(2)}
                            </span>
                          </div>
                          <div className="bg-white dark:bg-slate-800 p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-center">
                            <span className="text-slate-400 block font-semibold truncate">Writer</span>
                            <span className={`font-extrabold ${modalWriterLeftCompany ? "text-slate-400" : "text-emerald-600 dark:text-emerald-400"}`}>
                              Rs. {modalWriterLeftCompany ? "0.00" : Number(brk.writer ?? 0).toFixed(2)}
                            </span>
                          </div>
                          <div className="bg-white dark:bg-slate-800 p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-center">
                            <span className="text-slate-400 block font-semibold truncate">Team Lead</span>
                            <span className="font-extrabold text-indigo-600 dark:text-indigo-400">
                              Rs. {Number(brk.tl ?? 0).toFixed(2)}
                            </span>
                          </div>
                          <div className="bg-white dark:bg-slate-800 p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-center">
                            <span className="text-slate-400 block font-semibold truncate">Bonus Pool</span>
                            <span className="font-extrabold text-amber-600 dark:text-amber-400">
                              Rs. {Number(brk.bonusPool ?? 0).toFixed(2)}
                            </span>
                          </div>
                          <div className="bg-white dark:bg-slate-800 p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-center">
                            <span className="text-slate-400 block font-semibold truncate">SEO Pool</span>
                            <span className="font-extrabold text-teal-600 dark:text-teal-400">
                              Rs. {Number(brk.seo ?? 0).toFixed(2)}
                            </span>
                          </div>
                          <div className={`p-2 rounded-xl border text-center ${modalWriterLeftCompany ? "bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-800" : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700"}`}>
                            <span className="text-slate-400 block font-semibold truncate">Party Fund</span>
                            <span className="font-extrabold text-rose-600 dark:text-rose-400">
                              Rs. {(Number(brk.partyFund ?? 0) + (modalWriterLeftCompany ? Number(brk.writer ?? 0) : 0)).toFixed(2)}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

              {/* Date of Sale */}
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Sale Date
                </label>
                <input
                  type="date"
                  value={modalSaleDate}
                  onChange={(e) => setModalSaleDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF9F5] dark:bg-slate-850 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#6D8196]/40 font-medium"
                  required
                />
              </div>

              {/* Payment Status */}
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Payment Status
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setModalPaymentStatus("PENDING")}
                    className={`flex-1 py-1.5 px-3 rounded-xl font-bold border transition cursor-pointer ${modalPaymentStatus === "PENDING"
                        ? "bg-amber-50 dark:bg-amber-950/60 border-amber-400 text-amber-700 dark:text-amber-300 shadow-2xs font-extrabold"
                        : "border-slate-200 dark:border-slate-800 text-slate-500"
                      }`}
                  >
                    Pending
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalPaymentStatus("PAID")}
                    className={`flex-1 py-1.5 px-3 rounded-xl font-bold border transition cursor-pointer ${modalPaymentStatus === "PAID"
                        ? "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-400 text-emerald-700 dark:text-emerald-300 shadow-2xs font-extrabold"
                        : "border-slate-200 dark:border-slate-800 text-slate-500"
                      }`}
                  >
                    Paid
                  </button>
                </div>
              </div>

              {/* Remarks / Notes */}
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Remarks / Order Notes (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Order #12345 or affiliate tracking ID"
                  value={modalNotes}
                  onChange={(e) => setModalNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF9F5] dark:bg-slate-850 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#6D8196]/40"
                />
              </div>

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsRecordSaleModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 font-bold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    submittingSale ||
                    (modalSaleType === "REDIRECT"
                      ? Boolean(
                        selectedProductForSale &&
                        (!selectedProductForSale.linkerName ||
                          selectedProductForSale.linkerName.trim().toLowerCase() === "unassigned")
                      )
                      : Boolean(
                        selectedProductForSale &&
                        (selectedProductForSale.isUnassigned ||
                          !selectedProductForSale.writerId ||
                          selectedProductForSale.writerName?.trim().toLowerCase() === "unassigned" ||
                          selectedProductForSale.writerName?.trim().toLowerCase() === "n/a")
                      ))
                  }
                  className={`px-5 py-2.5 rounded-xl font-bold transition shadow-xs flex items-center gap-1.5 cursor-pointer ${submittingSale ||
                      (modalSaleType === "REDIRECT"
                        ? selectedProductForSale &&
                        (!selectedProductForSale.linkerName ||
                          selectedProductForSale.linkerName.trim().toLowerCase() === "unassigned")
                        : selectedProductForSale &&
                        (selectedProductForSale.isUnassigned ||
                          !selectedProductForSale.writerId ||
                          selectedProductForSale.writerName?.trim().toLowerCase() === "unassigned" ||
                          selectedProductForSale.writerName?.trim().toLowerCase() === "n/a"))
                      ? "bg-slate-300 dark:bg-slate-700 text-slate-500 cursor-not-allowed"
                      : modalSaleType === "REDIRECT"
                        ? "bg-amber-600 hover:bg-amber-500 text-white"
                        : "bg-[#6D8196] hover:bg-[#5A6D81] text-white"
                    }`}
                >
                  {submittingSale ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Recording...</span>
                    </>
                  ) : (
                    <span>Confirm & Save</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── MODAL: FULL SALE BREAKDOWN & DETAILS ───────────────────── */}
      {detailsSale && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-6 max-w-lg w-full shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <div className="flex items-center gap-2">
                  <h3 title={detailsSale.id} className="text-base font-black text-[#4A4A4A] dark:text-white">
                    Sale {formatShortId(detailsSale.id)} Details
                  </h3>
                  {renderSaleTypeBadge(detailsSale.saleType, "sm")}
                </div>
                <p className="text-xs text-[#737373] dark:text-slate-400 mt-0.5">
                  {detailsSale.productName} ({detailsSale.siteName} • {detailsSale.categoryName})
                </p>
              </div>
              <button
                onClick={() => setDetailsSale(null)}
                className="p-1 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Total Amount Banner */}
            <div className="p-4 rounded-2xl bg-[#FAF9F5] dark:bg-slate-850 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold text-slate-400 uppercase">
                  Total Commission
                </span>
                <div className="text-2xl font-black text-slate-900 dark:text-white">
                  Rs. {detailsSale.amount.toFixed(2)}
                </div>
              </div>
              <div className="text-right">
                <span className="text-[11px] font-bold text-slate-400 uppercase block">
                  Status
                </span>
                <button
                  onClick={() =>
                    handleTogglePaymentStatus(detailsSale.id, detailsSale.paymentStatus)
                  }
                  className={`mt-1 px-3 py-1 rounded-xl text-xs font-black border transition cursor-pointer ${detailsSale.paymentStatus === "PAID"
                    ? "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 text-emerald-700 dark:text-emerald-300"
                    : "bg-amber-50 dark:bg-amber-950/60 border-amber-300 text-amber-700 dark:text-amber-300"
                    }`}
                >
                  {detailsSale.paymentStatus === "PAID" ? (
                    <span className="inline-flex items-center gap-1"><Check className="w-3 h-3" /> Paid</span>
                  ) : (
                    <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" /> Pending</span>
                  )}
                </button>
              </div>
            </div>

            {/* Beneficiaries breakdown */}
            <div>
              <h4 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                Team Member Allocations
              </h4>
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                    Writer: {detailsSale.writerName}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                      Rs. {detailsSale.writerAmount.toFixed(2)}
                    </span>
                    {isSuperAdmin && detailsSale.writerAmount > 0 && (
                      <button
                        type="button"
                        disabled={updatingSaleId === detailsSale.id}
                        onClick={() => handleToggleRolePaid(detailsSale, "WRITER")}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold border transition cursor-pointer ${detailsSale.writerPaid
                            ? "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 text-emerald-700 dark:text-emerald-300"
                            : "bg-amber-50 dark:bg-amber-950/60 border-amber-300 text-amber-700 dark:text-amber-300"
                          }`}
                        title="Click to toggle Writer Paid / Pending"
                      >
                        {detailsSale.writerPaid ? "Paid" : "Pending"}
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                    Linker: {detailsSale.linkerName}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-sky-600 dark:text-sky-400">
                      Rs. {detailsSale.linkerAmount.toFixed(2)}
                    </span>
                    {isSuperAdmin && detailsSale.linkerAmount > 0 && (
                      <button
                        type="button"
                        disabled={updatingSaleId === detailsSale.id}
                        onClick={() => handleToggleRolePaid(detailsSale, "LINKER")}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold border transition cursor-pointer ${detailsSale.linkerPaid
                            ? "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 text-emerald-700 dark:text-emerald-300"
                            : "bg-amber-50 dark:bg-amber-950/60 border-amber-300 text-amber-700 dark:text-amber-300"
                          }`}
                        title="Click to toggle Linker Paid / Pending"
                      >
                        {detailsSale.linkerPaid ? "Paid" : "Pending"}
                      </button>
                    )}
                  </div>
                </div>
                {detailsSale.teamLeadName && (
                  <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                    <span className="font-semibold text-slate-600 dark:text-slate-300">
                      Team Lead: {detailsSale.teamLeadName}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-indigo-600 dark:text-indigo-400">
                        Rs. {detailsSale.tlAmount.toFixed(2)}
                      </span>
                      {isSuperAdmin && detailsSale.tlAmount > 0 && (
                        <button
                          type="button"
                          disabled={updatingSaleId === detailsSale.id}
                          onClick={() => handleToggleRolePaid(detailsSale, "TEAM_LEAD")}
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold border transition cursor-pointer ${detailsSale.tlPaid
                              ? "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 text-emerald-700 dark:text-emerald-300"
                              : "bg-amber-50 dark:bg-amber-950/60 border-amber-300 text-amber-700 dark:text-amber-300"
                            }`}
                          title="Click to toggle Team Lead Paid / Pending"
                        >
                          {detailsSale.tlPaid ? "Paid" : "Pending"}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Company Pools breakdown */}
            <div>
              <h4 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                Company & Fund Allocations
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <div className="p-3 rounded-xl bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 text-center">
                  <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400 block uppercase">
                    Bonus Pool
                  </span>
                  <span className="text-base font-black text-amber-800 dark:text-amber-300 mt-0.5 block">
                    Rs. {detailsSale.bonusAmount.toFixed(2)}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-teal-50/60 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-900/40 text-center">
                  <span className="text-[10px] font-bold text-teal-700 dark:text-teal-400 block uppercase">
                    SEO Pool
                  </span>
                  <span className="text-base font-black text-teal-800 dark:text-teal-300 mt-0.5 block">
                    Rs. {detailsSale.seoAmount.toFixed(2)}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-rose-50/60 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/40 text-center">
                  <span className="text-[10px] font-bold text-rose-700 dark:text-rose-400 block uppercase">
                    Party Fund
                  </span>
                  <span className="text-base font-black text-rose-800 dark:text-rose-300 mt-0.5 block">
                    Rs. {detailsSale.partyAmount.toFixed(2)}
                  </span>
                  {detailsSale.writerLeftCompany && (
                    <span className="text-[9px] font-bold text-rose-600 dark:text-rose-400 block mt-0.5">
                      (+Rs. {(detailsSale.writerTransferredToParty || 0).toFixed(2)} from departed writer)
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Remarks / Date / Recorded By */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-400 space-y-1">
              <div>
                Date of Sale:{" "}
                <span className="text-slate-700 dark:text-slate-200 font-semibold">
                  {formatDualDateShort(detailsSale.saleDate).ad}
                  {formatDualDateShort(detailsSale.saleDate).bs
                    ? ` (${formatDualDateShort(detailsSale.saleDate).bs})`
                    : ""}
                </span>
              </div>
              {detailsSale.notes && (
                <div>
                  Remarks / Notes:{" "}
                  <span className="text-slate-700 dark:text-slate-200 font-semibold">
                    {detailsSale.notes}
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 pt-2">
              {isSuperAdmin ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenEditSale(detailsSale)}
                    className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit Paid &amp; Status</span>
                  </button>
                  <button
                    type="button"
                    disabled={deletingSaleId === detailsSale.id}
                    onClick={() =>
                      handleDeleteSale(
                        detailsSale.id,
                        `${formatSaleTypeLabel(detailsSale.saleType)} for ${detailsSale.productName}`
                      )
                    }
                    className="px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-xs font-bold transition inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              ) : <div />}
              <button
                onClick={() => setDetailsSale(null)}
                className="px-5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── MODAL: EDIT COMMISSION SALE (PAID, STATUS, TYPE & AMOUNTS) ─ */}
      {editingSale && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-6 max-w-xl w-full shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-base font-black text-[#4A4A4A] dark:text-white flex items-center gap-2">
                  <Pencil className="w-4 h-4 text-blue-600" />
                  <span>Edit Commission {formatShortId(editingSale.id)}</span>
                </h3>
                <p className="text-xs text-[#737373] dark:text-slate-400 mt-0.5">
                  {editingSale.productName} • {editingSale.siteName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingSale(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditedSale} className="space-y-4 text-xs">
              {/* Sale Classification */}
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                  Sale Classification
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {(
                    [
                      { value: "FIRST_SALE", label: "1st Sale" },
                      { value: "RESALE", label: "Resale" },
                      { value: "REDIRECT_FIRST_SALE", label: "Redirect · 1st" },
                      { value: "REDIRECT_RESALE", label: "Redirect · Resale" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setEditSaleType(opt.value)}
                      className={`py-2 px-2.5 rounded-xl font-bold border text-[11px] transition cursor-pointer ${editSaleType === opt.value
                          ? "bg-blue-50 dark:bg-blue-950/60 border-blue-500 text-blue-700 dark:text-blue-300 shadow-2xs"
                          : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"
                        }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Overall Status + Individual Role Paid Flags */}
              <div className="p-3.5 rounded-2xl bg-[#FAF9F5] dark:bg-slate-850 border border-slate-200 dark:border-slate-800 space-y-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                    Commission Payment Status
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditPaymentStatus("PENDING");
                        setEditWriterPaid(false);
                        setEditLinkerPaid(false);
                        setEditTlPaid(false);
                      }}
                      className={`py-2 px-3 rounded-xl font-bold border flex items-center justify-center gap-1.5 transition cursor-pointer ${editPaymentStatus === "PENDING"
                          ? "bg-amber-50 dark:bg-amber-950/60 border-amber-400 text-amber-700 dark:text-amber-300 shadow-2xs"
                          : "border-slate-200 dark:border-slate-800 text-slate-500 hover:bg-white dark:hover:bg-slate-800"
                        }`}
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>Pending / Unpaid</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditPaymentStatus("PAID");
                        if ((Number(editWriterAmount) || 0) > 0 && editingSale.writerId) setEditWriterPaid(true);
                        if ((Number(editLinkerAmount) || 0) > 0 && editingSale.linkerId) setEditLinkerPaid(true);
                        if ((Number(editTlAmount) || 0) > 0 && editingSale.teamLeadId) setEditTlPaid(true);
                      }}
                      className={`py-2 px-3 rounded-xl font-bold border flex items-center justify-center gap-1.5 transition cursor-pointer ${editPaymentStatus === "PAID"
                          ? "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-400 text-emerald-700 dark:text-emerald-300 shadow-2xs"
                          : "border-slate-200 dark:border-slate-800 text-slate-500 hover:bg-white dark:hover:bg-slate-800"
                        }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Paid / Settled</span>
                    </button>
                  </div>
                </div>

                <div>
                  <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                    Role Paid Status Controls
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <label className="flex items-center justify-between p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 cursor-pointer">
                      <span className="font-bold text-slate-700 dark:text-slate-200">Writer Paid</span>
                      <input
                        type="checkbox"
                        checked={editWriterPaid}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setEditWriterPaid(checked);
                          if (!checked) setEditPaymentStatus("PENDING");
                        }}
                        className="w-4 h-4 text-emerald-600 rounded border-slate-300 cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center justify-between p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 cursor-pointer">
                      <span className="font-bold text-slate-700 dark:text-slate-200">Linker Paid</span>
                      <input
                        type="checkbox"
                        checked={editLinkerPaid}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setEditLinkerPaid(checked);
                          if (!checked) setEditPaymentStatus("PENDING");
                        }}
                        className="w-4 h-4 text-emerald-600 rounded border-slate-300 cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center justify-between p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 cursor-pointer">
                      <span className="font-bold text-slate-700 dark:text-slate-200">TL Paid</span>
                      <input
                        type="checkbox"
                        checked={editTlPaid}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setEditTlPaid(checked);
                          if (!checked) setEditPaymentStatus("PENDING");
                        }}
                        className="w-4 h-4 text-emerald-600 rounded border-slate-300 cursor-pointer"
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* Editable Commission Amounts */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    Commission Amounts (Rs.)
                  </label>
                  <span className="text-xs font-black text-emerald-600 dark:text-emerald-400">
                    Total: Rs.{" "}
                    {(
                      (Number(editWriterAmount) || 0) +
                      (Number(editLinkerAmount) || 0) +
                      (Number(editTlAmount) || 0) +
                      (Number(editSeoAmount) || 0) +
                      (Number(editBonusAmount) || 0) +
                      (Number(editPartyAmount) || 0)
                    ).toFixed(2)}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                      Writer (Rs.)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={editWriterAmount}
                      onChange={(e) => setEditWriterAmount(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-xl bg-[#FAF9F5] dark:bg-slate-850 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-white font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                      Linker (Rs.)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={editLinkerAmount}
                      onChange={(e) => setEditLinkerAmount(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-xl bg-[#FAF9F5] dark:bg-slate-850 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-white font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                      Team Lead (Rs.)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={editTlAmount}
                      onChange={(e) => setEditTlAmount(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-xl bg-[#FAF9F5] dark:bg-slate-850 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-white font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                      SEO Pool (Rs.)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={editSeoAmount}
                      onChange={(e) => setEditSeoAmount(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-xl bg-[#FAF9F5] dark:bg-slate-850 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-white font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                      Bonus Pool (Rs.)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={editBonusAmount}
                      onChange={(e) => setEditBonusAmount(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-xl bg-[#FAF9F5] dark:bg-slate-850 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-white font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                      Party Fund (Rs.)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={editPartyAmount}
                      onChange={(e) => setEditPartyAmount(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-xl bg-[#FAF9F5] dark:bg-slate-850 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-white font-bold"
                    />
                  </div>
                </div>
              </div>

              {/* Date, Writer Left Company & Notes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Sale Date
                  </label>
                  <input
                    type="date"
                    value={editSaleDate}
                    onChange={(e) => setEditSaleDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#FAF9F5] dark:bg-slate-850 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-white font-semibold"
                  />
                </div>
                <div className="flex items-end">
                  <label className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-[#FAF9F5] dark:bg-slate-850 border border-slate-200 dark:border-slate-800 cursor-pointer">
                    <span className="font-bold text-slate-700 dark:text-slate-200">
                      Writer Left Company
                    </span>
                    <input
                      type="checkbox"
                      checked={editWriterLeftCompany}
                      onChange={(e) => setEditWriterLeftCompany(e.target.checked)}
                      className="w-4 h-4 text-rose-600 rounded border-slate-300 cursor-pointer"
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Remarks / Notes
                </label>
                <input
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Optional remarks or reference..."
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF9F5] dark:bg-slate-850 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-white font-medium"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  disabled={deletingSaleId === editingSale.id}
                  onClick={() =>
                    handleDeleteSale(
                      editingSale.id,
                      `${formatSaleTypeLabel(editingSale.saleType)} for ${editingSale.productName}`
                    )
                  }
                  className="px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-xs font-bold transition inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Sale</span>
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingSale(null)}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingEditedSale}
                    className="px-5 py-2 rounded-xl bg-[#6D8196] hover:bg-[#5A6D81] disabled:opacity-50 text-white text-xs font-bold transition cursor-pointer shadow-xs"
                  >
                    {savingEditedSale ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── MODAL: PRODUCT SALES HISTORY (For By Products view) ──────── */}
      {historyProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-6 max-w-2xl w-full shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-base font-black text-[#4A4A4A] dark:text-white">
                  Sales History: {historyProduct.name}
                </h3>
                <p className="text-xs text-[#737373] dark:text-slate-400 mt-0.5">
                  {historyProduct.siteName} • {historyProduct.categoryName}
                </p>
                <div className="flex items-center gap-2 mt-1.5 flex-wrap text-xs font-bold">
                  <span className="text-slate-800 dark:text-white">
                    Total: Rs. {historyProduct.totalCommissionAmount.toFixed(2)}
                  </span>
                  <span className="text-slate-300 dark:text-slate-700">•</span>
                  <span className="text-emerald-600 dark:text-emerald-400">
                    Paid: Rs. {historyProduct.paidCommissionAmount.toFixed(2)}
                  </span>
                  <span className="text-slate-300 dark:text-slate-700">•</span>
                  <span className="text-amber-600 dark:text-amber-400">
                    Unpaid: Rs. {historyProduct.pendingCommissionAmount.toFixed(2)}
                  </span>
                </div>
              </div>
              <button
                onClick={() => setHistoryProduct(null)}
                className="p-1 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {historyProduct.sales.length === 0 ? (
                <div className="py-8 text-center text-slate-400 text-xs">
                  No sales logged yet for this product.
                </div>
              ) : (
                historyProduct.sales.map((sale) => (
                  <div
                    key={sale.id}
                    className="py-3 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-3">
                      {renderSaleTypeBadge(sale.saleType, "sm")}
                      <div>
                        <div className="font-bold text-slate-800 dark:text-slate-100">
                          Rs. {sale.amount.toFixed(2)}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {formatDualDateShort(sale.saleDate).ad}
                          {formatDualDateShort(sale.saleDate).bs
                            ? ` · ${formatDualDateShort(sale.saleDate).bs}`
                            : ""}
                          {sale.notes && ` • ${sale.notes}`}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleTogglePaymentStatus(sale.id, sale.paymentStatus)}
                        disabled={updatingSaleId === sale.id}
                        className={`px-2.5 py-1 rounded-xl text-[10px] font-extrabold border transition cursor-pointer ${sale.paymentStatus === "PAID"
                          ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 text-emerald-700 dark:text-emerald-300 hover:bg-amber-50 hover:text-amber-700"
                          : "bg-amber-50 dark:bg-amber-950/40 border-amber-300 text-amber-700 dark:text-amber-300 hover:bg-emerald-50 hover:text-emerald-700"
                          }`}
                        title="Click to toggle Paid/Pending"
                      >
                        {sale.paymentStatus === "PAID" ? (
                          <span className="inline-flex items-center gap-1"><Check className="w-2.5 h-2.5" /> Paid</span>
                        ) : (
                          <span className="inline-flex items-center gap-1"><Clock className="w-2.5 h-2.5" /> Pending</span>
                        )}
                      </button>
                      {isSuperAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenEditSale(sale, historyProduct)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/60 transition cursor-pointer"
                            title="Edit Sale Paid, Status, Type & Amounts"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={deletingSaleId === sale.id}
                            onClick={() =>
                              handleDeleteSale(
                                sale.id,
                                `${formatSaleTypeLabel(sale.saleType)} for ${historyProduct.name}`
                              )
                            }
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/60 disabled:opacity-40 transition cursor-pointer"
                            title="Delete Sale"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap">
              {isSuperAdmin && historyProduct.sales.length > 0 ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={adjustingProductId === historyProduct.id}
                    onClick={() => handleSetProductPaymentStatus(historyProduct, "PAID")}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold transition cursor-pointer"
                  >
                    Mark All Paid
                  </button>
                  <button
                    type="button"
                    disabled={adjustingProductId === historyProduct.id}
                    onClick={() => handleSetProductPaymentStatus(historyProduct, "PENDING")}
                    className="px-3 py-1.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 disabled:opacity-50 text-amber-800 dark:text-amber-200 text-xs font-bold transition cursor-pointer"
                  >
                    Mark All Pending
                  </button>
                </div>
              ) : <div />}
              <button
                onClick={() => setHistoryProduct(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-200 transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── MODAL: PRODUCT-BASED COMMISSION PAYOUT ──────────────────── */}
      {payoutProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-7 max-w-lg w-full shadow-2xl space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-base font-black text-[#4A4A4A] dark:text-white flex items-center gap-2">
                  <Coins className="w-5 h-5 text-emerald-600" />
                  <span>Product Commission Payout</span>
                </h3>
                <p className="text-xs text-[#737373] dark:text-slate-400 mt-0.5">
                  {payoutProduct.name} • {payoutProduct.siteName}
                </p>
              </div>
              <button
                onClick={() => setPayoutProduct(null)}
                className="p-1 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <p className="text-xs text-slate-600 dark:text-slate-300 font-medium leading-relaxed">
                Select which beneficiaries to settle for this product. Unselected roles will remain pending and can be paid independently later.
              </p>

              {/* Roles Breakdown */}
              <div className="space-y-2 pt-1">
                {/* Writer Option */}
                <label className={`p-3 rounded-2xl border flex items-center justify-between transition cursor-pointer ${payoutRoles.includes("WRITER")
                    ? "bg-indigo-50/60 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-800"
                    : "bg-slate-50 dark:bg-slate-850 border-slate-200 dark:border-slate-800"
                  }`}>
                  <div className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={payoutRoles.includes("WRITER")}
                      onChange={(e) => {
                        if (e.target.checked) setPayoutRoles([...payoutRoles, "WRITER"]);
                        else setPayoutRoles(payoutRoles.filter((r) => r !== "WRITER"));
                      }}
                      className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 cursor-pointer"
                    />
                    <div>
                      <span className="text-xs font-bold text-slate-900 dark:text-white block">
                        Writer: {payoutProduct.writerName}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                        Content creation & article drafting
                      </span>
                    </div>
                  </div>
                  <span className="text-xs font-extrabold text-indigo-700 dark:text-indigo-300">
                    Rs. {(payoutProduct.pendingWriterAmount || 0).toFixed(2)}
                  </span>
                </label>

                {/* Linker Option */}
                <label className={`p-3 rounded-2xl border flex items-center justify-between transition cursor-pointer ${payoutRoles.includes("LINKER")
                    ? "bg-sky-50/60 dark:bg-sky-950/40 border-sky-300 dark:border-sky-800"
                    : "bg-slate-50 dark:bg-slate-850 border-slate-200 dark:border-slate-800"
                  }`}>
                  <div className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={payoutRoles.includes("LINKER")}
                      onChange={(e) => {
                        if (e.target.checked) setPayoutRoles([...payoutRoles, "LINKER"]);
                        else setPayoutRoles(payoutRoles.filter((r) => r !== "LINKER"));
                      }}
                      className="w-4 h-4 text-sky-600 rounded border-slate-300 focus:ring-sky-500 cursor-pointer"
                    />
                    <div>
                      <span className="text-xs font-bold text-slate-900 dark:text-white block">
                        Linker: {payoutProduct.linkerName}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                        Affiliate link sourcing & redirect routing
                      </span>
                    </div>
                  </div>
                  <span className="text-xs font-extrabold text-sky-700 dark:text-sky-300">
                    Rs. {(payoutProduct.pendingLinkerAmount || 0).toFixed(2)}
                  </span>
                </label>

                {/* Team Lead Option */}
                <label className={`p-3 rounded-2xl border flex items-center justify-between transition cursor-pointer ${payoutRoles.includes("TEAM_LEAD")
                    ? "bg-purple-50/60 dark:bg-purple-950/40 border-purple-300 dark:border-purple-800"
                    : "bg-slate-50 dark:bg-slate-850 border-slate-200 dark:border-slate-800"
                  }`}>
                  <div className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={payoutRoles.includes("TEAM_LEAD")}
                      onChange={(e) => {
                        if (e.target.checked) setPayoutRoles([...payoutRoles, "TEAM_LEAD"]);
                        else setPayoutRoles(payoutRoles.filter((r) => r !== "TEAM_LEAD"));
                      }}
                      className="w-4 h-4 text-purple-600 rounded border-slate-300 focus:ring-purple-500 cursor-pointer"
                    />
                    <div>
                      <span className="text-xs font-bold text-slate-900 dark:text-white block">
                        Team Lead
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                        Quality assurance & article review
                      </span>
                    </div>
                  </div>
                  <span className="text-xs font-extrabold text-purple-700 dark:text-purple-300">
                    Rs. {(payoutProduct.pendingTlAmount || 0).toFixed(2)}
                  </span>
                </label>
              </div>

              {/* Total Summary */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                <span className="font-bold text-slate-600 dark:text-slate-400">
                  Total Selected for Settlement:
                </span>
                <span className="text-base font-black text-emerald-600 dark:text-emerald-400">
                  Rs. {(
                    (payoutRoles.includes("WRITER") ? (payoutProduct.pendingWriterAmount || 0) : 0) +
                    (payoutRoles.includes("LINKER") ? (payoutProduct.pendingLinkerAmount || 0) : 0) +
                    (payoutRoles.includes("TEAM_LEAD") ? (payoutProduct.pendingTlAmount || 0) : 0)
                  ).toFixed(2)}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setPayoutProduct(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submittingPayout || payoutRoles.length === 0}
                onClick={handleExecuteProductPayout}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-xs font-bold text-white transition flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                {submittingPayout ? "Processing..." : "Confirm & Settle Payout"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── MODAL: BULK PAYOUT BY TIME PERIOD ─────────────────────────── */}
      {isBulkPayoutModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-7 max-w-lg w-full shadow-2xl space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-base font-black text-[#4A4A4A] dark:text-white flex items-center gap-2">
                  <Coins className="w-5 h-5 text-emerald-600" />
                  <span>Bulk Commission Payout</span>
                </h3>
                <p className="text-xs text-[#737373] dark:text-slate-400 mt-0.5">
                  Process payments for multiple transactions based on time period
                </p>
              </div>
              <button
                onClick={() => setIsBulkPayoutModalOpen(false)}
                className="p-1 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {/* Time Period Selector */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Select Time Period
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-bold">
                  {(["daily", "weekly", "monthly", "custom"] as const).map((period) => (
                    <button
                      key={period}
                      type="button"
                      onClick={() => setBulkTimePeriod(period)}
                      className={`py-1.5 rounded-lg transition capitalize cursor-pointer ${bulkTimePeriod === period
                          ? "bg-white dark:bg-slate-700 text-[#4A4A4A] dark:text-white shadow-2xs font-black"
                          : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                        }`}
                    >
                      {period}
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom Date Inputs if 'custom' */}
              {bulkTimePeriod === "custom" && (
                <div className="space-y-1.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-slate-50 dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-800">
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                        Start Date <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="date"
                        value={bulkCustomStart}
                        onChange={(e) => setBulkCustomStart(e.target.value)}
                        className={`w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border ${!bulkCustomStart.trim() ? "border-amber-300 dark:border-amber-700" : "border-slate-200 dark:border-slate-700"
                          } rounded-xl text-xs font-semibold text-slate-800 dark:text-white`}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                        End Date <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="date"
                        value={bulkCustomEnd}
                        onChange={(e) => setBulkCustomEnd(e.target.value)}
                        className={`w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border ${!bulkCustomEnd.trim() ? "border-amber-300 dark:border-amber-700" : "border-slate-200 dark:border-slate-700"
                          } rounded-xl text-xs font-semibold text-slate-800 dark:text-white`}
                      />
                    </div>
                  </div>
                  {(!bulkCustomStart.trim() || !bulkCustomEnd.trim()) && (
                    <p className="text-[11px] text-rose-500 font-semibold px-1 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>Please select both start date and end date.</span>
                    </p>
                  )}
                </div>
              )}

              {/* Roles to Settle */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Select Roles to Settle
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    { key: "WRITER", label: "Writers" },
                    { key: "LINKER", label: "Linkers" },
                    { key: "TEAM_LEAD", label: "Team Leads" },
                  ].map((role) => (
                    <label
                      key={role.key}
                      className={`p-2.5 rounded-xl border flex items-center gap-2 cursor-pointer transition ${bulkRoles.includes(role.key)
                          ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 font-bold"
                          : "bg-slate-50 dark:bg-slate-850 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400"
                        }`}
                    >
                      <input
                        type="checkbox"
                        checked={bulkRoles.includes(role.key)}
                        onChange={(e) => {
                          if (e.target.checked) setBulkRoles([...bulkRoles, role.key]);
                          else setBulkRoles(bulkRoles.filter((r) => r !== role.key));
                        }}
                        className="w-3.5 h-3.5 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500 cursor-pointer"
                      />
                      <span>{role.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="p-3 bg-amber-50 dark:bg-amber-950/40 rounded-2xl border border-amber-200 dark:border-amber-800/60 text-[11px] text-amber-800 dark:text-amber-300">
                Bulk payout will mark all pending commission earnings for the selected roles in the <strong>{bulkTimePeriod}</strong> window as settled.
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsBulkPayoutModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                Cancel
              </button>
              {(() => {
                const isCustomInvalid = bulkTimePeriod === "custom" && (!bulkCustomStart?.trim() || !bulkCustomEnd?.trim());
                return (
                  <button
                    type="button"
                    disabled={submittingBulkPayout || bulkRoles.length === 0 || isCustomInvalid}
                    onClick={handleExecuteBulkPayout}
                    title={
                      bulkRoles.length === 0
                        ? "Please select at least one role to settle"
                        : isCustomInvalid
                          ? "Please select both start date and end date"
                          : undefined
                    }
                    className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-xs font-bold text-white transition flex items-center gap-1.5 cursor-pointer shadow-xs disabled:cursor-not-allowed"
                  >
                    {submittingBulkPayout ? "Processing..." : "Execute Bulk Payout"}
                  </button>
                );
              })()}
            </div>
          </div>
        </div>
      )}
      <ConfirmDialog
        isOpen={Boolean(confirmState)}
        title={confirmState?.title}
        message={confirmState?.message || ""}
        confirmLabel={confirmState?.confirmLabel || "Confirm"}
        variant={confirmState?.variant || "danger"}
        onConfirm={() => confirmState?.onConfirm()}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
}
