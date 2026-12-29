import { fuzzyMatchAny } from "@/lib/fuzzy";
import { isResearchSite } from "@/lib/researchSiteUtils";

export interface PendingProduct {
  id: string;
  name: string;
  site?: {
    id?: string;
    name: string;
  };
  createdAt?: string;
}

export interface GroupedPendingProduct {
  /** Stable group key: trimmed product name (or "Untitled Product"). */
  name: string;
  /** All pending records belonging to this group, preserving multiplicity and order. */
  items: PendingProduct[];
}

export interface SiteRecordsSummary {
  siteName: string;
  records: PendingProduct[];
}

export function getPendingGroupKey(product: Pick<PendingProduct, "name">): string {
  return (product.name || "Untitled Product").trim();
}

export function getValidPendingProducts(products: PendingProduct[]): PendingProduct[] {
  return products.filter((p) => Boolean(p.site) && !isResearchSite(p.site!.name));
}

export function getUniquePendingSites(validProducts: PendingProduct[]): string[] {
  const set = new Set<string>();
  for (const p of validProducts) {
    if (p.site?.name && !isResearchSite(p.site.name)) {
      set.add(p.site.name);
    }
  }
  return Array.from(set).sort();
}

export function filterPendingProductsBySearch(
  validProducts: PendingProduct[],
  searchQuery: string
): PendingProduct[] {
  const q = searchQuery.trim().toLowerCase();
  if (!q) return validProducts;

  return validProducts
    .filter((p) => fuzzyMatchAny([p.name], q))
    .sort((a, b) => {
      const aName = (a.name || "").toLowerCase().trim();
      const bName = (b.name || "").toLowerCase().trim();
      const aExact = aName === q ? 3 : aName.startsWith(q) ? 2 : 0;
      const bExact = bName === q ? 3 : bName.startsWith(q) ? 2 : 0;
      if (aExact !== bExact) return bExact - aExact;
      return 0;
    });
}

export function computePendingSiteCounts(
  allUniqueSites: string[],
  searchFilteredProducts: PendingProduct[]
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const site of allUniqueSites) {
    counts[site] = 0;
  }
  for (const p of searchFilteredProducts) {
    const siteName = p.site?.name || "Unassigned";
    counts[siteName] = (counts[siteName] || 0) + 1;
  }
  return counts;
}

export function filterPendingProductsBySite(
  searchFilteredProducts: PendingProduct[],
  selectedSite: string
): PendingProduct[] {
  if (selectedSite === "ALL") return searchFilteredProducts;
  return searchFilteredProducts.filter((p) => p.site?.name === selectedSite);
}

export function groupPendingProducts(
  filteredProducts: PendingProduct[]
): GroupedPendingProduct[] {
  const groupsMap = new Map<string, GroupedPendingProduct>();
  for (const p of filteredProducts) {
    const key = getPendingGroupKey(p);
    let group = groupsMap.get(key);
    if (!group) {
      group = { name: key, items: [] };
      groupsMap.set(key, group);
    }
    group.items.push(p);
  }
  return Array.from(groupsMap.values());
}

export function resolveSelectedRecordForGroup(
  group: GroupedPendingProduct,
  selectedRecordId?: string
): PendingProduct | undefined {
  if (group.items.length === 0) return undefined;
  if (!selectedRecordId) return group.items[0];
  return group.items.find((item) => item.id === selectedRecordId) ?? group.items[0];
}

export function getSiteSummaryForGroup(items: PendingProduct[]): SiteRecordsSummary[] {
  const bySite = new Map<string, PendingProduct[]>();
  for (const item of items) {
    const siteName = item.site?.name || "Unknown Site";
    const list = bySite.get(siteName);
    if (list) {
      list.push(item);
    } else {
      bySite.set(siteName, [item]);
    }
  }
  return Array.from(bySite.entries()).map(([siteName, records]) => ({
    siteName,
    records,
  }));
}

export function paginatePendingItems<T>(items: T[], displayLimit: number): T[] {
  if (displayLimit < 0) return items;
  return items.slice(0, displayLimit);
}
