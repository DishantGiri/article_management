"use client";

import { useEffect, useState, useMemo, useCallback } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Tag,
  Package,
  Users,
  Award,
  Search,
  Plus,
  RefreshCw,
  Download,
  ExternalLink,
  ChevronRight,
  X,
  Filter,
  BarChart3,
  UserCheck,
  CheckCircle2,
  Calendar,
  Layers,
  ArrowUpDown,
  Edit2,
  Trash2,
  ShieldCheck,
  Check,
  CalendarDays,
  Clock,
} from "lucide-react";
import { toast } from "react-hot-toast";
import LoadingScreen from "@/components/LoadingScreen";
import ConfirmDialog from "@/components/ConfirmDialog";
import SearchInput from "@/components/SearchInput";
import { fuzzyMatchAny } from "@/lib/fuzzy";
import CustomDatePicker from "@/components/CustomDatePicker";
import CustomMonthPicker from "@/components/CustomMonthPicker";

interface LinkerContribution {
  userId: string;
  userName: string;
  userEmail?: string;
  userRole: string;
  count: number;
}

interface ProductItem {
  id: string;
  name: string;
  slug: string | null;
  siteName: string;
  addedByName: string;
  addedById: string;
  addedByRole: string;
  addedAt: string;
  updatedByName?: string | null;
  updatedById?: string | null;
  updatedByRole?: string | null;
  updatedAt?: string | null;
  previewLink: string | null;
  trendLink: string | null;
}

interface AffiliateData {
  id: string;
  name: string;
  ownerName?: string | null;
  owners?: Array<{ id: string; name: string }>;
  productCount: number;
  percentage: number;
  linkers: LinkerContribution[];
  products: ProductItem[];
}

interface AffiliateOwnerData {
  id: string;
  ownerName: string;
  affiliatesCount: number;
  affiliates: Array<{ id: string; name: string; productCount: number }>;
  productCount: number;
  percentage: number;
  products: ProductItem[];
}

interface LinkerSummary {
  userId: string;
  userName: string;
  userEmail?: string;
  userRole: string;
  totalProducts: number;
  affiliateProductsCount: number;
  affiliates: Array<{ name: string; count: number }>;
}

interface SiteItem {
  id: string;
  name: string;
}

interface StatsSummary {
  totalAffiliates: number;
  activeAffiliatesCount: number;
  totalOwners?: number;
  unownedAffiliatesCount?: number;
  totalAffiliateProducts: number;
  totalAllProducts: number;
  unassignedProductsCount: number;
  totalContributingLinkers: number;
  topAffiliate: {
    name: string;
    count: number;
    percentage: number;
  } | null;
}

type TimePeriod = "all" | "today" | "yesterday" | "this_week" | "this_month" | "last_month" | "custom";

