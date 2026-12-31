import { fuzzyMatchAny } from "@/lib/fuzzy";

export interface LinkerContribution {
  userId: string;
  userName: string;
  userEmail?: string;
  userRole: string;
  count: number;
}

export interface ProductItem {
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

export interface AffiliateData {
  id: string;
  name: string;
  ownerName?: string | null;
  owners?: Array<{ id: string; name: string }>;
  productCount: number;
  percentage: number;
  linkers: LinkerContribution[];
  products: ProductItem[];
}

export interface AffiliateOwnerData {
  id: string;
  ownerName: string;
  affiliatesCount: number;
  affiliates: Array<{ id: string; name: string; productCount: number }>;
  productCount: number;
  percentage: number;
  products: ProductItem[];
}

export interface LinkerSummary {
  userId: string;
  userName: string;
  userEmail?: string;
  userRole: string;
  totalProducts: number;
  affiliateProductsCount: number;
  affiliates: Array<{ name: string; count: number }>;
}

export interface SiteItem {
  id: string;
  name: string;
}

export interface StatsSummary {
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

export type TimePeriod =
  | "all"
  | "today"
  | "yesterday"
  | "this_week"
  | "this_month"
  | "last_month"
  | "custom";

export type AffiliatesTabKey = "affiliates" | "owners" | "linkers";
export type AffiliateSortKey = "most_products" | "fewest_products" | "name_asc" | "name_desc";
export type AffiliatesViewMode = "list" | "grid";

export const REPORTING_TIMEZONE = "Asia/Kathmandu";

/**
 * Formats a Date into YYYY-MM-DD in Asia/Kathmandu reporting timezone.
 */
export function formatYMDKathmandu(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: REPORTING_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const y = parts.find((p) => p.type === "year")?.value ?? "1970";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

function addDaysYMD(ymd: string, deltaDays: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function computePeriodRange(
  period: TimePeriod,
  referenceDate: Date = new Date()
): { startDate: string; endDate: string } {
  const todayStr = formatYMDKathmandu(referenceDate);
  const [y, m, d] = todayStr.split("-").map(Number);

  switch (period) {
    case "all":
      return { startDate: "", endDate: "" };
    case "today":
      return { startDate: todayStr, endDate: todayStr };
    case "yesterday": {
      const yest = addDaysYMD(todayStr, -1);
      return { startDate: yest, endDate: yest };
    }
    case "this_week": {
      const utcDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun..6=Sat
      const diffToMonday = utcDay === 0 ? -6 : 1 - utcDay;
      const monday = addDaysYMD(todayStr, diffToMonday);
      return { startDate: monday, endDate: todayStr };
    }
    case "this_month": {
      const first = `${y}-${String(m).padStart(2, "0")}-01`;
      const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
      const last = `${y}-${String(m).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
      return { startDate: first, endDate: last };
    }
    case "last_month": {
      const prevMonthDate = new Date(Date.UTC(y, m - 2, 1));
      const py = prevMonthDate.getUTCFullYear();
      const pm = prevMonthDate.getUTCMonth() + 1;
      const first = `${py}-${String(pm).padStart(2, "0")}-01`;
      const lastDay = new Date(Date.UTC(py, pm, 0)).getUTCDate();
      const last = `${py}-${String(pm).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
      return { startDate: first, endDate: last };
    }
    case "custom":
      return { startDate: todayStr, endDate: todayStr };
  }
}

export function validateCustomDateRange(start: string, end: string): string | null {
  if (!start) return "Please select a start date.";
  if (end && start > end) return "Start date cannot be after end date.";
  return null;
}

export function formatSharePercent(count: number, total: number): number {
  if (total <= 0 || count <= 0) return 0;
  return Math.round((count / total) * 1000) / 10;
}

export function getNetworkInitials(name?: string | null): string {
  if (!name) return "N";
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function formatAuditDate(dateInput?: string | Date | null): string {
  if (!dateInput) return "";
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (isNaN(d.getTime())) return "";
  return d.toLocaleString("en-US", {
    timeZone: REPORTING_TIMEZONE,
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function getLastModifiedDisplay(product: ProductItem): {
  status: "edited" | "no_edits" | "unavailable";
  actor?: string;
  dateLabel?: string;
} {
  if (!product.updatedAt) {
    return { status: "unavailable" };
  }
  const addedMs = new Date(product.addedAt).getTime();
  const updatedMs = new Date(product.updatedAt).getTime();
  // Confirmed no edits if updatedByName is absent and timestamps match (within 2s)
  if (!product.updatedByName && Math.abs(updatedMs - addedMs) < 2000) {
    return { status: "no_edits" };
  }
  if (!product.updatedByName) {
    return { status: "no_edits" };
  }
  return {
    status: "edited",
    actor: product.updatedByName,
    dateLabel: formatAuditDate(product.updatedAt),
  };
}

export interface AffiliatesBoardResult {
  activeNetworks: AffiliateData[];
  emptyNetworks: AffiliateData[];
  filteredAffiliates: AffiliateData[];
  filteredOwners: AffiliateOwnerData[];
  filteredLinkers: LinkerSummary[];
}

export function computeAffiliatesBoard(params: {
  affiliates: AffiliateData[];
  owners: AffiliateOwnerData[];
  linkers: LinkerSummary[];
  search: string;
  sort: AffiliateSortKey;
}): AffiliatesBoardResult {
  const q = params.search.trim();

  const matchedAffiliates = q
    ? params.affiliates.filter((a) =>
        fuzzyMatchAny(
          [
            a.name,
            a.ownerName || "",
            ...a.linkers.map((l) => l.userName),
            ...a.products.map((p) => p.name),
            ...a.products.map((p) => p.siteName),
          ],
          q
        )
      )
    : [...params.affiliates];

  const sortAffiliates = (list: AffiliateData[]) =>
    [...list].sort((a, b) => {
      switch (params.sort) {
        case "fewest_products":
          return a.productCount - b.productCount || a.name.localeCompare(b.name);
        case "name_asc":
          return a.name.localeCompare(b.name);
        case "name_desc":
          return b.name.localeCompare(a.name);
        case "most_products":
        default:
          return b.productCount - a.productCount || a.name.localeCompare(b.name);
      }
    });

  const sortedAffiliates = sortAffiliates(matchedAffiliates);
  const activeNetworks = sortedAffiliates.filter((a) => a.productCount > 0);
  const emptyNetworks = sortedAffiliates.filter((a) => a.productCount === 0);

  const matchedOwners = q
    ? params.owners.filter((o) =>
        fuzzyMatchAny(
          [
            o.ownerName,
            ...o.affiliates.map((a) => a.name),
            ...o.products.map((p) => p.name),
          ],
          q
        )
      )
    : [...params.owners];

  const filteredOwners = [...matchedOwners].sort((a, b) => {
    switch (params.sort) {
      case "fewest_products":
        return a.productCount - b.productCount || a.ownerName.localeCompare(b.ownerName);
      case "name_asc":
        return a.ownerName.localeCompare(b.ownerName);
      case "name_desc":
        return b.ownerName.localeCompare(a.ownerName);
      case "most_products":
      default:
        return b.productCount - a.productCount || a.ownerName.localeCompare(b.ownerName);
    }
  });

  const matchedLinkers = q
    ? params.linkers.filter((l) =>
        fuzzyMatchAny(
          [l.userName, l.userEmail || "", ...l.affiliates.map((a) => a.name)],
          q
        )
      )
    : [...params.linkers];

  const filteredLinkers = [...matchedLinkers].sort((a, b) => {
    switch (params.sort) {
      case "fewest_products":
        return (
          a.affiliateProductsCount - b.affiliateProductsCount ||
          a.userName.localeCompare(b.userName)
        );
      case "name_asc":
        return a.userName.localeCompare(b.userName);
      case "name_desc":
        return b.userName.localeCompare(a.userName);
      case "most_products":
      default:
        return (
          b.affiliateProductsCount - a.affiliateProductsCount ||
          a.userName.localeCompare(b.userName)
        );
    }
  });

  return {
    activeNetworks,
    emptyNetworks,
    filteredAffiliates: sortedAffiliates,
    filteredOwners,
    filteredLinkers,
  };
}

function escapeCsvCell(val: string | number | null | undefined): string {
  const s = String(val ?? "");
  return `"${s.replace(/"/g, '""')}"`;
}

export function buildAffiliatesCsv(params: {
  tab: AffiliatesTabKey;
  affiliates: AffiliateData[];
  owners: AffiliateOwnerData[];
  linkers: LinkerSummary[];
  totalAffiliateProducts: number;
}): string {
  if (params.tab === "affiliates") {
    const header =
      "Affiliate Name,Affiliate Owner,Total Products,Share (%),Contributing Linkers & Counts\n";
    const rows = params.affiliates.map((a) => {
      const share = formatSharePercent(a.productCount, params.totalAffiliateProducts);
      const linkersStr = a.linkers.map((l) => `${l.userName} (${l.count})`).join(" | ");
      return [
        escapeCsvCell(a.name),
        escapeCsvCell(a.ownerName || ""),
        a.productCount,
        `${share}%`,
        escapeCsvCell(linkersStr),
      ].join(",");
    });
    return header + rows.join("\n") + (rows.length ? "\n" : "");
  }

  if (params.tab === "owners") {
    const header = "Affiliate Owner,Networks Owned,Total Products,Share (%),Affiliate Breakdown\n";
    const rows = params.owners.map((o) => {
      const share = formatSharePercent(o.productCount, params.totalAffiliateProducts);
      const breakdown = o.affiliates.map((a) => `${a.name} (${a.productCount})`).join(" | ");
      return [
        escapeCsvCell(o.ownerName),
        o.affiliatesCount,
        o.productCount,
        `${share}%`,
        escapeCsvCell(breakdown),
      ].join(",");
    });
    return header + rows.join("\n") + (rows.length ? "\n" : "");
  }

  const header = "Linker Name,Role,Affiliate Products,Total Products,Network Breakdown\n";
  const rows = params.linkers.map((l) => {
    const breakdown = l.affiliates.map((a) => `${a.name} (${a.count})`).join(" | ");
    return [
      escapeCsvCell(l.userName),
      escapeCsvCell(l.userRole),
      l.affiliateProductsCount,
      l.totalProducts,
      escapeCsvCell(breakdown),
    ].join(",");
  });
  return header + rows.join("\n") + (rows.length ? "\n" : "");
}
