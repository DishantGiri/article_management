"use client";

import { useCallback, useEffect, useRef, useState, useMemo, Suspense } from "react";
import Link from "next/link";
import { Search, Plus, Upload, Download, SlidersHorizontal, ExternalLink, FileText, LayoutGrid, Globe, PlayCircle, X, Copy, Clock, Calendar, Package, Edit, Flame, TrendingUp, ChevronDown, Tag, AlertTriangle, Lock, CheckCircle2, MessageSquare, Info, ChevronLeft, ChevronRight, Share2 } from "lucide-react";
import { toast } from "react-hot-toast";
import dynamic from "next/dynamic";
import FormattedRemarks from "@/components/FormattedRemarks";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";

const AddProductModal = dynamic(() => import("@/components/AddProductModal"), { ssr: false });
const EditProductModal = dynamic(() => import("@/components/EditProductModal"), { ssr: false });
const ImportProductModal = dynamic(() => import("@/components/ImportProductModal"), { ssr: false });
const AssignmentDetailsModal = dynamic(() => import("@/components/AssignmentDetailsModal"), { ssr: false });
import CustomSelect from "@/components/CustomSelect";
import DateRangePicker from "@/components/DateRangePicker";
import LoadingScreen from "@/components/LoadingScreen";
import SearchInput from "@/components/SearchInput";
import SearchFilterBar, { FilterResetButton } from "@/components/SearchFilterBar";
import { fuzzyMatchAny } from "@/lib/fuzzy";
import TopHeader from "@/components/TopHeader";
import { getCountryFlag, COUNTRY_NAMES } from "@/lib/geo-constants";
import { cleanOptionalText, getValidLogGeos, isValidLinkLog } from "@/lib/geo-link-parser";
import { getActiveWorkspace } from "@/lib/workspace";
import { useImport } from "@/context/ImportContext";
import { normalizeArticleStatus, formatArticleStatusLabel } from "@/lib/article-status";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";

interface Category {
  id: string;
  name: string;
}

interface Product {
  id: string;
  name: string;
  slug?: string | null;
  country?: string | null;
  isNative?: boolean;
  siteId: string;
  targetSites?: string | null;
  availableCount?: number;
  missingCount?: number;
  totalSitesCount?: number;
  isResearchSite?: boolean;
  allProductIds?: string[];
  categoryId: string;
  productCategory?: string | null;
  source?: string | null;
  trendLink?: string;
  trendLevel?: string;
  affiliateName?: string | null;
  previewLink?: string;
  remarks?: string;
  addedAt: string;
  site: { id?: string; name: string; url?: string; allowCountrySpecific?: boolean; articlesPerProduct?: number; countries?: string | string[] | null };
  category: { id?: string; name: string };
  addedBy?: { id?: string; name: string; role?: string } | null;
  updatedBy?: { id?: string; name: string; role?: string } | null;
  updatedAt?: string | null;
  article?: { id: string; status: string; country?: string | null; writerId?: string | null; writer?: { id?: string; name: string }; articleLink?: string | null };
  articles?: Array<{ id: string; status: string; country?: string | null; writerId?: string | null; writer?: { id?: string; name: string }; articleLink?: string | null }>;
  siteArticles?: Array<{ id: string; status: string; country?: string | null; writerId?: string | null; writer?: { id?: string; name: string }; articleLink?: string | null; productId?: string; siteId?: string; siteName?: string }>;
  linkLogs?: any[];
}

const STATUS_COLORS: Record<string, string> = {
  PENDING: "bg-amber-50 text-amber-700 border border-amber-200/60 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60",
  IN_PROGRESS: "bg-blue-50 text-blue-700 border border-blue-200/60 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/60",
  COMPLETED: "bg-indigo-50 text-indigo-700 border border-indigo-200/60 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/60",
  APPROVED: "bg-emerald-50 text-emerald-700 border border-emerald-200/60 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60",
  REDO: "bg-rose-50 text-rose-700 border border-rose-200/60 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60",
  REDIRECTED: "bg-amber-50 text-amber-700 border border-amber-200/60 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60",
  UPDATED: "bg-cyan-50 text-cyan-700 border border-cyan-200/60 dark:bg-cyan-950/60 dark:text-cyan-300 dark:border-cyan-800/60",
};