export default function AffiliatesPage() {
  const { data: session, status } = useSession();
  const router = useRouter();

  const userRole = session?.user?.role || "USER";
  const canAccess =
    userRole === "SUPER_ADMIN" || userRole === "ADMIN" || userRole === "LINKER";

  const [loading, setLoading] = useState(true);
  const [hasLoadedInitial, setHasLoadedInitial] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [summary, setSummary] = useState<StatsSummary | null>(null);
  const [affiliates, setAffiliates] = useState<AffiliateData[]>([]);
  const [owners, setOwners] = useState<AffiliateOwnerData[]>([]);
  const [allOwners, setAllOwners] = useState<Array<{ id: string; name: string }>>([]);
  const [linkers, setLinkers] = useState<LinkerSummary[]>([]);
  const [sites, setSites] = useState<SiteItem[]>([]);

  // Filter States
  const [activeTab, setActiveTab] = useState<"affiliates" | "owners" | "linkers">("affiliates");
  const [search, setSearch] = useState("");
  const [selectedSiteId, setSelectedSiteId] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"count" | "name">("count");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");

  // Date Filter States (Daily & Monthly)
  const [timePeriod, setTimePeriod] = useState<TimePeriod>("all");
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [selectedDay, setSelectedDay] = useState<string>("");
  const [selectedMonth, setSelectedMonth] = useState<string>("");
  const [customStart, setCustomStart] = useState<string>("");
  const [customEnd, setCustomEnd] = useState<string>("");

  // Product Inspection Modal
  const [inspectModal, setInspectModal] = useState<{
    isOpen: boolean;
    title: string;
    subtitle: string;
    products: ProductItem[];
  }>({
    isOpen: false,
    title: "",
    subtitle: "",
    products: [],
  });
  const [modalSearch, setModalSearch] = useState("");

  // Add / Edit Affiliate Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingAffiliate, setEditingAffiliate] = useState<{ id: string; name: string } | null>(null);
  const [affiliateFormName, setAffiliateFormName] = useState("");
  const [selectedOwnerIds, setSelectedOwnerIds] = useState<string[]>([]);
  const [ownerDropdownOpen, setOwnerDropdownOpen] = useState(false);
  const [ownerDropdownSearch, setOwnerDropdownSearch] = useState("");
  const [inlineNewOwner, setInlineNewOwner] = useState("");
  const [addingSubmitting, setAddingSubmitting] = useState(false);

  // Add / Edit Standalone Affiliate Owner Modal State
  const [showOwnerModal, setShowOwnerModal] = useState(false);
  const [editingOwner, setEditingOwner] = useState<{ id: string; name: string } | null>(null);
  const [ownerFormName, setOwnerFormName] = useState("");
  const [savingOwner, setSavingOwner] = useState(false);

  // Delete Confirm State
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{ id: string; name: string; kind: "affiliate" | "owner" } | null>(null);

  const formatYMD = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  };

  const handlePeriodChange = (period: TimePeriod) => {
    setTimePeriod(period);
    const now = new Date();

    if (period === "all") {
      setStartDate("");
      setEndDate("");
      setSelectedDay("");
      setSelectedMonth("");
    } else if (period === "today") {
      const todayStr = formatYMD(now);
      setStartDate(todayStr);
      setEndDate(todayStr);
      setSelectedDay(todayStr);
    } else if (period === "yesterday") {
      const yesterday = new Date(now);
      yesterday.setDate(yesterday.getDate() - 1);
      const yStr = formatYMD(yesterday);
      setStartDate(yStr);
      setEndDate(yStr);
      setSelectedDay(yStr);
    } else if (period === "this_week") {
      const day = now.getDay();
      const diffToMonday = now.getDate() - day + (day === 0 ? -6 : 1);
      const monday = new Date(now);
      monday.setDate(diffToMonday);
      setStartDate(formatYMD(monday));
      setEndDate(formatYMD(now));
    } else if (period === "this_month") {
      const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
      const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      setStartDate(formatYMD(firstDay));
      setEndDate(formatYMD(lastDay));
      setSelectedMonth(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`);
    } else if (period === "last_month") {
      const firstDay = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const lastDay = new Date(now.getFullYear(), now.getMonth(), 0);
      setStartDate(formatYMD(firstDay));
      setEndDate(formatYMD(lastDay));
      setSelectedMonth(`${firstDay.getFullYear()}-${String(firstDay.getMonth() + 1).padStart(2, "0")}`);
    } else if (period === "custom") {
      if (customStart && customEnd) {
        setStartDate(customStart);
        setEndDate(customEnd);
      }
    }
  };

  const handleSpecificDayChange = (dayStr: string) => {
    setSelectedDay(dayStr);
    if (dayStr) {
      setStartDate(dayStr);
      setEndDate(dayStr);
    }
  };

  const handleSpecificMonthChange = (monthStr: string) => {
    setSelectedMonth(monthStr);
    if (monthStr) {
      const [year, month] = monthStr.split("-").map(Number);
      const firstDay = new Date(year, month - 1, 1);
      const lastDay = new Date(year, month, 0);
      setStartDate(formatYMD(firstDay));
      setEndDate(formatYMD(lastDay));
    }
  };

  const handleApplyCustomDates = () => {
    if (!customStart) {
      toast.error("Please pick a start date");
      return;
    }
    if (customEnd && customStart > customEnd) {
      toast.error("Start date cannot be after end date");
      return;
    }
    setStartDate(customStart);
    setEndDate(customEnd || customStart);
  };

  const fetchStats = async (isSilent = false) => {
    if (!hasLoadedInitial && !isSilent) setLoading(true);
    else setRefreshing(true);

    try {
      const url = new URL("/api/affiliates/stats", window.location.origin);
      if (selectedSiteId && selectedSiteId !== "all") {
        url.searchParams.set("siteId", selectedSiteId);
      }
      if (startDate) {
        url.searchParams.set("startDate", startDate);
      }
      if (endDate) {
        url.searchParams.set("endDate", endDate);
      }

      const res = await fetch(url.toString());
      if (res.status === 403 || res.status === 401) {
        toast.error("You do not have permission to view affiliate statistics.");
        router.push("/");
        return;
      }

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load affiliate analytics");

      setSummary(data.summary);
      setAffiliates(data.affiliates || []);
      setOwners(data.owners || []);
      setAllOwners(data.allOwners || []);
      setLinkers(data.linkers || []);
      setSites(data.sites || []);
    } catch (err: any) {
      toast.error(err.message || "Failed to fetch affiliate statistics");
    } finally {
      setLoading(false);
      setRefreshing(false);
      setHasLoadedInitial(true);
    }
  };

  useEffect(() => {
    if (status === "loading") return;
    if (!canAccess) {
      router.push("/");
      return;
    }
    fetchStats(hasLoadedInitial);
  }, [status, selectedSiteId, startDate, endDate]);

  // Filtered & Sorted Affiliates
  const filteredAffiliates = useMemo(() => {
    let result = [...affiliates];

    if (search.trim()) {
      result = result.filter((a) =>
        fuzzyMatchAny([a.name, a.ownerName || "", ...a.linkers.map((l) => l.userName)], search)
      );
    }

    result.sort((a, b) => {
      if (sortBy === "count") {
        return sortOrder === "desc"
          ? b.productCount - a.productCount
          : a.productCount - b.productCount;
      }
      return sortOrder === "desc"
        ? b.name.localeCompare(a.name)
        : a.name.localeCompare(b.name);
    });

    return result;
  }, [affiliates, search, sortBy, sortOrder]);

  // Filtered & Sorted Linkers
  const filteredLinkers = useMemo(() => {
    let result = [...linkers];

    if (search.trim()) {
      result = result.filter((l) =>
        fuzzyMatchAny(
          [l.userName, l.userEmail, ...l.affiliates.map((aff) => aff.name)],
          search
        )
      );
    }

    result.sort((a, b) => {
      if (sortBy === "count") {
        return sortOrder === "desc"
          ? b.affiliateProductsCount - a.affiliateProductsCount
          : a.affiliateProductsCount - b.affiliateProductsCount;
      }
      return sortOrder === "desc"
        ? b.userName.localeCompare(a.userName)
        : a.userName.localeCompare(b.userName);
    });

    return result;
  }, [linkers, search, sortBy, sortOrder]);

  // Filtered & Sorted Affiliate Owners
  const filteredOwners = useMemo(() => {
    let result = [...owners];

    if (search.trim()) {
      result = result.filter((o) =>
        fuzzyMatchAny([o.ownerName, ...o.affiliates.map((a) => a.name)], search)
      );
    }

    result.sort((a, b) => {
      if (sortBy === "count") {
        return sortOrder === "desc"
          ? b.productCount - a.productCount
          : a.productCount - b.productCount;
      }
      return sortOrder === "desc"
        ? b.ownerName.localeCompare(a.ownerName)
        : a.ownerName.localeCompare(b.ownerName);
    });

    return result;
  }, [owners, search, sortBy, sortOrder]);

  const openCreateAffiliateModal = () => {
    setEditingAffiliate(null);
    setAffiliateFormName("");
    setSelectedOwnerIds([]);
    setOwnerDropdownOpen(false);
    setOwnerDropdownSearch("");
    setInlineNewOwner("");
    setShowAddModal(true);
  };

  const openEditAffiliateModal = (aff: AffiliateData) => {
    setEditingAffiliate({ id: aff.id, name: aff.name });
    setAffiliateFormName(aff.name);
    const ids =
      aff.owners && aff.owners.length > 0
        ? aff.owners.map((o) => o.id)
        : aff.ownerName
        ? aff.ownerName
            .split(",")
            .map((s) => s.trim().toLowerCase())
            .map((nm) => allOwners.find((o) => o.name.trim().toLowerCase() === nm)?.id)
            .filter((x): x is string => Boolean(x))
        : [];
    setSelectedOwnerIds(ids);
    setOwnerDropdownOpen(false);
    setOwnerDropdownSearch("");
    setInlineNewOwner("");
    setShowAddModal(true);
  };

  const toggleOwnerSelection = (ownerId: string) => {
    setSelectedOwnerIds((prev) =>
      prev.includes(ownerId) ? prev.filter((id) => id !== ownerId) : [...prev, ownerId]
    );
  };

  const handleQuickCreateOwner = async () => {
    const trimmed = inlineNewOwner.trim().replace(/\s+/g, " ");
    if (!trimmed) return;
    setSavingOwner(true);
    try {
      const res = await fetch("/api/affiliate-owners", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create owner");
      setAllOwners((prev) => [...prev, { id: data.id, name: data.name }].sort((a, b) => a.name.localeCompare(b.name)));
      setSelectedOwnerIds((prev) => (prev.includes(data.id) ? prev : [...prev, data.id]));
      setInlineNewOwner("");
      toast.success(`Owner "${data.name}" created and selected`);
      fetchStats(true);
    } catch (err: any) {
      toast.error(err.message || "Failed to create owner");
    } finally {
      setSavingOwner(false);
    }
  };

  // Handle Add / Update Affiliate Network + Multi-Selected Owners
  const handleSaveAffiliate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = affiliateFormName.trim().replace(/\s+/g, " ");
    if (!trimmed) {
      toast.error("Affiliate Name is required.");
      return;
    }

    if (!/^[a-zA-Z0-9 ]+$/.test(trimmed)) {
      toast.error("Special characters are not allowed. Only letters, numbers, and spaces are permitted.");
      return;
    }

    setAddingSubmitting(true);
    try {
      const isEditing = Boolean(editingAffiliate);
      const isUnregistered = Boolean(editingAffiliate?.id?.startsWith("unregistered:"));
      const endpoint =
        !isEditing || isUnregistered
          ? "/api/affiliates"
          : `/api/affiliates/${editingAffiliate!.id}`;
      const method = !isEditing || isUnregistered ? "POST" : "PATCH";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmed,
          ownerIds: selectedOwnerIds,
          ...(isUnregistered ? { upsertOwner: true } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save affiliate");

      toast.success(isEditing ? `Affiliate "${trimmed}" updated!` : `Affiliate "${trimmed}" added successfully!`);
      setShowAddModal(false);
      setEditingAffiliate(null);
      fetchStats(true);
    } catch (err: any) {
      toast.error(err.message || "Failed to save affiliate");
    } finally {
      setAddingSubmitting(false);
    }
  };

  // Handle Create / Rename Standalone Affiliate Owner
  const handleSaveOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = ownerFormName.trim().replace(/\s+/g, " ");
    if (!trimmed) {
      toast.error("Affiliate Owner Name is required.");
      return;
    }
    setSavingOwner(true);
    try {
      const isEdit = Boolean(editingOwner);
      const res = await fetch(
        isEdit ? `/api/affiliate-owners/${editingOwner!.id}` : "/api/affiliate-owners",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: trimmed }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save affiliate owner");

      toast.success(isEdit ? `Owner updated to "${trimmed}"` : `Affiliate Owner "${trimmed}" created!`);
      setShowOwnerModal(false);
      setEditingOwner(null);
      setOwnerFormName("");
      fetchStats(true);
    } catch (err: any) {
      toast.error(err.message || "Failed to save affiliate owner");
    } finally {
      setSavingOwner(false);
    }
  };

  // Handle Delete Affiliate or Owner
  const handleDeleteAffiliate = (id: string, name: string) => {
    setPendingDelete({ id, name, kind: "affiliate" });
    setConfirmOpen(true);
  };

  const handleDeleteOwner = (id: string, name: string) => {
    setPendingDelete({ id, name, kind: "owner" });
    setConfirmOpen(true);
  };

  const doDeleteAffiliateOrOwner = async () => {
    if (!pendingDelete) return;
    const { id, name, kind } = pendingDelete;
    try {
      const url = kind === "owner" ? `/api/affiliate-owners/${id}` : `/api/affiliates/${id}`;
      const res = await fetch(url, { method: "DELETE" });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || "Failed to delete");
      }
      toast.success(`"${name}" deleted.`);
      fetchStats(true);
    } catch (err: any) {
      toast.error(err.message || "Failed to delete");
    }
  };

  // Export CSV
  const handleExportCSV = () => {
    const dateSuffix = startDate ? `_${startDate}_to_${endDate || startDate}` : "_all_time";
    if (activeTab === "affiliates") {
      let csv = "Affiliate Name,Affiliate Owner,Total Products,Share (%),Contributing Linkers & Counts\n";
      filteredAffiliates.forEach((a) => {
        const linkersStr = a.linkers.map((l) => `${l.userName} (${l.count})`).join(" | ");
        csv += `"${a.name}","${a.ownerName || ""}",${a.productCount},${a.percentage}%,"${linkersStr}"\n`;
      });
      downloadCSV(csv, `affiliate_product_volume${dateSuffix}.csv`);
    } else if (activeTab === "owners") {
      let csv = "Affiliate Owner,Networks Owned,Total Products,Share (%),Affiliate Breakdown\n";
      filteredOwners.forEach((o) => {
        const netStr = o.affiliates.map((aff) => `${aff.name} (${aff.productCount})`).join(" | ");
        csv += `"${o.ownerName}",${o.affiliatesCount},${o.productCount},${o.percentage}%,"${netStr}"\n`;
      });
      downloadCSV(csv, `affiliate_owners${dateSuffix}.csv`);
    } else {
      let csv = "Linker Name,Role,Affiliate Products,Total Products,Affiliate Breakdown\n";
      filteredLinkers.forEach((l) => {
        const affStr = l.affiliates.map((aff) => `${aff.name} (${aff.count})`).join(" | ");
        csv += `"${l.userName}","${l.userRole}",${l.affiliateProductsCount},${l.totalProducts},"${affStr}"\n`;
      });
      downloadCSV(csv, `linker_affiliate_contributions${dateSuffix}.csv`);
    }
  };

  const downloadCSV = (csvContent: string, fileName: string) => {
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("CSV exported successfully!");
  };

  // Human-readable date period label for active filter display
  const activePeriodLabel = useMemo(() => {
    if (timePeriod === "all") return null;
    if (timePeriod === "today") {
      return selectedDay
        ? `Daily (${new Date(selectedDay + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })})`
        : "Daily (Today)";
    }
    if (timePeriod === "yesterday") return "Yesterday";
    if (timePeriod === "this_week") return "This Week";
    if (timePeriod === "this_month") {
      if (selectedMonth) {
        const [y, m] = selectedMonth.split("-").map(Number);
        const d = new Date(y, m - 1, 1);
        return `Monthly (${d.toLocaleDateString("en-US", { month: "long", year: "numeric" })})`;
      }
      return "Monthly (This Month)";
    }
    if (timePeriod === "last_month") return "Monthly (Last Month)";
    if (timePeriod === "custom") {
      return `Custom: ${startDate || "Start"} to ${endDate || "End"}`;
    }
    return null;
  }, [timePeriod, selectedDay, selectedMonth, startDate, endDate]);

  if (!hasLoadedInitial && (loading || status === "loading")) {
    return (
      <div className="min-h-screen bg-[#FAF9F5] dark:bg-slate-950 p-4 sm:p-8 flex items-center justify-center">
        <LoadingScreen message="Loading affiliate insights & products..." size="lg" />
      </div>
    );
  }

  return (
    <div className="min-h-screen max-w-[1600px] mx-auto bg-[#FAF9F5] dark:bg-slate-950 p-4 sm:p-6 lg:p-8 space-y-6 transition-colors relative">
      {/* Sleek inline refresh indicator */}
      {refreshing && (
        <div className="fixed top-0 left-0 right-0 z-50 h-1 bg-blue-100 dark:bg-blue-950 overflow-hidden">
          <div className="h-full bg-blue-600 animate-pulse w-full" />
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#6D8196]/15 dark:bg-[#6D8196]/30 border border-[#6D8196]/30 dark:border-[#6D8196]/50 flex items-center justify-center text-[#3D4F61] dark:text-sky-300">
              <Tag className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight flex flex-wrap items-center gap-2">
                <span>Affiliate Details & Product Insights</span>
                <span className="text-xs px-2.5 py-0.5 rounded-full font-extrabold bg-[#6D8196]/15 text-[#3D4F61] dark:text-sky-300 border border-[#6D8196]/30">
                  {summary?.totalAffiliateProducts || 0} Products
                </span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Track how many products are added from each affiliate network and inspect who added or modified each product.
              </p>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => fetchStats(true)}
            disabled={refreshing}
            className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-700/60 transition flex items-center gap-1.5 shadow-2xs cursor-pointer"
            title="Refresh Data"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-blue-500" : ""}`} />
            <span>{refreshing ? "Refreshing..." : "Refresh"}</span>
          </button>

          <button
            type="button"
            onClick={handleExportCSV}
            className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-700/60 transition flex items-center gap-1.5 shadow-2xs cursor-pointer"
            title="Export CSV"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setEditingOwner(null);
              setOwnerFormName("");
              setShowOwnerModal(true);
            }}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition flex items-center gap-1.5 cursor-pointer"
          >
            <UserCheck className="w-4 h-4" />
            <span>Add Owner</span>
          </button>

          <button
            type="button"
            onClick={openCreateAffiliateModal}
            className="px-4 py-2 rounded-xl bg-[#6D8196] hover:bg-[#5A6D81] text-white text-xs font-bold shadow-xs transition flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Affiliate</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 transition-opacity duration-200 ${refreshing ? "opacity-75" : "opacity-100"}`}>
        {/* Total Affiliate Products */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
              Total Affiliate Products
            </span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-extrabold text-slate-900 dark:text-slate-100">
                {summary?.totalAffiliateProducts || 0}
              </span>
              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                {summary?.totalAllProducts
                  ? `${Math.round(((summary.totalAffiliateProducts || 0) / summary.totalAllProducts) * 100)}% of total`
                  : "Active"}
              </span>
            </div>
            <span className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 block">
              {activePeriodLabel ? `In ${activePeriodLabel}` : `Across ${summary?.activeAffiliatesCount || 0} active networks`}
            </span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <Package className="w-6 h-6" />
          </div>
        </div>

        {/* Top Affiliate Network */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
              Top Affiliate Network
            </span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-lg font-extrabold text-slate-900 dark:text-slate-100 truncate max-w-[150px]" title={summary?.topAffiliate?.name || "None"}>
                {summary?.topAffiliate?.name || "N/A"}
              </span>
              {summary?.topAffiliate && (
                <span className="text-xs font-extrabold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 rounded-full border border-indigo-200 dark:border-indigo-800">
                  {summary.topAffiliate.count} prods
                </span>
              )}
            </div>
            <span className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 block">
              {summary?.topAffiliate ? `${summary.topAffiliate.percentage}% of volume` : "No products mapped"}
            </span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-900 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <Award className="w-6 h-6" />
          </div>
        </div>

        {/* Registered Affiliate Networks */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
              Affiliate Networks
            </span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-extrabold text-slate-900 dark:text-slate-100">
                {summary?.totalAffiliates || 0}
              </span>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Registered
              </span>
            </div>
            <span className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 block">
              {summary?.activeAffiliatesCount || 0} with products in period
            </span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-900 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <Tag className="w-6 h-6" />
          </div>
        </div>

        {/* Contributing Linkers */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
              Contributing Linkers
            </span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-extrabold text-slate-900 dark:text-slate-100">
                {summary?.totalContributingLinkers || 0}
              </span>
              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                Active
              </span>
            </div>
            <span className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 block">
              Users adding affiliate products
            </span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-900 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Users className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Navigation Tabs & Controls */}
      <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
        {/* Row 1: Switcher Tabs + Period Filter Dropdown + Site Filter + Sort */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          {/* Main Switcher Tabs */}
          <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl shrink-0 flex-wrap">
            <button
              type="button"
              onClick={() => setActiveTab("affiliates")}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
                activeTab === "affiliates"
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <Tag className="w-3.5 h-3.5 text-blue-500" />
              <span>By Affiliate Network ({filteredAffiliates.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("owners")}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
                activeTab === "owners"
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <UserCheck className="w-3.5 h-3.5 text-indigo-500" />
              <span>Affiliate Owners ({filteredOwners.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("linkers")}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
                activeTab === "linkers"
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <Users className="w-3.5 h-3.5 text-emerald-500" />
              <span>By Linker Contributions ({filteredLinkers.length})</span>
            </button>
          </div>

          {/* Date Filter & Site Filter Controls */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {/* Period Filter Dropdown (Daily / Monthly / All Time) */}
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-400 dark:text-slate-500 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-blue-500" />
                <span>Period:</span>
              </span>
              <select
                value={timePeriod}
                onChange={(e) => handlePeriodChange(e.target.value as TimePeriod)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/30 cursor-pointer shadow-2xs"
              >
                <option value="all">All Time</option>
                <option value="today">Daily (Today)</option>
                <option value="yesterday">Yesterday</option>
                <option value="this_week">This Week</option>
                <option value="this_month">Monthly (This Month)</option>
                <option value="last_month">Last Month</option>
                <option value="custom">Custom Date Range...</option>
              </select>
            </div>

            {/* Site selector */}
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-400 dark:text-slate-500">Site:</span>
              <select
                value={selectedSiteId}
                onChange={(e) => setSelectedSiteId(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/30 cursor-pointer shadow-2xs"
              >
                <option value="all">All Sites</option>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Sort toggle */}
            <button
              type="button"
              onClick={() => setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"))}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/60 transition cursor-pointer shadow-2xs"
              title={`Sorting ${sortOrder === "desc" ? "Highest to Lowest" : "Lowest to Highest"}`}
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Row 2: Quick Filter Chips + Day / Month Pickers (When active) */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          {/* Quick Preset Buttons */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mr-1">
              Quick Filter:
            </span>
            <button
              type="button"
              onClick={() => handlePeriodChange("all")}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                timePeriod === "all"
                  ? "bg-blue-600 text-white shadow-xs font-bold"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              }`}
            >
              All Time
            </button>
            <button
              type="button"
              onClick={() => handlePeriodChange("today")}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center gap-1 ${
                timePeriod === "today"
                  ? "bg-blue-600 text-white shadow-xs font-bold"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              }`}
            >
              <CalendarDays className="w-3 h-3" />
              <span>Daily (Today)</span>
            </button>
            <button
              type="button"
              onClick={() => handlePeriodChange("this_month")}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center gap-1 ${
                timePeriod === "this_month"
                  ? "bg-blue-600 text-white shadow-xs font-bold"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              }`}
            >
              <Calendar className="w-3 h-3" />
              <span>Monthly (This Month)</span>
            </button>
            <button
              type="button"
              onClick={() => handlePeriodChange("last_month")}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                timePeriod === "last_month"
                  ? "bg-blue-600 text-white shadow-xs font-bold"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              }`}
            >
              Last Month
            </button>
            <button
              type="button"
              onClick={() => setTimePeriod("custom")}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                timePeriod === "custom"
                  ? "bg-blue-600 text-white shadow-xs font-bold"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              }`}
            >
              Custom Range
            </button>
          </div>

          {/* Contextual Date/Month Pickers (Custom components) */}
          <div className="flex flex-wrap items-center gap-2">
            {/* If Daily / Today is selected, allow picking any specific day or date range */}
            {timePeriod === "today" && (
              <div className="flex items-center gap-1.5 bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 px-2.5 py-1 rounded-xl">
                <span className="text-[11px] font-bold text-blue-700 dark:text-blue-300">Date Range:</span>
                <CustomDatePicker
                  startDate={startDate}
                  endDate={endDate}
                  onRangeChange={(s, e) => {
                    setStartDate(s);
                    setEndDate(e);
                    if (s && e && s !== e) {
                      setTimePeriod("custom");
                    } else if (s) {
                      setSelectedDay(s);
                    } else {
                      setTimePeriod("all");
                    }
                  }}
                  align="right"
                />
              </div>
            )}

            {/* If Monthly / This Month is selected, allow picking any specific month */}
            {timePeriod === "this_month" && (
              <div className="flex items-center gap-1.5 bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 px-2.5 py-1 rounded-xl">
                <span className="text-[11px] font-bold text-blue-700 dark:text-blue-300">Pick Month:</span>
                <CustomMonthPicker
                  value={selectedMonth || `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}`}
                  onChange={(m) => handleSpecificMonthChange(m)}
                  align="right"
                />
              </div>
            )}

            {/* If Custom is selected, show interactive Custom Range picker */}
            {timePeriod === "custom" && (
              <div className="flex items-center gap-1.5 bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 px-2.5 py-1 rounded-xl">
                <span className="text-[11px] font-bold text-blue-700 dark:text-blue-300">Select Range:</span>
                <CustomDatePicker
                  startDate={startDate}
                  endDate={endDate}
                  onRangeChange={(s, e) => {
                    setStartDate(s);
                    setEndDate(e);
                    if (!s && !e) setTimePeriod("all");
                  }}
                  placeholder="Click to pick date range"
                  align="right"
                />
              </div>
            )}
          </div>
        </div>

        {/* Active Filter Notification Badge (If date filtered) */}
        {activePeriodLabel && (
          <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-900/60 text-xs">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span className="font-semibold text-blue-900 dark:text-blue-200">
                Filtered by: <strong>{activePeriodLabel}</strong>
              </span>
              <span className="text-[11px] text-blue-700 dark:text-blue-300 bg-blue-100 dark:bg-blue-900/80 px-2 py-0.5 rounded-full font-bold">
                {summary?.totalAffiliateProducts || 0} Products Added
              </span>
            </div>
            <button
              type="button"
              onClick={() => handlePeriodChange("all")}
              className="text-xs text-blue-700 dark:text-blue-300 hover:underline font-bold flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Clear Date Filter</span>
            </button>
          </div>
        )}

        {/* Search Bar */}
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder={
            activeTab === "affiliates"
              ? "Search affiliate networks, owners, linkers..."
              : activeTab === "owners"
              ? "Search affiliate owners or their networks..."
              : "Search linkers, email, affiliates..."
          }
          className="w-full"
        />
      </div>

      {/* TAB 1: BY AFFILIATE NETWORK */}
      {activeTab === "affiliates" && (
        <div className={`space-y-4 transition-opacity duration-200 ${refreshing ? "opacity-75" : "opacity-100"}`}>
          {filteredAffiliates.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-12 text-center border border-slate-200/80 dark:border-slate-800">
              <Tag className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
              <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200">No Affiliate Networks Found</h3>
              <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                No affiliates match your current search or date criteria. Try adjusting the date filter or search term.
              </p>
              {activePeriodLabel && (
                <button
                  type="button"
                  onClick={() => handlePeriodChange("all")}
                  className="mt-3 px-3.5 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-300 text-xs font-bold hover:bg-blue-100 transition cursor-pointer"
                >
                  Clear Date Filter
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredAffiliates.map((aff) => {
                const displayOwners =
                  aff.owners && aff.owners.length > 0
                    ? aff.owners.map((o) => o.name)
                    : aff.ownerName
                    ? aff.ownerName
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean)
                    : [];

                return (
                  <div
                    key={aff.id || aff.name}
                    className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs hover:shadow-md transition-all duration-200 flex flex-col justify-between gap-4 group"
                  >
                    <div>
                      {/* Card Header: Affiliate Name & Owners */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold text-xs shrink-0">
                            {aff.name.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 truncate">
                              <span>{aff.name}</span>
                            </h3>
                            <div className="flex items-center gap-1 flex-wrap mt-1">
                              {displayOwners.length > 0 ? (
                                displayOwners.map((ownerLabel) => (
                                  <span
                                    key={ownerLabel}
                                    className="inline-flex items-center gap-1 px-2 py-0.2 rounded-md text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800/60"
                                  >
                                    <UserCheck className="w-2.5 h-2.5" />
                                    <span>{ownerLabel}</span>
                                  </span>
                                ))
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => openEditAffiliateModal(aff)}
                                  className="inline-flex items-center gap-1 px-2 py-0.2 rounded-md text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-indigo-600 border border-dashed border-slate-300 dark:border-slate-700 transition cursor-pointer"
                                >
                                  <Plus className="w-2.5 h-2.5" />
                                  <span>Select Owner</span>
                                </button>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Top Badge: Product Count */}
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className={`px-2.5 py-1 rounded-full text-xs font-extrabold border ${
                            aff.productCount > 0
                              ? "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800"
                              : "bg-slate-50 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700"
                          }`}>
                            {aff.productCount} {aff.productCount === 1 ? "Product" : "Products"}
                          </span>
                        </div>
                      </div>

                      {/* Percentage Bar */}
                      <div className="mt-3.5 space-y-1">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          <span>Share of Volume</span>
                          <span className="font-extrabold text-slate-800 dark:text-slate-200">{aff.percentage}%</span>
                        </div>
                        <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-blue-500 to-indigo-600 rounded-full transition-all duration-500"
                            style={{ width: `${Math.max(aff.percentage, aff.productCount > 0 ? 3 : 0)}%` }}
                          />
                        </div>
                      </div>

                      {/* Contributing Linkers Breakdown */}
                      <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800/80">
                        <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-2">
                          Added By ({aff.linkers.length})
                        </span>

                        {aff.linkers.length === 0 ? (
                          <span className="text-[11px] text-slate-400 dark:text-slate-500 italic block">
                            No products added in this period.
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {aff.linkers.map((linker) => (
                              <span
                                key={linker.userId}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold"
                                title={`User: ${linker.userName} (${linker.userRole})`}
                              >
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                <span>{linker.userName}</span>
                                <span className="font-extrabold text-blue-600 dark:text-blue-400 bg-blue-100/60 dark:bg-blue-900/60 px-1.5 py-0.2 rounded-md text-[10px]">
                                  {linker.count}
                                </span>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Card Footer: View Products & Quick Manage */}
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                      <div className="flex items-center gap-1">
                        {aff.id && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditAffiliateModal(aff)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-slate-800 transition cursor-pointer"
                              title="Edit Affiliate & Owners"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            {!aff.id.startsWith("unregistered:") && (
                              <button
                                type="button"
                                onClick={() => handleDeleteAffiliate(aff.id, aff.name)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-slate-800 transition cursor-pointer"
                                title="Delete Affiliate"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setInspectModal({
                            isOpen: true,
                            title: `Products for ${aff.name}`,
                            subtitle: `${aff.productCount} products added ${activePeriodLabel ? `(${activePeriodLabel})` : ""}`,
                            products: aff.products,
                          });
                          setModalSearch("");
                        }}
                        disabled={aff.productCount === 0}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 ${
                          aff.productCount > 0
                            ? "bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200/80 dark:bg-blue-950/60 dark:hover:bg-blue-900/80 dark:text-blue-300 dark:border-blue-800 shadow-2xs cursor-pointer"
                            : "bg-slate-100 dark:bg-slate-800/40 text-slate-400 dark:text-slate-600 border border-slate-200/40 dark:border-slate-800 cursor-not-allowed"
                        }`}
                      >
                        <span>View Products</span>
                        <ChevronRight className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: AFFILIATE OWNERS */}
      {activeTab === "owners" && (
        <div className={`space-y-4 transition-opacity duration-200 ${refreshing ? "opacity-75" : "opacity-100"}`}>
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Affiliate Owners ({filteredOwners.length})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Create standalone affiliate owner names here, then select multiple owners in the Affiliate Owner dropdown when creating or editing affiliate networks.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {Boolean(summary?.unownedAffiliatesCount) && (
                <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                  {summary?.unownedAffiliatesCount} Without Owner
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  setEditingOwner(null);
                  setOwnerFormName("");
                  setShowOwnerModal(true);
                }}
                className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Affiliate Owner</span>
              </button>
            </div>
          </div>

          {filteredOwners.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-12 text-center border border-slate-200/80 dark:border-slate-800">
              <UserCheck className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
              <h4 className="text-sm font-bold text-slate-700 dark:text-slate-200">No Affiliate Owners Created Yet</h4>
              <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                Click &quot;Add Affiliate Owner&quot; to create an owner name, then select one or more owners when creating or editing affiliate networks.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredOwners.map((owner) => (
                <div
                  key={owner.id || owner.ownerName}
                  className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs hover:shadow-md transition-all duration-200 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-900 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold text-xs shrink-0">
                          {owner.ownerName.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                            {owner.ownerName}
                          </h3>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            {owner.affiliatesCount} {owner.affiliatesCount === 1 ? "Affiliate Network" : "Affiliate Networks"}
                          </span>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-full text-xs font-extrabold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                        {owner.productCount} {owner.productCount === 1 ? "Product" : "Products"}
                      </span>
                    </div>

                    <div className="mt-3.5 space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        <span>Share of Volume</span>
                        <span className="font-extrabold text-slate-800 dark:text-slate-200">{owner.percentage}%</span>
                      </div>
                      <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-indigo-500 to-violet-600 rounded-full transition-all duration-500"
                          style={{ width: `${Math.max(owner.percentage, owner.productCount > 0 ? 3 : 0)}%` }}
                        />
                      </div>
                    </div>

                    <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800/80">
                      <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-2">
                        Assigned Affiliate Networks ({owner.affiliatesCount})
                      </span>
                      {owner.affiliates.length === 0 ? (
                        <span className="text-[11px] text-slate-400 italic block">
                          Not assigned to any affiliate network yet.
                        </span>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {owner.affiliates.map((aff) => (
                            <span
                              key={aff.name}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold"
                            >
                              <span>{aff.name}</span>
                              <span className="font-extrabold text-indigo-600 dark:text-indigo-400 bg-indigo-100/60 dark:bg-indigo-900/60 px-1.5 py-0.2 rounded-md text-[10px]">
                                {aff.productCount}
                              </span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <div className="flex items-center gap-1">
                      {owner.id && !owner.id.startsWith("legacy:") && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingOwner({ id: owner.id, name: owner.ownerName });
                              setOwnerFormName(owner.ownerName);
                              setShowOwnerModal(true);
                            }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-slate-800 transition cursor-pointer"
                            title="Rename Owner"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteOwner(owner.id, owner.ownerName)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-slate-800 transition cursor-pointer"
                            title="Delete Owner"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setInspectModal({
                          isOpen: true,
                          title: `Products under ${owner.ownerName}`,
                          subtitle: `${owner.productCount} products across ${owner.affiliatesCount} network(s)`,
                          products: owner.products,
                        });
                        setModalSearch("");
                      }}
                      disabled={owner.productCount === 0}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 ${
                        owner.productCount > 0
                          ? "bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200/80 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/80 dark:text-indigo-300 dark:border-indigo-800 shadow-2xs cursor-pointer"
                          : "bg-slate-100 dark:bg-slate-800/40 text-slate-400 dark:text-slate-600 border border-slate-200/40 dark:border-slate-800 cursor-not-allowed"
                      }`}
                    >
                      <span>View Products</span>
                      <ChevronRight className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: BY LINKER CONTRIBUTIONS */}
      {activeTab === "linkers" && (
        <div className={`bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden transition-opacity duration-200 ${refreshing ? "opacity-75" : "opacity-100"}`}>
          <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Linker Contributions Across Affiliates
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Shows which team member added products for each affiliate network {activePeriodLabel ? `during ${activePeriodLabel}` : ""}.
              </p>
            </div>
            <span className="text-xs font-extrabold px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
              {filteredLinkers.length} Contributing Users
            </span>
          </div>

          {filteredLinkers.length === 0 ? (
            <div className="p-12 text-center">
              <Users className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
              <h4 className="text-sm font-bold text-slate-700 dark:text-slate-200">No Linker Contributions Found</h4>
              <p className="text-xs text-slate-400 mt-1">No products added in the selected period or criteria.</p>
            </div>
          ) : (
            <div className="overflow-x-auto scroll-smooth">
              <table className="w-full text-left border-collapse min-w-[850px]">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    <th className="py-3 px-4">Linker / User</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Affiliate Products</th>
                    <th className="py-3 px-4">Total Products</th>
                    <th className="py-3 px-4 min-w-[280px]">Affiliate Breakdown</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {filteredLinkers.map((linker) => (
                    <tr
                      key={linker.userId}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center font-bold text-xs text-slate-700 dark:text-slate-200 shrink-0">
                            {linker.userName.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <span className="font-bold text-slate-900 dark:text-slate-100 block">
                              {linker.userName}
                            </span>
                            {linker.userEmail && (
                              <span className="text-[11px] text-slate-400 block truncate max-w-[180px]">
                                {linker.userEmail}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                          {linker.userRole.replace("_", " ")}
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        <span className="font-extrabold text-blue-600 dark:text-blue-400 text-sm">
                          {linker.affiliateProductsCount}
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        <span className="font-semibold text-slate-600 dark:text-slate-300">
                          {linker.totalProducts}
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap gap-1.5">
                          {linker.affiliates.map((aff) => (
                            <span
                              key={aff.name}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 border border-blue-200/80 dark:border-blue-900/60 text-blue-700 dark:text-blue-300 font-semibold text-[11px]"
                            >
                              <span>{aff.name}</span>
                              <span className="font-extrabold text-[10px] bg-blue-200/60 dark:bg-blue-800/80 px-1 rounded">
                                {aff.count}
                              </span>
                            </span>
                          ))}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            // Find all products by this linker in this period
                            const linkerProducts: ProductItem[] = [];
                            affiliates.forEach((a) => {
                              a.products.forEach((p) => {
                                if (p.addedById === linker.userId) {
                                  linkerProducts.push(p);
                                }
                              });
                            });

                            setInspectModal({
                              isOpen: true,
                              title: `Products Added by ${linker.userName}`,
                              subtitle: `${linkerProducts.length} affiliate products added ${activePeriodLabel ? `(${activePeriodLabel})` : ""}`,
                              products: linkerProducts,
                            });
                            setModalSearch("");
                          }}
                          className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs transition cursor-pointer"
                        >
                          View Products
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* PRODUCT INSPECTION MODAL */}
      {inspectModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 dark:bg-black/75 backdrop-blur-md p-4 animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-4xl flex flex-col max-h-[88vh] border border-slate-200 dark:border-slate-800 overflow-hidden">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-[#4A4A4A] dark:bg-slate-800 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-white">
                  <Package className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-white tracking-tight">
                    {inspectModal.title}
                  </h2>
                  <p className="text-xs text-white/70 font-medium">
                    {inspectModal.subtitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectModal((prev) => ({ ...prev, isOpen: false }))}
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Search */}
            <div className="px-6 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
              <SearchInput
                value={modalSearch}
                onChange={setModalSearch}
                placeholder="Filter products in this list..."
                className="relative"
                iconClassName="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                inputClassName="w-full pl-8 pr-8 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              />
            </div>

            {/* Modal Products List */}
            <div className="p-6 overflow-y-auto flex-1">
              {(() => {
                const filteredModalProducts = inspectModal.products.filter((p) =>
                  fuzzyMatchAny([p.name, p.siteName, p.addedByName, p.updatedByName], modalSearch)
                );

                if (filteredModalProducts.length === 0) {
                  return (
                    <div className="p-8 text-center text-slate-400 text-xs">
                      No products found matching your filter.
                    </div>
                  );
                }

                return (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                          <th className="py-2.5 px-3">Product Name</th>
                          <th className="py-2.5 px-3">Site</th>
                          <th className="py-2.5 px-3">Added By</th>
                          <th className="py-2.5 px-3">Modified By</th>
                          <th className="py-2.5 px-3">Date Added</th>
                          <th className="py-2.5 px-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                        {filteredModalProducts.map((p) => (
                          <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                            <td className="py-3 px-3">
                              <span className="font-bold text-slate-900 dark:text-slate-100 block">
                                {p.name}
                              </span>
                              {p.slug && (
                                <span className="text-[10px] font-mono text-slate-400 block truncate">
                                  /{p.slug}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3">
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#6D8196]/15 text-[#3D4F61] dark:text-sky-300 border border-[#6D8196]/30">
                                {p.siteName}
                              </span>
                            </td>
                            <td className="py-3 px-3">
                              <span className="font-semibold text-slate-700 dark:text-slate-200 block">
                                {p.addedByName}
                              </span>
                              <span className="text-[10px] text-slate-400 block">
                                ({p.addedByRole ? p.addedByRole.replace(/_/g, " ") : "USER"})
                              </span>
                            </td>
                            <td className="py-3 px-3">
                              {p.updatedByName ? (
                                <div>
                                  <span className="font-semibold text-slate-700 dark:text-slate-200 block">
                                    {p.updatedByName}
                                  </span>
                                  <span className="text-[10px] text-slate-400 block">
                                    ({p.updatedByRole ? p.updatedByRole.replace(/_/g, " ") : "USER"})
                                  </span>
                                  {p.updatedAt && (
                                    <span className="text-[9px] text-slate-400 block">
                                      {new Date(p.updatedAt).toLocaleDateString("en-US", {
                                        month: "short",
                                        day: "numeric",
                                        year: "numeric",
                                      })}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="text-slate-400 dark:text-slate-500 italic text-[11px]">-</span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-slate-500">
                              {new Date(p.addedAt).toLocaleDateString("en-US", {
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                              })}
                            </td>
                            <td className="py-3 px-3 text-right">
                              <Link
                                href={`/products?search=${encodeURIComponent(p.name)}`}
                                target="_blank"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 font-semibold text-[11px] transition"
                              >
                                <span>Inspect</span>
                                <ExternalLink className="w-3 h-3" />
                              </Link>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              })()}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex justify-between items-center shrink-0">
              <span className="text-xs text-slate-500">
                Total Products: <strong>{inspectModal.products.length}</strong>
              </span>
              <button
                type="button"
                onClick={() => setInspectModal((prev) => ({ ...prev, isOpen: false }))}
                className="px-5 py-2 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT AFFILIATE NETWORK MODAL (with Multi-Select Owners Dropdown) */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 dark:bg-black/75 backdrop-blur-md p-3 sm:p-4 animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-md border border-slate-200 dark:border-slate-800 overflow-visible max-h-[92vh] flex flex-col">
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-[#4A4A4A] dark:bg-slate-800 text-white flex items-center justify-between rounded-t-2xl shrink-0">
              <h2 className="text-sm font-bold text-white tracking-tight flex items-center gap-2">
                <Tag className="w-4 h-4" />
                <span>{editingAffiliate ? "Edit Affiliate Network & Owners" : "Add New Affiliate Network"}</span>
              </h2>
              <button
                type="button"
                onClick={() => {
                  setShowAddModal(false);
                  setEditingAffiliate(null);
                }}
                className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAffiliate} className="p-4 sm:p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider mb-1.5">
                  Affiliate Network Name
                </label>
                <input
                  type="text"
                  value={affiliateFormName}
                  onChange={(e) => setAffiliateFormName(e.target.value)}
                  placeholder="e.g. MaxWeb, ClickBank, Admitad"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  autoFocus
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  Only letters, numbers, and spaces are permitted.
                </p>
              </div>

              {/* Multi-Select Affiliate Owners Dropdown */}
              <div className="relative">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider mb-1.5">
                  Affiliate Owners <span className="text-slate-400 font-normal normal-case">(Select one or multiple)</span>
                </label>

                {selectedOwnerIds.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {selectedOwnerIds.map((oid) => {
                      const ownerObj = allOwners.find((o) => o.id === oid);
                      if (!ownerObj) return null;
                      return (
                        <span
                          key={oid}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold"
                        >
                          <UserCheck className="w-3 h-3" />
                          <span>{ownerObj.name}</span>
                          <button
                            type="button"
                            onClick={() => toggleOwnerSelection(oid)}
                            className="ml-0.5 text-indigo-400 hover:text-rose-600 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      );
                    })}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setOwnerDropdownOpen((prev) => !prev)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-200 font-semibold flex items-center justify-between gap-2 hover:border-indigo-400 transition cursor-pointer"
                >
                  <span className="truncate">
                    {selectedOwnerIds.length === 0
                      ? "Select affiliate owner(s)..."
                      : `${selectedOwnerIds.length} affiliate owner${selectedOwnerIds.length === 1 ? "" : "s"} selected`}
                  </span>
                  <ChevronRight className={`w-4 h-4 text-slate-400 transition-transform ${ownerDropdownOpen ? "rotate-90" : ""}`} />
                </button>

                {ownerDropdownOpen && (
                  <div className="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-2 space-y-2 z-30">
                    <input
                      type="text"
                      value={ownerDropdownSearch}
                      onChange={(e) => setOwnerDropdownSearch(e.target.value)}
                      placeholder="Search owners..."
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                    />
                    <div className="max-h-40 overflow-y-auto space-y-1">
                      {allOwners
                        .filter(
                          (o) =>
                            !ownerDropdownSearch.trim() ||
                            o.name.toLowerCase().includes(ownerDropdownSearch.trim().toLowerCase())
                        )
                        .map((o) => {
                          const checked = selectedOwnerIds.includes(o.id);
                          return (
                            <label
                              key={o.id}
                              className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
                                checked
                                  ? "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300"
                                  : "text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                              }`}
                            >
                              <span className="flex items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleOwnerSelection(o.id)}
                                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                                />
                                <span>{o.name}</span>
                              </span>
                              {checked && <Check className="w-3.5 h-3.5 text-indigo-600" />}
                            </label>
                          );
                        })}
                      {allOwners.length === 0 && (
                        <p className="text-[11px] text-slate-400 italic px-2 py-1.5">
                          No owners created yet. Create one below!
                        </p>
                      )}
                    </div>
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex gap-1.5">
                      <input
                        type="text"
                        value={inlineNewOwner}
                        onChange={(e) => setInlineNewOwner(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleQuickCreateOwner();
                          }
                        }}
                        placeholder="Quick add new owner..."
                        className="flex-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={!inlineNewOwner.trim() || savingOwner}
                        onClick={handleQuickCreateOwner}
                        className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold disabled:opacity-40 cursor-pointer shrink-0"
                      >
                        + Add
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddModal(false);
                    setEditingAffiliate(null);
                  }}
                  className="px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addingSubmitting}
                  className="px-4 py-2 bg-[#6D8196] hover:bg-[#5A6D81] text-white rounded-xl text-xs font-bold shadow-xs transition cursor-pointer"
                >
                  {addingSubmitting ? "Saving..." : editingAffiliate ? "Save Changes" : "Create Affiliate"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD / EDIT AFFILIATE OWNER ONLY MODAL */}
      {showOwnerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 dark:bg-black/75 backdrop-blur-md p-3 sm:p-4 animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-md border border-slate-200 dark:border-slate-800 overflow-hidden max-h-[92vh] overflow-y-auto">
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-indigo-700 dark:bg-indigo-900 text-white flex items-center justify-between">
              <h2 className="text-sm font-bold text-white tracking-tight flex items-center gap-2">
                <UserCheck className="w-4 h-4" />
                <span>{editingOwner ? "Edit Affiliate Owner" : "Create Affiliate Owner"}</span>
              </h2>
              <button
                type="button"
                onClick={() => {
                  setShowOwnerModal(false);
                  setEditingOwner(null);
                }}
                className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveOwner} className="p-4 sm:p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider mb-1.5">
                  Affiliate Owner Name
                </label>
                <input
                  type="text"
                  value={ownerFormName}
                  onChange={(e) => setOwnerFormName(e.target.value)}
                  placeholder="e.g. Rajan, John Doe"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                  autoFocus
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  Once created, you can select one or multiple affiliate owners from the dropdown when creating or editing affiliate networks.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowOwnerModal(false);
                    setEditingOwner(null);
                  }}
                  className="px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingOwner}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs transition cursor-pointer"
                >
                  {savingOwner ? "Saving..." : editingOwner ? "Save Owner" : "Create Owner"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CONFIRM DELETE DIALOG */}
      <ConfirmDialog
        isOpen={confirmOpen}
        title={pendingDelete?.kind === "owner" ? "Delete Affiliate Owner" : "Delete Affiliate Network"}
        message={
          pendingDelete?.kind === "owner"
            ? `Are you sure you want to delete owner "${pendingDelete?.name}"?`
            : `Are you sure you want to delete "${pendingDelete?.name}"? Existing products mapped to this affiliate will remain untouched.`
        }
        confirmLabel={pendingDelete?.kind === "owner" ? "Delete Owner" : "Delete Affiliate"}
        onConfirm={() => {
          doDeleteAffiliateOrOwner();
          setConfirmOpen(false);
        }}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