function ProductsPageContent() {
  const { data: session, status: sessionStatus } = useSession();
  const searchParams = useSearchParams();
  const router = useRouter();

  const urlSearch = searchParams.get("search");
  const urlStatus = searchParams.get("status");
  const urlSite = searchParams.get("site");
  const urlCategory = searchParams.get("category");
  const urlExact = searchParams.get("exact") === "true" || searchParams.get("exact") === "1";

  const [mounted, setMounted] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(urlSearch || "");
  const [isExact, setIsExact] = useState(urlExact);
  const [siteFilter, setSiteFilter] = useState(urlSite || "");
  const [categoryFilter, setCategoryFilter] = useState(urlCategory || "");
  const [statusFilter, setStatusFilter] = useState(urlStatus || "");
  const [nativeFilter, setNativeFilter] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const { isProductModalOpen: isImportModalOpen, setIsProductModalOpen: setIsImportModalOpen } = useImport();
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const userRole = (session?.user?.role || "").toUpperCase();
  const sessionRoles = useMemo(() => {
    const raw: string[] = (session?.user as any)?.roles || [];
    return Array.from(new Set([...raw, userRole].filter(Boolean).map((r) => r.toUpperCase())));
  }, [session?.user, userRole]);

  const [currentUserRole, setCurrentUserRole] = useState<string>(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("active_workspace_role")?.toUpperCase() || "";
    }
    return "";
  });

  const activeRole = useMemo(() => {
    if (currentUserRole && sessionRoles.includes(currentUserRole.toUpperCase())) {
      return currentUserRole.toUpperCase();
    }
    return getActiveWorkspace(userRole, sessionRoles);
  }, [currentUserRole, userRole, sessionRoles]);

  // PRODUCT_RESEARCHER = can add, edit, and view products (like LINKER for products only)
  const isProductResearcher =
    activeRole === "PRODUCT_RESEARCHER" ||
    sessionRoles.includes("PRODUCT_RESEARCHER");

  // GUEST = users waiting for approval with read-only access to products and commissions
  const isGuest =
    activeRole === "GUEST" ||
    sessionRoles.includes("GUEST");

  const canAddProduct =
    activeRole === "SUPER_ADMIN" ||
    activeRole === "ADMIN" ||
    activeRole === "LINKER" ||
    activeRole === "PRODUCT_RESEARCHER" ||
    sessionRoles.includes("LINKER") ||
    sessionRoles.includes("ADMIN") ||
    sessionRoles.includes("SUPER_ADMIN") ||
    sessionRoles.includes("PRODUCT_RESEARCHER");

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [activeTab, setActiveTab] = useState<"products" | "my-articles">("products");
  const [myArticles, setMyArticles] = useState<any[]>([]);
  const [totalProductsCount, setTotalProductsCount] = useState(0);
  const [pendingProductsCount, setPendingProductsCount] = useState(0);
  const [totalMyArticlesCount, setTotalMyArticlesCount] = useState(0);
  const [allSitesList, setAllSitesList] = useState<string[]>([]);
  const [allUsersList, setAllUsersList] = useState<string[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const itemsPerPage = 8;

  // Sync search and filter params whenever searchParams changes (e.g. from notification click)
  useEffect(() => {
    const s = searchParams.get("search");
    const st = searchParams.get("status");
    const site = searchParams.get("site");
    const cat = searchParams.get("category");
    const exact = searchParams.get("exact") === "true" || searchParams.get("exact") === "1";

    if (s !== null) {
      setSearch(s);
      setIsExact(exact);
      setStatusFilter(st || "");
      setSiteFilter(site || "");
      setCategoryFilter(cat || "");
      setUserFilter("");
      setStartDate("");
      setEndDate("");
      setCurrentPage(1);
      setActiveTab("products");
    } else {
      setIsExact(false);
      if (st !== null) setStatusFilter(st);
      if (site !== null) setSiteFilter(site);
      if (cat !== null) setCategoryFilter(cat);
      if (st !== null || site !== null || cat !== null) {
        setCurrentPage(1);
      }
    }
  }, [searchParams]);

  // Report Link Issue state
  const [reportingProduct, setReportingProduct] = useState<Product | null>(null);
  const [issueMessage, setIssueMessage] = useState("");
  const [submittingIssue, setSubmittingIssue] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);

  const handleExportCSV = async () => {
    if (exportingCsv) return;
    setExportingCsv(true);
    const toastId = toast.loading("Preparing full export...");
    try {
      const q = buildProductFilterParams({ all: "true" });
      const res = await fetch(`/api/products?${q.toString()}`);
      if (!res.ok) throw new Error("Failed to fetch products for export");
      const data = await res.json();
      const allProducts: Product[] = Array.isArray(data) ? data : data.products || [];
      const rowsSource = filterProductList(allProducts);

      const headers = ["ID", "Name", "Site", "Category", "Trend Link", "Preview Link", "Remarks", "Status", "Links Count", "Added By", "Added At"];
      const rows = rowsSource.map((p) => [
        p.id.toString(),
        p.name,
        (!p.site?.name || p.site.name === "Product Research" || p.site.name === "Product Research Hub") ? "No Site" : p.site.name,
        p.category?.name || "",
        p.trendLink || "",
        p.previewLink || "",
        p.remarks || "",
        (!p.article?.writer && (p.article?.status === "APPROVED" || p.article?.status === "COMPLETED" || p.article?.status === "IN_PROGRESS"))
          ? "PENDING"
          : p.article?.status || "PENDING",
        (p.linkLogs?.length || 0).toString(),
        p.addedBy?.name || "No User",
        new Date(p.addedAt).toLocaleDateString()
      ]);

      const csvContent = [
        headers.join(","),
        ...rows.map(row => row.map(val => `"${(val || "").replace(/"/g, '""')}"`).join(","))
      ].join("\n");

      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `products_export_${new Date().toISOString().slice(0, 10)}.csv`);
      link.style.visibility = "hidden";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast.success(`Exported ${rows.length} product${rows.length === 1 ? "" : "s"}!`, { id: toastId });
    } catch {
      toast.error("Failed to export products", { id: toastId });
    } finally {
      setExportingCsv(false);
    }
  };


  const [userFilter, setUserFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const [stats, setStats] = useState<any>(null);

  const handleMarkAllAsRead = async () => {
    if (!session?.user?.id) return;
    try {
      const res = await fetch("/api/notifications/read-all", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: session.user.id }),
      });
      if (res.ok) {
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      }
    } catch (err) {}
  };

  const handleNotificationClick = (notif: any) => {
    if (!notif.isRead) {
      fetch(`/api/notifications/${notif.id}/read`, { method: "PATCH" });
      setNotifications((prev) => prev.map((n) => (n.id === notif.id ? { ...n, isRead: true } : n)));
    }
  };

  const buildProductFilterParams = (extra?: Record<string, string>) => {
    const uRole = getActiveWorkspace(session?.user?.role, (session?.user as any)?.roles);
    const q = new URLSearchParams({
      userId: String(session?.user?.id || ""),
      role: uRole,
    });
    if (search.trim()) q.set("search", search.trim());
    if (isExact) q.set("exact", "true");
    if (siteFilter) q.set("site", siteFilter);
    if (categoryFilter) q.set("categoryId", categoryFilter);
    if (statusFilter) q.set("status", statusFilter);
    if (userFilter) q.set("user", userFilter);
    if (startDate) q.set("startDate", startDate);
    if (endDate) q.set("endDate", endDate);
    if (nativeFilter) q.set("native", nativeFilter);
    if (extra) {
      Object.entries(extra).forEach(([k, v]) => q.set(k, v));
    }
    return q;
  };

  const refreshProductsData = (showLoading = false, targetPage = currentPage) => {
    if (!session?.user?.id) return;
    const mockUserId = session.user.id;
    const uRole = getActiveWorkspace(session.user.role, (session.user as any)?.roles);
    setCurrentUserRole(uRole);

    if (showLoading) setLoading(true);

    if (activeTab === "my-articles") {
      const aq = new URLSearchParams({
        writerId: String(mockUserId),
        role: uRole,
        page: String(targetPage),
        limit: String(itemsPerPage),
      });
      if (search.trim()) aq.set("search", search.trim());
      if (isExact) aq.set("exact", "true");
      if (siteFilter) aq.set("site", siteFilter);
      if (statusFilter) aq.set("status", statusFilter);

      fetch(`/api/articles?${aq.toString()}`)
        .then((r) => (r.ok ? r.json() : { articles: [], pagination: { total: 0 } }))
        .then((articlesData) => {
          const list = Array.isArray(articlesData) ? articlesData : (articlesData?.articles || []);
          setMyArticles(list);
          setTotalMyArticlesCount(articlesData?.pagination?.total ?? list.length);
        })
        .finally(() => setLoading(false));
      return;
    }

    const pq = buildProductFilterParams({
      page: String(targetPage),
      limit: String(itemsPerPage),
    });

    fetch(`/api/products?${pq.toString()}`)
      .then((r) => (r.ok ? r.json() : { products: [], pagination: { total: 0 } }))
      .then((productsData) => {
        const prods = Array.isArray(productsData) ? productsData : (productsData?.products || []);
        setProducts(prods);
        const uniqueInSlice = new Set(prods.map((p: any) => (p.name || "").trim().toLowerCase()).filter(Boolean)).size;
        setTotalProductsCount(productsData?.pagination?.total ?? productsData?.summary?.totalUniqueCount ?? uniqueInSlice);
        setPendingProductsCount(
          productsData?.summary?.pendingUniqueCount ??
            prods.filter((p: any) => !p.article || p.article.status === "PENDING").length
        );
        setSelectedProduct((curr) => {
          if (!curr) return null;
          const updated = prods.find((p: any) => p.id === curr.id || (p.name && curr.name && p.name.trim().toLowerCase() === curr.name.trim().toLowerCase()));
          return updated ? { ...curr, ...updated } : curr;
        });
      })
      .finally(() => {
        setLoading(false);
      });
  };

  // Load metadata (categories, sites, users, stats, notifications) once per session/role
  useEffect(() => {
    if (!session?.user?.id) return;
    const mockUserId = session.user.id;
    const uRole = getActiveWorkspace(session.user.role, (session.user as any)?.roles);
    setCurrentUserRole(uRole);

    Promise.all([
      fetch("/api/categories").then((r) => (r.ok ? r.json() : [])),
      fetch(`/api/sites?role=${uRole}`).then((r) => (r.ok ? r.json() : [])),
      fetch(`/api/dashboard?userId=${mockUserId}&role=${uRole}`).then((r) => (r.ok ? r.json() : null)),
      fetch(`/api/notifications?userId=${mockUserId}`).then((r) => (r.ok ? r.json() : [])),
      (uRole === "ADMIN" || uRole === "SUPER_ADMIN")
        ? fetch("/api/users").then((r) => (r.ok ? r.json() : []))
        : Promise.resolve([]),
    ])
      .then(([categoriesData, sitesData, dashboardData, notifsData, usersData]) => {
        setCategories(Array.isArray(categoriesData) ? categoriesData : []);
        if (Array.isArray(sitesData)) {
          setAllSitesList(sitesData.map((s: any) => s.name).filter(Boolean));
        }
        setStats(dashboardData);
        setNotifications(Array.isArray(notifsData) ? notifsData : []);
        if (Array.isArray(usersData)) {
          setAllUsersList(Array.from(new Set(usersData.map((u: any) => u.name).filter(Boolean))) as string[]);
        }
      })
      .catch(() => {});
  }, [session?.user?.id, currentUserRole]);

  useEffect(() => {
    if (activeRole === "LINKER" && activeTab === "my-articles") {
      setActiveTab("products");
    }
  }, [activeRole, activeTab]);

  useEffect(() => {
    setMounted(true);
  }, []);

  const refreshProductsRef = useRef<() => void>(() => {});
  useEffect(() => {
    refreshProductsRef.current = () => refreshProductsData(false);
  });

  useEffect(() => {
    const handleWorkspaceChanged = (e: any) => {
      if (e.detail?.role) {
        setCurrentUserRole(e.detail.role.toUpperCase());
        setCurrentPage(1);
      }
    };
    const handleDataImported = () => {
      refreshProductsRef.current();
    };
    window.addEventListener("workspace-changed", handleWorkspaceChanged);
    window.addEventListener("app:data-imported", handleDataImported);
    return () => {
      window.removeEventListener("workspace-changed", handleWorkspaceChanged);
      window.removeEventListener("app:data-imported", handleDataImported);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (session?.user) {
      const uRole = getActiveWorkspace(session.user.role, (session.user as any)?.roles);
      setCurrentUserRole(uRole);
    }
  }, [session?.user]);

  // Fetch paginated products/articles whenever page, tab, role, or filters change (debounced for search)
  useEffect(() => {
    if (!session?.user?.id) return;
    const timer = setTimeout(() => {
      refreshProductsData(true, currentPage);
    }, 150);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    session?.user?.id,
    currentUserRole,
    activeTab,
    currentPage,
    search,
    isExact,
    siteFilter,
    categoryFilter,
    statusFilter,
    userFilter,
    startDate,
    endDate,
    nativeFilter,
  ]);

  // Reuse Sidebar's WebSocket live-notification event instead of opening a duplicate socket
  useEffect(() => {
    const handleLiveNotif = (e: Event) => {
      const msg = (e as CustomEvent).detail;
      if (msg?.type === "ARTICLE_STATUS_UPDATED" && msg.data) {
        const updated = msg.data;
        const nextStatus = normalizeArticleStatus(updated.status, updated.articleLink);
        setProducts((prev) => {
          if (currentUserRole === "WRITER" && (nextStatus === "COMPLETED" || nextStatus === "APPROVED")) {
            return prev.filter((p) => p.id !== updated.productId);
          }
          return prev.map((p) =>
            p.id === updated.productId
              ? {
                  ...p,
                  article: {
                    id: updated.id,
                    status: nextStatus,
                    writerId: updated.writer?.id || null,
                    writer: updated.writer,
                  },
                  articles: Array.isArray(p.articles)
                    ? p.articles.map((art) =>
                        art.id === updated.id
                          ? {
                              ...art,
                              status: nextStatus,
                              writerId: updated.writer?.id || null,
                              writer: updated.writer,
                            }
                          : art
                      )
                    : p.articles,
                }
              : p
          );
        });
        setSelectedProduct((prev) =>
          prev && prev.id === updated.productId
            ? {
                ...prev,
                article: {
                  id: updated.id,
                  status: nextStatus,
                  writer: updated.writer,
                },
              }
            : prev
        );
      }
    };
    window.addEventListener("live-notification", handleLiveNotif);
    return () => window.removeEventListener("live-notification", handleLiveNotif);
  }, [currentUserRole]);

  useRealtimeSync(() => {
    refreshProductsData(false, currentPage);
  });

  const uniqueSites = useMemo(() => {
    return Array.from(
      new Set([
        ...allSitesList,
        ...products.map((p) => p.site?.name),
        ...products.flatMap((p) =>
          p.targetSites
            ? p.targetSites.split(/[,|]/).map((s: string) => s.trim())
            : []
        ),
      ].filter(Boolean))
    ) as string[];
  }, [allSitesList, products]);

  const uniqueUsers = useMemo(() => {
    return Array.from(
      new Set([
        ...allUsersList,
        ...products.map((p) => p.addedBy?.name),
        ...products.map((p) => p.article?.writer?.name),
      ].filter((u): u is string => Boolean(u) && u !== "No User"))
    );
  }, [allUsersList, products]);

  const filterProductList = useCallback((list: Product[]) => {
    const cleanQuery = (search || "").trim().toLowerCase();
    const hasExactAny =
      isExact && cleanQuery
        ? list.some(
            (prod) =>
              (prod.name || "").trim().toLowerCase() === cleanQuery ||
              (prod.slug || "").trim().toLowerCase() === cleanQuery
          )
        : false;

    return list.filter((p) => {
      const cleanProductName = (p.name || "").trim().toLowerCase();
      const cleanProductSlug = (p.slug || "").trim().toLowerCase();

      let matchSearch = false;
      if (!search) {
        matchSearch = true;
      } else if (isExact) {
        if (hasExactAny) {
          matchSearch =
            cleanProductName === cleanQuery ||
            cleanProductSlug === cleanQuery;
        } else {
          matchSearch = cleanProductName.includes(cleanQuery);
        }
      } else {
        matchSearch = fuzzyMatchAny(
          [
            p.name,
            p.slug,
            p.site?.name,
            p.category?.name,
            p.productCategory,
            p.source,
            p.affiliateName,
            p.addedBy?.name,
          ],
          search
        );
      }

      const matchSite =
        !siteFilter ||
        p.site?.id?.toString() === siteFilter ||
        p.siteId?.toString() === siteFilter ||
        (p.site?.name && p.site.name.toLowerCase() === siteFilter.toLowerCase()) ||
        (p.targetSites && p.targetSites.toLowerCase().includes(siteFilter.toLowerCase()));

      const selectedCategoryObj = categories.find(
        (c) => String(c.id) === categoryFilter || c.name.toLowerCase() === categoryFilter.toLowerCase()
      );
      const selectedCategoryName = selectedCategoryObj ? selectedCategoryObj.name.toLowerCase() : categoryFilter.toLowerCase();
      const selectedCategoryIdStr = selectedCategoryObj ? String(selectedCategoryObj.id) : categoryFilter;

      const matchCategory =
        !categoryFilter ||
        p.category?.id?.toString() === selectedCategoryIdStr ||
        p.categoryId?.toString() === selectedCategoryIdStr ||
        (p.category?.name && p.category.name.toLowerCase() === selectedCategoryName) ||
        (p.productCategory && p.productCategory.toLowerCase() === selectedCategoryName);

      // Status Filter
      let matchStatus = true;
      const hasWriter = Boolean(p.article?.writer?.id || p.article?.writer?.name);
      const rawStatus = normalizeArticleStatus(p.article?.status, p.article?.articleLink);
      const isRedirected = Boolean(rawStatus === "REDIRECTED" || (p.linkLogs && p.linkLogs.length > 0 && p.linkLogs.some((l: any) => l.status === "REDIRECTED")));
      const currentStatus = isRedirected
        ? "REDIRECTED"
        : (!hasWriter && (rawStatus === "APPROVED" || rawStatus === "COMPLETED" || rawStatus === "IN_PROGRESS"))
        ? "PENDING"
        : rawStatus;
      if (statusFilter === "NO_LINKS") {
        const isPub = Boolean(p.article?.articleLink || rawStatus === "APPROVED" || rawStatus === "COMPLETED");
        const hasLinks = p.linkLogs && p.linkLogs.length > 0 && p.linkLogs.some((l: any) => l.affiliateLink || (l.geos && l.geos.length > 0));
        matchStatus = isPub && !hasLinks;
      } else if (statusFilter === "REDIRECTED") {
        matchStatus = isRedirected;
      } else if (statusFilter) {
        matchStatus = currentStatus === statusFilter;
      } else if (currentUserRole === "WRITER") {
        // By default, remove completed & approved products from writer's available queue
        if (currentStatus === "COMPLETED" || currentStatus === "APPROVED") {
          matchStatus = false;
        }
      }

      // User filter (matches either Adder or Writer, or "No User" when unattributed)
      const matchUser =
        !userFilter ||
        (userFilter === "No User" ? !p.addedBy?.name : p.addedBy?.name === userFilter) ||
        p.article?.writer?.name === userFilter;

      // Date Range filter
      let matchDate = true;
      if (startDate) {
        const sDate = new Date(startDate);
        sDate.setHours(0, 0, 0, 0);
        const d = new Date(p.addedAt);
        if (d < sDate) matchDate = false;
      }
      if (endDate) {
        const eDate = new Date(endDate);
        eDate.setHours(23, 59, 59, 999);
        const d = new Date(p.addedAt);
        if (d > eDate) matchDate = false;
      }

      // Native Product Filter
      const matchNative =
        !nativeFilter ||
        (nativeFilter === "native" && Boolean(p.isNative)) ||
        (nativeFilter === "non_native" && !p.isNative);

      return matchSearch && matchSite && matchCategory && matchStatus && matchUser && matchDate && matchNative;
    });
  }, [search, isExact, siteFilter, categories, categoryFilter, statusFilter, currentUserRole, userFilter, startDate, endDate, nativeFilter]);

  const filtered = useMemo(() => filterProductList(products), [filterProductList, products]);

  const activeFiltersCount = [
    Boolean(search),
    Boolean(siteFilter),
    Boolean(categoryFilter),
    Boolean(statusFilter),
    Boolean(nativeFilter),
    Boolean(userFilter),
    Boolean(startDate || endDate),
  ].filter(Boolean).length;

  const handleResetFilters = () => {
    setSearch("");
    setSiteFilter("");
    setCategoryFilter("");
    setStatusFilter("");
    setNativeFilter("");
    setUserFilter("");
    setStartDate("");
    setEndDate("");
    setCurrentPage(1);
  };

  const filteredMyArticles = useMemo(() => {
    const cleanQuery = (search || "").trim().toLowerCase();
    const hasExactAny =
      isExact && cleanQuery
        ? myArticles.some(
            (art: any) =>
              (art.product?.name || "").trim().toLowerCase() === cleanQuery ||
              (art.product?.slug || "").trim().toLowerCase() === cleanQuery
          )
        : false;

    return myArticles.filter((a: any) => {
      const cleanProductName = (a.product?.name || "").trim().toLowerCase();
      const cleanProductSlug = (a.product?.slug || "").trim().toLowerCase();

      let matchSearch = false;
      if (!search) {
        matchSearch = true;
      } else if (isExact) {
        if (hasExactAny) {
          matchSearch =
            cleanProductName === cleanQuery ||
            cleanProductSlug === cleanQuery;
        } else {
          matchSearch = cleanProductName.includes(cleanQuery);
        }
      } else {
        matchSearch = fuzzyMatchAny(
          [
            a.product?.name,
            a.product?.slug,
            a.product?.site?.name,
            a.product?.category?.name,
            a.product?.productCategory,
            a.product?.affiliateName,
          ],
          search
        );
      }

      const matchSite =
        !siteFilter ||
        a.product?.site?.id?.toString() === siteFilter ||
        (a.product?.site?.name && a.product.site.name.toLowerCase() === siteFilter.toLowerCase());

      const selectedCategoryObj = categories.find(
        (c) => String(c.id) === categoryFilter || c.name.toLowerCase() === categoryFilter.toLowerCase()
      );
      const selectedCategoryName = selectedCategoryObj ? selectedCategoryObj.name.toLowerCase() : categoryFilter.toLowerCase();
      const selectedCategoryIdStr = selectedCategoryObj ? String(selectedCategoryObj.id) : categoryFilter;

      const matchCategory =
        !categoryFilter ||
        a.product?.category?.id?.toString() === selectedCategoryIdStr ||
        (a.product?.category?.name && a.product.category.name.toLowerCase() === selectedCategoryName) ||
        (a.product?.productCategory && a.product.productCategory.toLowerCase() === selectedCategoryName);

      const matchStatus = statusFilter === "NO_LINKS"
        ? (() => {
            const isPub = Boolean(a.articleLink || a.status === "APPROVED" || a.status === "COMPLETED");
            const mProd = products.find((p) => p.id === (a.productId || a.product?.id));
            const pLogs = mProd?.linkLogs || a.product?.linkLogs || [];
            const hasLinks = pLogs.length > 0 && pLogs.some((l: any) => l.affiliateLink || (l.geos && l.geos.length > 0));
            return isPub && !hasLinks;
          })()
        : (!statusFilter || a.status === statusFilter);

      return matchSearch && matchSite && matchCategory && matchStatus;
    });
  }, [myArticles, products, search, isExact, siteFilter, categories, categoryFilter, statusFilter]);

  // Deduplicate products so each product appears only ONCE ("dont splite like that only one product")
  const collapsedProducts = useMemo(() => {
    const collectRowSiteArticles = (row: Product) => {
      const list =
        Array.isArray(row.articles) && row.articles.length > 0
          ? row.articles
          : row.article
          ? [row.article]
          : [];
      return list.map((art) => ({
        ...art,
        productId: row.id,
        siteId: row.siteId || row.site?.id,
        siteName: row.site?.name,
      }));
    };

    const map = new Map<string, Product>();
    for (const p of filtered) {
      const key = (p.name || "").trim().toLowerCase() || `id-${p.id}`;
      const rowSiteArticles = collectRowSiteArticles(p);
      if (!map.has(key)) {
        const taggedLogs = (p.linkLogs || [])
          .filter((l: any) => isValidLinkLog(l))
          .map((l: any) => ({
            ...l,
            productId: l.productId || p.id,
            siteName: l.siteName || p.site?.name || null,
            geos: getValidLogGeos(l),
          }));
        map.set(key, {
          ...p,
          country: cleanOptionalText(p.country),
          linkLogs: taggedLogs,
          allProductIds: [p.id],
          siteArticles: rowSiteArticles,
        });
      } else {
        const existing = map.get(key)!;
        const taggedIncoming = (p.linkLogs || [])
          .filter((l: any) => isValidLinkLog(l))
          .map((l: any) => ({
            ...l,
            productId: l.productId || p.id,
            siteName: l.siteName || p.site?.name || null,
            geos: getValidLogGeos(l),
          }));
        const mergedLinkLogs = [...(existing.linkLogs || []), ...taggedIncoming];
        const uniqueLinkLogs = Array.from(new Map(mergedLinkLogs.map((l) => [l.id, l])).values());
        const mergedProductIds = Array.from(new Set([...(existing.allProductIds || [existing.id]), p.id]));
        const mergedSiteArticles = Array.from(
          new Map([...(existing.siteArticles || []), ...rowSiteArticles].map((sa) => [sa.id, sa])).values()
        );
        const prevMissing = existing.missingCount;
        const currMissing = p.missingCount;
        const resolvedMissing =
          prevMissing !== undefined && currMissing !== undefined
            ? Math.min(prevMissing, currMissing)
            : (prevMissing ?? currMissing ?? 0);

        map.set(key, {
          ...existing,
          allProductIds: mergedProductIds,
          siteArticles: mergedSiteArticles,
          availableCount: Math.max(existing.availableCount ?? 0, p.availableCount ?? 0),
          missingCount: resolvedMissing,
          linkLogs: uniqueLinkLogs,
          article: existing.article || p.article,
          country: cleanOptionalText(existing.country) || cleanOptionalText(p.country),
          previewLink: existing.previewLink || p.previewLink,
          trendLink: existing.trendLink || p.trendLink,
          source: cleanOptionalText(existing.source) || cleanOptionalText(p.source),
          affiliateName:
            existing.affiliateName &&
            existing.affiliateName.toLowerCase() !== "general" &&
            existing.affiliateName.toLowerCase() !== "no affiliate"
              ? existing.affiliateName
              : p.affiliateName || existing.affiliateName,
          productCategory: existing.productCategory || p.productCategory,
          category: existing.category || p.category,
          remarks: (existing.remarks && existing.remarks.includes("Researched by:")) ? existing.remarks : (p.remarks || existing.remarks),
          addedBy: (p.addedBy?.role === "PRODUCT_RESEARCHER" && existing.addedBy?.role !== "PRODUCT_RESEARCHER") ? p.addedBy : (existing.addedBy || p.addedBy),
          updatedBy: (existing.site?.name === "Product Research" && p.updatedBy) ? p.updatedBy : (existing.updatedBy || p.updatedBy),
          updatedAt: existing.updatedAt || p.updatedAt,
        });
      }
    }
    return Array.from(map.values());
  }, [filtered]);

  const sortedFiltered = useMemo(() => {
    if (!search || !search.trim()) return collapsedProducts;
    const q = search.trim().toLowerCase();
    return [...collapsedProducts].sort((a, b) => {
      const aName = (a.name || "").toLowerCase();
      const bName = (b.name || "").toLowerCase();
      const aExact = aName === q ? 3 : aName.startsWith(q) ? 2 : (a.slug || "").toLowerCase().startsWith(q) ? 1 : 0;
      const bExact = bName === q ? 3 : bName.startsWith(q) ? 2 : (b.slug || "").toLowerCase().startsWith(q) ? 1 : 0;
      if (aExact !== bExact) return bExact - aExact;
      return 0;
    });
  }, [collapsedProducts, search]);

  const sortedFilteredMyArticles = useMemo(() => {
    if (!search || !search.trim()) return filteredMyArticles;
    const q = search.trim().toLowerCase();
    return [...filteredMyArticles].sort((a, b) => {
      const aName = (a.product?.name || "").toLowerCase();
      const bName = (b.product?.name || "").toLowerCase();
      const aExact = aName === q ? 3 : aName.startsWith(q) ? 2 : (a.product?.slug || "").toLowerCase().startsWith(q) ? 1 : 0;
      const bExact = bName === q ? 3 : bName.startsWith(q) ? 2 : (b.product?.slug || "").toLowerCase().startsWith(q) ? 1 : 0;
      if (aExact !== bExact) return bExact - aExact;
      return 0;
    });
  }, [filteredMyArticles, search]);

  const handleViewProductDetails = (a: any) => {
    if (!a?.product) return;
    const matchingProd = products.find((p) => p.id === (a.productId || a.product?.id));
    const baseProduct = matchingProd || a.product;
    const fullProd = {
      ...baseProduct,
      site: baseProduct.site || a.product.site,
      category: baseProduct.category || a.product.category,
      addedBy: baseProduct.addedBy || a.product.addedBy,
      updatedBy: baseProduct.updatedBy || a.product.updatedBy,
      updatedAt: baseProduct.updatedAt || a.product.updatedAt,
      linkLogs: (baseProduct.linkLogs && baseProduct.linkLogs.length > 0)
        ? baseProduct.linkLogs
        : (a.product.linkLogs || []),
      article: {
        id: a.id,
        status: a.status,
        priority: a.priority,
        articleLink: a.articleLink || baseProduct.article?.articleLink,
        startedAt: a.startedAt || baseProduct.article?.startedAt,
        completedAt: a.completedAt || baseProduct.article?.completedAt,
        productCreatedAt: a.productCreatedAt || baseProduct.article?.productCreatedAt,
        writer: a.writer || baseProduct.article?.writer,
      },
    };
    setSelectedProduct(fullProd as any);
  };

  const activeTotalCount = activeTab === "products" ? totalProductsCount : totalMyArticlesCount;
  const totalPages = Math.max(1, Math.ceil(activeTotalCount / itemsPerPage));
  const paginated = sortedFiltered;
  const paginatedMyArticles = sortedFilteredMyArticles;

  const formatTableDate = (dateStr?: string | null) => {
    if (!dateStr) return "-";
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return "-";
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  };

  const renderPagination = () => {
    if (totalPages <= 1) return null;

    const startItem = activeTotalCount === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1;
    const endItem = Math.min(currentPage * itemsPerPage, activeTotalCount);

    const getPageNumbers = () => {
      if (totalPages <= 7) {
        return Array.from({ length: totalPages }, (_, i) => i + 1);
      }
      if (currentPage <= 3) {
        return [1, 2, 3, "...", totalPages - 2, totalPages - 1, totalPages];
      } else if (currentPage >= totalPages - 2) {
        return [1, 2, 3, "...", totalPages - 2, totalPages - 1, totalPages];
      } else {
        return [1, "...", currentPage - 1, currentPage, currentPage + 1, "...", totalPages];
      }
    };

    const pages = getPageNumbers();

    return (
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mt-4 py-3.5 px-4 border-t border-slate-100 dark:border-slate-800">
        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
          Showing {startItem}-{endItem} of {activeTotalCount}
        </p>
        <div className="flex items-center gap-1.5 flex-wrap">
          {pages.map((p, idx) => {
            if (p === "...") {
              return (
                <span key={`dots-${idx}`} className="px-1.5 py-1 text-xs font-bold text-slate-400">
                  ...
                </span>
              );
            }
            const pageNum = Number(p);
            const isActive = currentPage === pageNum;
            return (
              <button
                key={pageNum}
                type="button"
                onClick={() => setCurrentPage(pageNum)}
                className={`min-w-[28px] h-7 px-2 flex items-center justify-center rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  isActive
                    ? "bg-slate-900 text-white dark:bg-[#1C222B] dark:text-[#F3F5F7] dark:border dark:border-[#2A313B] shadow-2xs font-extrabold"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                {pageNum}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
            disabled={currentPage === 1}
            className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer transition ml-1"
            title="Previous Page"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
            disabled={currentPage === totalPages}
            className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer transition"
            title="Next Page"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  };

  const getInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
  };

  if (!mounted || sessionStatus === "loading") {
    return (
      <div className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto min-h-screen bg-[#FAF9F5] flex items-center justify-center" suppressHydrationWarning>
        <LoadingScreen
          message="Loading products catalog..."
          subtext="Fetching indexed items, affiliate associations, and writer statuses"
          size="md"
        />
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto min-h-screen bg-[#FAF9F5] dark:bg-slate-950 text-[#4A4A4A] dark:text-slate-100 space-y-6" suppressHydrationWarning>
      {/* ─── MODERN DESIGN TOP HEADER ──────────────────────────── */}
      <TopHeader
        notifications={notifications}
        onMarkAllAsRead={handleMarkAllAsRead}
        onNotificationClick={handleNotificationClick}
        searchQuery={search}
        onSearchChange={(val) => {
          setSearch(val);
          setIsExact(false);
          setCurrentPage(1);
        }}
        onSearchSubmit={(val) => {
          setSearch(val);
          setIsExact(false);
          setCurrentPage(1);
          const params = new URLSearchParams(searchParams.toString());
          if (val) {
            params.set("search", val);
          } else {
            params.delete("search");
          }
          router.replace(`/products?${params.toString()}`);
        }}
        searchPlaceholder="Search products by name, category, site..."
      />

      {/* ─── GUEST READ-ONLY NOTICE ────────────────── */}
      {isGuest && (
        <div className="flex items-center gap-3 px-4 py-3 rounded-xl border border-blue-200 dark:border-blue-800/60 bg-blue-50/70 dark:bg-blue-950/30">
          <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-900/50 flex items-center justify-center flex-shrink-0">
            <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-blue-900 dark:text-blue-300 uppercase tracking-wide">
              Account Pending Activation (Guest View)
            </p>
            <p className="text-xs text-blue-700 dark:text-blue-400 mt-0.5">
              You are exploring the system in guest viewing mode. You can browse the Product List and Commission List while an administrator reviews and approves your account.
            </p>
          </div>
        </div>
      )}

      {/* ─── PRODUCT RESEARCHER READ-ONLY NOTICE ────────────────── */}
      {isProductResearcher && (
        <div className="flex items-center gap-3 px-4 py-3 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/30">
          <div className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-900/50 flex items-center justify-center flex-shrink-0">
            <Search className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-amber-800 dark:text-amber-300 uppercase tracking-wide">Product Researcher</p>
            <p className="text-xs text-amber-700 dark:text-amber-400 mt-0.5">
              You can add, edit, and research products. Link management, articles, and commission features are not available for this role.
            </p>
          </div>
        </div>
      )}

      {/* ─── NAVIGATION TABS & ACTIONS ROW ─────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => {
              setActiveTab("products");
              setCurrentPage(1);
            }}
            className={`pb-3 text-sm font-semibold transition relative cursor-pointer ${
              activeTab === "products"
                ? "text-slate-900 dark:text-white border-b-2 border-slate-900 dark:border-white font-bold"
                : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            All Products
          </button>

          {activeRole !== "LINKER" && (activeRole === "WRITER" || activeRole === "TEAM_LEAD" || myArticles.length > 0) && (
            <button
              type="button"
              onClick={() => {
                setActiveTab("my-articles");
                setCurrentPage(1);
              }}
              className={`pb-3 text-sm font-semibold transition relative cursor-pointer flex items-center gap-1.5 ${
                activeTab === "my-articles"
                  ? "text-slate-900 dark:text-white border-b-2 border-slate-900 dark:border-white font-bold"
                  : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              <span>My Articles</span>
              {myArticles.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                  {myArticles.length}
                </span>
              )}
            </button>
          )}

          {canAddProduct && (
            <Link
              href="/product-types"
              className="pb-3 text-sm font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 transition"
            >
              Product Types and Categories
            </Link>
          )}
        </div>

        <div className="flex items-center gap-3 pb-3 sm:pb-0">
          {canAddProduct && (
            <button
              onClick={() => setIsImportModalOpen(true)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-850 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-2xs transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>Import</span>
            </button>
          )}

          <button
            onClick={handleExportCSV}
            disabled={exportingCsv}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-850 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-2xs transition cursor-pointer disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5 text-slate-500" />
            <span>{exportingCsv ? "Exporting..." : "Export"}</span>
          </button>

          {canAddProduct && (
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#00A389] hover:bg-[#008f78] text-white rounded-lg text-xs font-semibold shadow-xs transition active:scale-98 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Product</span>
            </button>
          )}
        </div>
      </div>

      {/* ─── 5 METRIC CARDS ROW ───────────────────────────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {/* Total Products */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs flex flex-col justify-between h-28">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Products</span>
          <span className="text-3xl font-extrabold text-[#7C3AED] dark:text-[#A78BFA]">
            {totalProductsCount}
          </span>
        </div>

        {/* Pending Products */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs flex flex-col justify-between h-28">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Pending Products</span>
          <span className="text-3xl font-extrabold text-[#F59E0B] dark:text-[#FBBF24]">
            {pendingProductsCount}
          </span>
        </div>

        {/* Today's Products */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs flex flex-col justify-between h-28">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Today's Products</span>
          <span className="text-3xl font-extrabold text-[#3B82F6] dark:text-[#60A5FA]">
            {stats?.general?.todaysProducts ?? stats?.superAdmin?.todaysProducts ?? 0}
          </span>
        </div>

        {/* Total Sites */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs flex flex-col justify-between h-28">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Sites</span>
          <span className="text-3xl font-extrabold text-[#059669] dark:text-[#10B981]">
            {stats?.general?.totalSites ?? stats?.superAdmin?.totalSites ?? uniqueSites.length}
          </span>
        </div>

        {/* Total Product Types */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs flex flex-col justify-between h-28">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Product Types</span>
          <span className="text-3xl font-extrabold text-[#0284C7] dark:text-[#38BDF8]">
            {stats?.general?.totalCategories ?? stats?.superAdmin?.totalCategories ?? categories.length}
          </span>
        </div>
      </div>

      {/* ─── FILTERS BAR ───────────────────────────────────────── */}
      <SearchFilterBar
        secondaryRow={
          <div className="flex flex-wrap items-center gap-2 w-full">
            {/* Status Filter */}
            <CustomSelect
              value={statusFilter}
              onChange={(val) => { setStatusFilter(val); setCurrentPage(1); }}
              placeholder="All Statuses"
              className="w-full min-[420px]:w-40 shrink-0"
              minWidth={160}
              options={[
                { value: "", label: "All Statuses" },
                { value: "PENDING", label: "Pending" },
                { value: "IN_PROGRESS", label: "In Progress" },
                { value: "COMPLETED", label: "Completed" },
                { value: "UPDATED", label: "Updated" },
                { value: "APPROVED", label: "Approved" },
                { value: "REDO", label: "Redo / Changes" },
                { value: "REDIRECTED", label: "Redirected" },
                { value: "NO_LINKS", label: "Published (No Links)" },
              ]}
            />

            {/* Site Filter */}
            <CustomSelect
              value={siteFilter}
              onChange={(val) => { setSiteFilter(val); setCurrentPage(1); }}
              placeholder="All Sites"
              className="w-full min-[420px]:w-38 shrink-0"
              minWidth={150}
              options={[
                { value: "", label: "All Sites" },
                ...uniqueSites.map((s) => ({ value: s, label: s })),
              ]}
            />

            {/* Product Type Filter */}
            <CustomSelect
              value={categoryFilter}
              onChange={(val) => { setCategoryFilter(val); setCurrentPage(1); }}
              placeholder="All Product Types"
              className="w-full min-[420px]:w-44 shrink-0"
              minWidth={165}
              options={[
                { value: "", label: "All Product Types" },
                ...categories.map((c) => ({ value: String(c.id), label: c.name })),
              ]}
            />

            {/* User Filter */}
            <CustomSelect
              value={userFilter}
              onChange={(val) => { setUserFilter(val); setCurrentPage(1); }}
              placeholder="All Users"
              className="w-full min-[420px]:w-38 shrink-0"
              minWidth={150}
              options={[
                { value: "", label: "All Users" },
                { value: "No User", label: "No User" },
                ...uniqueUsers.map((u) => ({ value: u, label: u })),
              ]}
            />

            {/* Native Product Filter */}
            <CustomSelect
              value={nativeFilter}
              onChange={(val) => { setNativeFilter(val); setCurrentPage(1); }}
              placeholder="All Products"
              className="w-full min-[420px]:w-38 shrink-0"
              minWidth={150}
              options={[
                { value: "", label: "All Products" },
                { value: "native", label: "Native Only" },
                { value: "non_native", label: "Standard Only" },
              ]}
            />

            {/* Reset Filters Action */}
            {activeFiltersCount > 0 && (
              <FilterResetButton onClick={handleResetFilters} activeCount={activeFiltersCount} />
            )}
          </div>
        }
      >
        <div className="flex flex-1 flex-wrap items-center gap-2.5 min-w-0">
          {/* Search */}
          <SearchInput
            value={search}
            onChange={(val) => { setSearch(val); setIsExact(false); setCurrentPage(1); }}
            onClear={() => { setSearch(""); setIsExact(false); router.replace("/products"); setCurrentPage(1); }}
            placeholder="Search products, slugs, sites, affiliates..."
            className="w-full sm:flex-1 sm:min-w-[220px] sm:max-w-md"
          />

          {isExact && search && (
            <div className="h-9 flex items-center gap-1.5 px-2.5 bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800 rounded-xl text-xs font-semibold shrink-0 shadow-2xs animate-fadeIn">
              <span>Exact Product Match</span>
              <button
                type="button"
                onClick={() => { setIsExact(false); router.replace(`/products?search=${encodeURIComponent(search)}`); }}
                className="text-teal-600 hover:text-teal-900 dark:hover:text-teal-100 text-[11px] underline ml-1 cursor-pointer"
              >
                Show all related
              </button>
            </div>
          )}
        </div>

        {/* Filter Date */}
        <div className="w-full sm:w-auto min-w-0">
          <DateRangePicker
            startDate={startDate}
            endDate={endDate}
            onChange={(start, end) => {
              setStartDate(start);
              setEndDate(end);
              setCurrentPage(1);
            }}
            placeholder="Filter Date"
            align="right"
            disableFutureDates={true}
            className="w-full sm:w-auto"
          />
        </div>
      </SearchFilterBar>

      {/* ─── TABLE CONTENT ─────────────────────────────────────── */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
        {loading && products.length === 0 ? (
          <div className="py-12">
            <LoadingScreen
              message="Loading products catalog..."
              subtext="Fetching indexed items, affiliate associations, and writer statuses"
              size="md"
            />
          </div>
        ) : activeTab === "products" ? (
          filtered.length === 0 ? (
            <div className="p-16 text-center">
              <p className="text-slate-500 dark:text-slate-400 font-medium">No products found</p>
            </div>
          ) : (
            <div className="overflow-x-auto scroll-smooth">
              <table className="w-full text-left border-collapse min-w-[1000px]">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-800/40">
                    <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 dark:text-slate-400">Product Name</th>
                    <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 dark:text-slate-400">Site Availability</th>
                    <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 dark:text-slate-400">Category</th>
                    <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 dark:text-slate-400">Product Type</th>
                    <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 dark:text-slate-400">Affiliate</th>
                    <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 dark:text-slate-400">Trend</th>
                    <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 dark:text-slate-400">Added By</th>
                    <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 dark:text-slate-400 text-center">Links</th>
                    <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 dark:text-slate-400">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100/70 dark:divide-slate-800/60">
                  {paginated.map((p: any) => {
                    const hasWriter = Boolean(p.article?.writer?.id || p.article?.writer?.name);
                    const rawStatus = normalizeArticleStatus(p.article?.status, p.article?.articleLink);
                    const isRedirected = rawStatus === "REDIRECTED" || (p.linkLogs && p.linkLogs.length > 0 && p.linkLogs.some((l: any) => l.status === "REDIRECTED"));
                    const status = isRedirected
                      ? "REDIRECTED"
                      : (!hasWriter && (rawStatus === "APPROVED" || rawStatus === "COMPLETED" || rawStatus === "IN_PROGRESS"))
                      ? "PENDING"
                      : rawStatus;

                    const isPublished = Boolean(p.article?.articleLink || rawStatus === "APPROVED" || rawStatus === "COMPLETED");
                    const hasLinks = p.linkLogs && p.linkLogs.length > 0 && p.linkLogs.some((l: any) => l.affiliateLink || (l.geos && l.geos.length > 0));
                    const isPublishedWithoutLinks = isPublished && !hasLinks;

                    const isTargetExactMatch = Boolean(isExact && search && (
                      (p.name && p.name.trim().toLowerCase() === search.trim().toLowerCase()) ||
                      (p.slug && p.slug.trim().toLowerCase() === search.trim().toLowerCase())
                    ));

                    return (
                      <tr
                        key={p.id}
                        className={`group relative hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors ${
                          isTargetExactMatch
                            ? "bg-teal-50/70 dark:bg-teal-950/40 ring-1 ring-teal-500/50"
                            : isPublishedWithoutLinks
                            ? "bg-rose-50/20 dark:bg-rose-950/20"
                            : ""
                        }`}
                      >
                        {/* Product Name */}
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => setSelectedProduct(p)}
                              className="text-xs font-semibold text-slate-900 dark:text-slate-100 hover:text-teal-600 dark:hover:text-teal-400 transition text-left cursor-pointer"
                              title="Click to view details"
                            >
                              {p.name}
                            </button>
                            {p.isNative && (
                              <span
                                className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-zinc-950 text-white dark:bg-[#1C222B] dark:text-[#F3F5F7] border border-zinc-950 dark:border-[#2A313B] shadow-2xs"
                                title="Native Product"
                              >
                                Native
                              </span>
                            )}
                            {isTargetExactMatch && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700">
                                Exact Match
                              </span>
                            )}
                            {(p.country || p.article?.country) && (
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800/60 shadow-2xs"
                                title={`Target Country: ${p.country || p.article?.country}${COUNTRY_NAMES[((p.country || p.article?.country) || "").toUpperCase()] ? ` (${COUNTRY_NAMES[((p.country || p.article?.country) || "").toUpperCase()]})` : ""}`}
                              >
                                <span>{getCountryFlag(p.country || p.article?.country || "")}</span>
                                <span className="uppercase">{p.country || p.article?.country}</span>
                              </span>
                            )}
                            {p.source && (
                              <span
                                className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800/60 shadow-2xs"
                                title={`Source: ${p.source}`}
                              >
                                {p.source}
                              </span>
                            )}
                            {p.targetSites && (
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/60 shadow-2xs"
                                title={`Researched Target Sites: ${p.targetSites}`}
                              >
                                <Globe className="w-2.5 h-2.5 text-amber-600 dark:text-amber-400" />
                                <span className="truncate max-w-[220px]">Targets: {p.targetSites}</span>
                              </span>
                            )}
                            {isPublishedWithoutLinks && (
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300"
                                title="Article published without affiliate links"
                              >
                                <AlertTriangle className="w-3 h-3 text-rose-600" />
                                No Links
                              </span>
                            )}
                            {isRedirected && (
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300/80 dark:border-amber-700/80 shadow-2xs"
                                title="Redirected Product"
                              >
                                <Share2 className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                                Redirected
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Site Availability: Numbers only (available in green, missing in red) */}
                        <td className="px-4 py-3.5">
                          <div
                            onClick={() => setSelectedProduct(p)}
                            className="inline-flex items-center gap-1.5 cursor-pointer group/avail"
                            title={`Network Availability: ${p.availableCount ?? 0} sites available, ${p.missingCount ?? 0} sites missing. Click to view or manage site network.`}
                          >
                            <span
                              className="inline-flex items-center justify-center min-w-[32px] px-2 py-0.5 rounded-md text-xs font-black bg-emerald-50 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-300/80 dark:border-emerald-700/80 shadow-2xs group-hover/avail:scale-105 transition-transform"
                              title={`${p.availableCount ?? 0} sites available`}
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mr-1.5"></span>
                              {p.availableCount ?? 0}
                            </span>
                            <span
                              className="inline-flex items-center justify-center min-w-[32px] px-2 py-0.5 rounded-md text-xs font-black bg-rose-50 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300 border border-rose-300/80 dark:border-rose-700/80 shadow-2xs group-hover/avail:scale-105 transition-transform"
                              title={`${p.missingCount ?? 0} sites missing`}
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 mr-1.5"></span>
                              {p.missingCount ?? 0}
                            </span>
                          </div>
                        </td>

                        {/* Category */}
                        <td className="px-4 py-3.5">
                          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                            {p.productCategory || "-"}
                          </span>
                        </td>

                        {/* Product Type */}
                        <td className="px-4 py-3.5">
                          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                            {p.category?.name || "Nutra"}
                          </span>
                        </td>

                        {/* Affiliate */}
                        <td className="px-4 py-3.5">
                          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                            {p.affiliateName && p.affiliateName.toLowerCase() !== "general"
                              ? p.affiliateName
                              : "No Affiliate"}
                          </span>
                        </td>

                        {/* Trend */}
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold ${
                              p.trendLevel === "HIGH" || !p.trendLevel
                                ? "bg-emerald-50 text-emerald-600 border border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60"
                                : p.trendLevel === "MODERATE"
                                ? "bg-amber-50 text-amber-600 border border-amber-200/80 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60"
                                : "bg-slate-50 text-slate-600 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
                            }`}
                          >
                            {(p.trendLevel === "HIGH" || !p.trendLevel) && <Flame className="w-3.5 h-3.5 text-emerald-500" />}
                            {p.trendLevel === "MODERATE" && <TrendingUp className="w-3.5 h-3.5 text-amber-500" />}
                            {p.trendLevel === "HIGH" || !p.trendLevel ? "High" : p.trendLevel === "MODERATE" ? "Moderate" : "Low"}
                          </span>
                        </td>

                        {/* Added By (fades on hover) */}
                        <td className="px-4 py-3.5 transition-opacity duration-200 lg:group-hover:opacity-0">
                          {p.addedBy?.name ? (
                            <>
                              <span className="text-xs font-medium text-slate-600 dark:text-slate-300 block">{p.addedBy.name}</span>
                              {p.addedBy?.role && (
                                <span className="text-[10px] text-slate-400 block">({p.addedBy.role.replace(/_/g, " ")})</span>
                              )}
                            </>
                          ) : (
                            <span className="text-xs font-medium italic text-slate-400 dark:text-slate-500 block">No User</span>
                          )}
                          {p.updatedBy?.name && (
                            <span
                              className="text-[9px] text-blue-600 dark:text-blue-400 block mt-0.5"
                              title={`${p.updatedBy.name !== p.addedBy?.name ? "Added to site by" : "Modified by"} ${p.updatedBy.name}${p.updatedBy.role ? ` (${p.updatedBy.role.replace(/_/g, " ")})` : ""}`}
                            >
                              {p.updatedBy.name !== p.addedBy?.name
                                ? `Added to site: ${p.updatedBy.name}`
                                : `Mod: ${p.updatedBy.name}`}
                            </span>
                          )}
                        </td>

                        {/* Links (fades on hover) */}
                        <td className="px-4 py-3.5 text-center transition-opacity duration-200 lg:group-hover:opacity-0">
                          {(() => {
                            const validLogs = (p.linkLogs || []).filter((l: any) => isValidLinkLog(l));
                            const geoCodes = Array.from(
                              new Set(validLogs.flatMap((l: any) => getValidLogGeos(l).map((g: any) => g.geo.toUpperCase())))
                            );
                            return (
                              <div className="inline-flex flex-col items-center gap-0.5">
                                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                                  {validLogs.length}
                                </span>
                                {geoCodes.length > 0 && (
                                  <span
                                    className="text-[9px] font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 px-1.5 py-0.2 rounded border border-indigo-200/70 dark:border-indigo-800/60 max-w-[90px] truncate"
                                    title={`Country links: ${geoCodes.join(", ")}`}
                                  >
                                    {geoCodes.join(", ")}
                                  </span>
                                )}
                              </div>
                            );
                          })()}
                        </td>

                        {/* Date & Hover Action Slider */}
                        <td className="px-4 py-3.5 relative whitespace-nowrap">
                          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 transition-opacity duration-200 lg:group-hover:opacity-0">
                            {formatTableDate(p.addedAt)}
                          </span>

                          {/* Action Slider Pill: visible inline on mobile/touch, hover slide-over on desktop */}
                          <div className="mt-1.5 flex flex-wrap items-center gap-2.5 lg:flex-nowrap lg:mt-0 lg:absolute lg:right-4 lg:top-1/2 lg:-translate-y-1/2 z-30 lg:gap-3.5 bg-white dark:bg-slate-800 border border-slate-200/90 dark:border-slate-700 shadow-xs lg:shadow-md rounded-xl px-2.5 lg:px-3.5 py-1 lg:py-1.5 lg:opacity-0 lg:translate-x-12 lg:pointer-events-none lg:group-hover:opacity-100 lg:group-hover:translate-x-0 lg:group-hover:pointer-events-auto transition-all duration-300 ease-out whitespace-nowrap">
                            {/* Preview */}
                            <button
                              type="button"
                              onClick={() => setSelectedProduct(p)}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
                              title="Preview Product"
                            >
                              <FileText className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
                              <span>Preview</span>
                            </button>

                            {/* Review if article exists for Admin/Team Lead */}
                            {p.article && (activeRole === "SUPER_ADMIN" || activeRole === "ADMIN" || activeRole === "TEAM_LEAD") && (
                              <Link
                                href={`/articles/${p.article.id}`}
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 transition"
                                title="Review Article"
                              >
                                <FileText className="w-3.5 h-3.5 text-indigo-500" />
                                <span>Review</span>
                              </Link>
                            )}

                            {/* Writer: Write / Taken */}
                            {(activeRole === "WRITER" || activeRole === "TEAM_LEAD") && (() => {
                              const myUserId = String(session?.user?.id || "");
                              const rowSiteArticles =
                                Array.isArray(p.siteArticles) && p.siteArticles.length > 0
                                  ? p.siteArticles
                                  : Array.isArray(p.articles) && p.articles.length > 0
                                  ? p.articles.map((art: any) => ({
                                      ...art,
                                      productId: p.id,
                                      siteId: p.siteId || p.site?.id,
                                      siteName: p.site?.name,
                                    }))
                                  : p.article
                                  ? [
                                      {
                                        ...p.article,
                                        productId: p.id,
                                        siteId: p.siteId || p.site?.id,
                                        siteName: p.site?.name,
                                      },
                                    ]
                                  : [];

                              const startableArticles = rowSiteArticles.filter((art: any) => {
                                const artNorm = normalizeArticleStatus(art.status, art.articleLink);
                                if (artNorm !== "PENDING") return false;
                                const assignedId = String(art.writerId || art.writer?.id || "");
                                if (assignedId && (!myUserId || assignedId !== myUserId)) return false;
                                const sameProductId = art.productId || p.id;
                                const heldSiblingOnSameProduct = Boolean(
                                  myUserId &&
                                    rowSiteArticles.some(
                                      (other: any) =>
                                        (other.productId || p.id) === sameProductId &&
                                        other.id !== art.id &&
                                        String(other.writerId || other.writer?.id || "") === myUserId &&
                                        ["IN_PROGRESS", "COMPLETED", "APPROVED", "REDO"].includes(
                                          normalizeArticleStatus(other.status, other.articleLink)
                                        )
                                    )
                                );
                                return !heldSiblingOnSameProduct;
                              });

                              const canWriteFromRow = startableArticles.length > 0;

                              return (
                                <button
                                  type="button"
                                  disabled={!canWriteFromRow}
                                  onClick={async (e) => {
                                    e.stopPropagation();
                                    if (!canWriteFromRow) return;
                                    if (startableArticles.length > 1) {
                                      setSelectedProduct(p);
                                      const distinctSiteCount = new Set(
                                        startableArticles.map((sa: any) => sa.siteId || sa.productId)
                                      ).size;
                                      toast(
                                        distinctSiteCount > 1
                                          ? "This product is available on multiple sites. Please choose which site you want to write on from the site cards."
                                          : "This product has multiple article slots (e.g. EN / DE). Please choose which slot to write from the site cards.",
                                        { icon: "🌐" }
                                      );
                                      return;
                                    }
                                    const targetArticle = startableArticles[0];
                                    try {
                                      const uId = session?.user?.id || 1;
                                      const res = await fetch(`/api/articles/${targetArticle.id}`, {
                                        method: "PATCH",
                                        headers: { "Content-Type": "application/json" },
                                        body: JSON.stringify({ status: "IN_PROGRESS", writerId: uId, callerId: uId }),
                                      });
                                      if (res.ok) {
                                        toast.success("Started! Navigating to tracker...");
                                        refreshProductsData(false);
                                        router.push("/#writer-tracker");
                                      } else {
                                        const err = await res.json();
                                        toast.error(err.error || "Failed to start writing");
                                      }
                                    } catch (err: any) {
                                      toast.error(err.message || "Failed to start writing");
                                    }
                                  }}
                                  className={`inline-flex items-center gap-1.5 text-xs font-semibold transition ${
                                    canWriteFromRow
                                      ? "text-teal-600 hover:text-teal-700 cursor-pointer"
                                      : "text-slate-400 cursor-not-allowed"
                                  }`}
                                >
                                  {canWriteFromRow ? (
                                    <>
                                      <PlayCircle className="w-3.5 h-3.5 text-teal-600" />
                                      <span>Write</span>
                                    </>
                                  ) : (
                                    <>
                                      <Lock className="w-3.5 h-3.5 text-slate-400" />
                                      <span>Taken</span>
                                    </>
                                  )}
                                </button>
                              );
                            })()}

                            {/* Edit */}
                            {canAddProduct && (
                              <button
                                type="button"
                                onClick={() => setEditingProduct(p)}
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-purple-600 dark:text-purple-400 hover:text-purple-700 dark:hover:text-purple-300 transition cursor-pointer"
                                title="Edit Product"
                              >
                                <Edit className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                                <span>Edit</span>
                              </button>
                            )}


                            {/* Link Issue Flag (if issue exists or to report) */}
                            {(() => {
                              const hasIssue = p.linkLogs?.some((l: any) => l.status === "ISSUE");
                              return (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReportingProduct(p);
                                    setIssueMessage("");
                                  }}
                                  title={hasIssue ? "Link issue flagged: Click to view/update" : "Report Link Issue"}
                                  className={`p-1 rounded transition cursor-pointer ${
                                    hasIssue ? "text-rose-600 animate-pulse bg-rose-50" : "text-slate-400 hover:text-amber-500"
                                  }`}
                                >
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                </button>
                              );
                            })()}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {renderPagination()}
            </div>
          )
        ) : (
          /* activeTab === "my-articles" */
          filteredMyArticles.length === 0 ? (
            <div className="p-16 text-center space-y-2">
              <FileText className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-slate-600 font-bold text-sm">No articles in your queue yet</p>
              <p className="text-slate-400 text-xs">Switch to &ldquo;All Products&rdquo; above and click &ldquo;Write&rdquo; to start your first article!</p>
            </div>
          ) : (
            <div className="overflow-x-auto scroll-smooth">
              <table className="w-full text-left border-collapse min-w-[1000px]">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-800/40">
                    <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 dark:text-slate-400">Article / Product</th>
                    <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 dark:text-slate-400">Site</th>
                    <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 dark:text-slate-400">Category</th>
                    <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 dark:text-slate-400">Product Type</th>
                    <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 dark:text-slate-400">Status</th>
                    <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 dark:text-slate-400">Article Link</th>
                    <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 dark:text-slate-400">Write Date</th>
                    <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 dark:text-slate-400">Publish / Added</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100/70 dark:divide-slate-800/60">
                  {paginatedMyArticles.map((a: any) => {
                    const status = a.status || "PENDING";
                    const matchingProd = products.find((p) => p.id === (a.productId || a.product?.id));
                    const prodLinkLogs = matchingProd?.linkLogs || a.product?.linkLogs || [];
                    const isPublished = Boolean(a.articleLink || status === "APPROVED" || status === "COMPLETED");
                    const hasLinks = prodLinkLogs.length > 0 && prodLinkLogs.some((l: any) => l.affiliateLink || (l.geos && l.geos.length > 0));
                    const isPublishedWithoutLinks = isPublished && !hasLinks;
                    const isTargetExactMatch = Boolean(isExact && search && (
                      (a.product?.name && a.product.name.trim().toLowerCase() === search.trim().toLowerCase()) ||
                      (a.product?.slug && a.product.slug.trim().toLowerCase() === search.trim().toLowerCase())
                    ));
                    return (
                      <tr
                        key={a.id}
                        className={`group relative hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors ${
                          isTargetExactMatch
                            ? "bg-teal-50/70 dark:bg-teal-950/40 ring-1 ring-teal-500/50"
                            : isPublishedWithoutLinks
                            ? "bg-rose-50/20 dark:bg-rose-950/20"
                            : ""
                        }`}
                      >
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => handleViewProductDetails(a)}
                              className="text-xs font-semibold text-slate-900 dark:text-slate-100 hover:text-teal-600 dark:hover:text-teal-400 transition text-left cursor-pointer"
                            >
                              {a.product?.name}
                            </button>
                            {isTargetExactMatch && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-teal-100 dark:bg-teal-900/60 text-teal-800 dark:text-teal-200 border border-teal-300 dark:border-teal-700">
                                Exact Match
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          {a.product?.site?.url ? (
                            <a
                              href={a.product.site.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1"
                            >
                              <span>{a.product.site.name}</span>
                              <ExternalLink className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                            </a>
                          ) : (
                            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">{a.product?.site?.name || "-"}</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                            {a.product?.productCategory || "-"}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                            {a.product?.category?.name || "Nutra"}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          {(() => {
                            const normalizedMyStatus = normalizeArticleStatus(a.status || status, a.articleLink);
                            return (
                              <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${STATUS_COLORS[normalizedMyStatus] || STATUS_COLORS.PENDING}`}>
                                {formatArticleStatusLabel(normalizedMyStatus)}
                              </span>
                            );
                          })()}
                        </td>
                        <td className="px-4 py-3.5">
                          {a.articleLink ? (
                            <a
                              href={a.articleLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline max-w-[140px] truncate"
                            >
                              <span>View Link</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          ) : (
                            <span className="text-xs text-slate-400 dark:text-slate-500 italic">Not submitted</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 transition-opacity duration-200 lg:group-hover:opacity-0">
                          <span
                            className="text-xs font-medium text-slate-500 dark:text-slate-400"
                            title={a.startedAt ? "Article Write Date" : "Last Updated"}
                          >
                            {formatTableDate(a.startedAt || a.updatedAt)}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 relative whitespace-nowrap">
                          <span
                            className="text-xs font-medium text-slate-500 dark:text-slate-400 transition-opacity duration-200 lg:group-hover:opacity-0"
                            title={a.completedAt || a.productCreatedAt ? "Publish Date" : "Product Added Date"}
                          >
                            {formatTableDate(a.completedAt || a.productCreatedAt || a.product?.addedAt)}
                          </span>

                          {/* Slider Action pill: visible inline on mobile/touch, hover slide-over on desktop */}
                          <div className="mt-1.5 flex flex-wrap items-center gap-2.5 lg:flex-nowrap lg:mt-0 lg:absolute lg:right-4 lg:top-1/2 lg:-translate-y-1/2 z-30 lg:gap-3.5 bg-white dark:bg-slate-800 border border-slate-200/90 dark:border-slate-700 shadow-xs lg:shadow-md rounded-xl px-2.5 lg:px-3.5 py-1 lg:py-1.5 lg:opacity-0 lg:translate-x-12 lg:pointer-events-none lg:group-hover:opacity-100 lg:group-hover:translate-x-0 lg:group-hover:pointer-events-auto transition-all duration-300 ease-out whitespace-nowrap">
                            {status === "IN_PROGRESS" || status === "REDO" ? (
                              <button
                                onClick={() => { router.push("/#writer-tracker"); }}
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 transition cursor-pointer"
                              >
                                <PlayCircle className="w-3.5 h-3.5" />
                                <span>Continue Writing</span>
                              </button>
                            ) : (
                              <Link
                                href={`/articles/${a.id}`}
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 transition"
                              >
                                <FileText className="w-3.5 h-3.5" />
                                <span>Review</span>
                              </Link>
                            )}

                            {a.product && (
                              <button
                                type="button"
                                onClick={() => handleViewProductDetails(a)}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-slate-900 transition cursor-pointer"
                                title="View Product Details"
                              >
                                <Info className="w-3.5 h-3.5 text-slate-500" />
                                <span>Details</span>
                              </button>
                            )}

                            {a.product && (
                              <button
                                type="button"
                                onClick={() => {
                                  setReportingProduct(a.product);
                                  setIssueMessage("");
                                }}
                                title="Report Link Issue"
                                className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-700 transition cursor-pointer"
                              >
                                <AlertTriangle className="w-3.5 h-3.5" />
                                <span>Issue</span>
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
          )
        )}
      </div>

      <AddProductModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSuccess={() => {
          setIsAddModalOpen(false);
          refreshProductsData(false);
        }}
        isProductResearch={true}
      />

      <EditProductModal
        isOpen={!!editingProduct}
        onClose={() => setEditingProduct(null)}
        onSuccess={() => {
          setEditingProduct(null);
          refreshProductsData(false);
        }}
        product={editingProduct}
      />

      <ImportProductModal
        isOpen={isImportModalOpen}
        onClose={() => {
          setIsImportModalOpen(false);
          refreshProductsData(false);
        }}
        onSuccess={() => {
          refreshProductsData(false);
        }}
        userId={session?.user?.id || ""}
      />

      {selectedProduct && (
        <AssignmentDetailsModal
          product={selectedProduct as any}
          currentUserRole={activeRole}
          currentUserId={session?.user?.id}
          onClose={() => setSelectedProduct(null)}
          onUpdate={() => refreshProductsData(false)}
          onReportIssue={(prod) => {
            setSelectedProduct(null);
            setReportingProduct(prod as any);
          }}
        />
      )}
      {/* Report Link Issue Modal */}
      {reportingProduct && (() => {
        const linkLogsWithRemarks = (reportingProduct.linkLogs || []).filter(
          (l: any) =>
            (l.status === "ISSUE" || (l.linkerRemarks && l.linkerRemarks.includes("[Flagged by"))) &&
            l.linkerRemarks &&
            l.linkerRemarks.trim().length > 0
        );
        const hasAnyBeforeRemark = linkLogsWithRemarks.length > 0;

        return (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 backdrop-blur-xs p-3 sm:p-4 animate-fadeIn">
            <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-lg p-4 sm:p-6 space-y-4 border border-slate-100 dark:border-slate-800 animate-scaleIn max-h-[92vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shadow-xs">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Report Link Issue</h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Alert linkers and admins about broken or invalid links</p>
                  </div>
                </div>
                <button
                  onClick={() => setReportingProduct(null)}
                  className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Product Info & Links Summary */}
              <div className="p-3.5 bg-[#FAF9F5] dark:bg-slate-800/70 rounded-xl border border-[#CBCBCB]/70 dark:border-slate-700 text-xs space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 font-medium block text-[11px]">Product:</span>{" "}
                    <strong className="text-slate-800 dark:text-slate-100 text-xs">{reportingProduct.name}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 font-medium block text-[11px]">Site:</span>{" "}
                    <strong className="text-slate-800 dark:text-slate-100 text-xs">{reportingProduct.site?.name}</strong>
                  </div>
                </div>
                {reportingProduct.affiliateName && (
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 font-medium">Affiliate:</span>{" "}
                    <strong className="text-slate-800 dark:text-slate-100">{reportingProduct.affiliateName}</strong>
                  </div>
                )}
                {reportingProduct.linkLogs && reportingProduct.linkLogs.length > 0 && (
                  <div className="pt-1 border-t border-slate-200/60 dark:border-slate-700">
                    <span className="text-slate-500 dark:text-slate-400 font-medium block text-[11px] mb-1">
                      Configured Links ({reportingProduct.linkLogs.length}):
                    </span>
                    <div className="space-y-1">
                      {reportingProduct.linkLogs.map((l: any, idx: number) => (
                        <div
                          key={l.id || idx}
                          className="flex items-center justify-between gap-2 p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-[11px]"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-bold text-slate-700 dark:text-slate-200 truncate">{l.affiliateName || "Link"}</span>
                            {l.affiliateLink && (
                              <a
                                href={l.affiliateLink}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[10px] text-blue-600 dark:text-sky-400 hover:underline truncate max-w-[180px] font-mono"
                              >
                                {l.affiliateLink}
                              </a>
                            )}
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${l.status === "ISSUE"
                                ? "bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60"
                                : l.status === "ACCEPTED"
                                  ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60"
                                  : "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/60"
                              }`}
                          >
                            {l.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Before Remarks */}
              {hasAnyBeforeRemark && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400" />
                      Before Remarks
                    </label>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 flex items-center gap-1">
                      Before Remark
                    </span>
                  </div>

                  <div className="max-h-52 overflow-y-auto space-y-2.5 p-3 bg-amber-50/50 dark:bg-amber-950/30 rounded-xl border border-amber-200/80 dark:border-amber-900/50 shadow-2xs">
                    {linkLogsWithRemarks.map((l: any, idx: number) => (
                      <div key={l.id || idx} className="space-y-1">
                        {linkLogsWithRemarks.length > 1 && (
                          <div className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                            <span className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-700 dark:text-slate-200">
                              {l.affiliateName || "Link"}
                            </span>
                            <span>•</span>
                            <span className="uppercase text-[9px] font-bold text-slate-500 dark:text-slate-400">Status: {l.status}</span>
                          </div>
                        )}
                        <FormattedRemarks remarks={l.linkerRemarks} date={l.updatedAt || l.addedAt} />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-[#4A4A4A] dark:text-slate-200 uppercase tracking-wider">
                    Issue Description <span className="text-rose-500">*</span>
                  </label>
                  {hasAnyBeforeRemark && (
                    <button
                      type="button"
                      onClick={() => {
                        const prev = linkLogsWithRemarks.map((l: any) => l.linkerRemarks).join("\n");
                        setIssueMessage((curr) => (curr ? `${curr}\n${prev}` : prev));
                      }}
                      className="text-[10px] font-semibold text-blue-600 dark:text-sky-400 hover:underline cursor-pointer"
                    >
                      Copy Before Remark
                    </button>
                  )}
                </div>
                <textarea
                  rows={4}
                  value={issueMessage}
                  onChange={(e) => setIssueMessage(e.target.value)}
                  placeholder="Describe the issue (e.g. 404 dead link, wrong redirect, expired offer, broken affiliate tag)..."
                  className="w-full px-3.5 py-2.5 bg-white dark:bg-slate-800 border border-[#CBCBCB] dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 shadow-2xs resize-none placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setReportingProduct(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer transition shadow-2xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={submittingIssue || !issueMessage.trim()}
                  onClick={async () => {
                    if (!issueMessage.trim()) return;
                    setSubmittingIssue(true);
                    try {
                      const res = await fetch(`/api/products/${reportingProduct.id}/report-link-issue`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ issueMessage: issueMessage.trim() }),
                      });
                      if (res.ok) {
                        toast.success("Link issue reported to linkers!");
                        setReportingProduct(null);
                        refreshProductsData();
                      } else {
                        const err = await res.json();
                        toast.error(err.error || "Failed to report issue");
                      }
                    } catch (err: any) {
                      toast.error(err.message || "Failed to report issue");
                    } finally {
                      setSubmittingIssue(false);
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 active:scale-98 text-white text-xs font-bold disabled:opacity-50 cursor-pointer transition shadow-xs flex items-center gap-1.5"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {submittingIssue ? "Reporting..." : "Send Report"}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

export default function ProductsPage() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <ProductsPageContent />
    </Suspense>
  );
}
