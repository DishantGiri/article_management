import { fuzzyMatchAny } from "@/lib/fuzzy";

export interface SiteCategory {
  id: string;
  name: string;
}

export interface SiteTeamMember {
  id: string;
  name: string;
  image?: string | null;
  role: string;
}

export interface SiteData {
  id: string;
  name: string;
  slug?: string;
  url: string | null;
  bridgeUrl?: string | null;
  allowCountrySpecific?: boolean;
  articlesPerProduct?: number;
  countries?: string[];
  productsCount: number;
  categoriesCount: number;
  linksCount: number;
  categories: SiteCategory[];
  teamMembers?: SiteTeamMember[];
  teamHidden?: boolean;
}

export type BridgeTabKey = "all" | "with_bridge" | "no_bridge";
export type SiteSortKey = "name_asc" | "name_desc" | "most_articles" | "most_links";
export type SitesViewMode = "grid" | "table";

export function parseBridgeUrls(input?: string | null): string[] {
  if (!input) return [];
  return input
    .split(/[\n,]+/)
    .map((u) => u.trim())
    .filter(Boolean);
}

export function extractHostname(url?: string | null): string {
  if (!url) return "";
  try {
    const parsed = new URL(url.startsWith("http") ? url : `https://${url}`);
    return parsed.hostname.replace(/^www\./, "");
  } catch {
    return url.replace(/^(?:https?:\/\/)?(?:www\.)?/i, "").split("/")[0].trim();
  }
}

export function isValidHttpUrl(url: string): boolean {
  if (!url) return true;
  try {
    if (!/^https?:\/\//i.test(url)) return false;
    new URL(url);
    return true;
  } catch {
    return false;
  }
}

export function validateBridgeUrlsInput(input: string): string {
  if (!input || !input.trim()) return "";
  const urls = parseBridgeUrls(input);
  for (const u of urls) {
    if (!isValidHttpUrl(u)) {
      return `"${u}" is not a valid URL (must start with http:// or https://)`;
    }
  }
  return "";
}

export function getValidSiteCategories(categories?: SiteCategory[]): SiteCategory[] {
  return (categories || []).filter(
    (c) => c && c.name && !/^(n\/?a|none|null|na)$/i.test(c.name.trim())
  );
}

export function getMemberInitials(name?: string | null): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export interface SitesAggregationParams {
  search: string;
  productTypeId: string;
  bridgeTab: BridgeTabKey;
  sort: SiteSortKey;
}

export interface SitesAggregationResult {
  totalAuthorizedCount: number;
  baseFilteredSites: SiteData[];
  tabCounts: Record<BridgeTabKey, number>;
  filteredSites: SiteData[];
}

export function computeSitesAggregations(
  sites: SiteData[],
  params: SitesAggregationParams
): SitesAggregationResult {
  const totalAuthorizedCount = sites.length;

  const baseFilteredSites = sites.filter((site) => {
    if (params.productTypeId && params.productTypeId !== "ALL") {
      const cats = getValidSiteCategories(site.categories);
      if (!cats.some((c) => c.id === params.productTypeId)) {
        return false;
      }
    }

    if (params.search && params.search.trim()) {
      const q = params.search.trim();
      const bridges = parseBridgeUrls(site.bridgeUrl);
      const cats = getValidSiteCategories(site.categories).map((c) => c.name);
      const members = (site.teamMembers || []).map((m) => m.name);

      const matches = fuzzyMatchAny(
        [
          site.name,
          site.url || "",
          extractHostname(site.url),
          ...bridges,
          ...bridges.map(extractHostname),
          ...cats,
          ...members,
        ],
        q
      );
      if (!matches) return false;
    }

    return true;
  });

  let withBridgeCount = 0;
  let noBridgeCount = 0;
  for (const s of baseFilteredSites) {
    if (parseBridgeUrls(s.bridgeUrl).length > 0) {
      withBridgeCount += 1;
    } else {
      noBridgeCount += 1;
    }
  }

  const tabCounts: Record<BridgeTabKey, number> = {
    all: baseFilteredSites.length,
    with_bridge: withBridgeCount,
    no_bridge: noBridgeCount,
  };

  const tabFiltered = baseFilteredSites.filter((s) => {
    const hasBridge = parseBridgeUrls(s.bridgeUrl).length > 0;
    if (params.bridgeTab === "with_bridge") return hasBridge;
    if (params.bridgeTab === "no_bridge") return !hasBridge;
    return true;
  });

  const sorted = [...tabFiltered].sort((a, b) => {
    switch (params.sort) {
      case "name_desc":
        return b.name.localeCompare(a.name);
      case "most_articles": {
        const diff = (b.productsCount ?? 0) - (a.productsCount ?? 0);
        return diff !== 0 ? diff : a.name.localeCompare(b.name);
      }
      case "most_links": {
        const diff = (b.linksCount ?? 0) - (a.linksCount ?? 0);
        return diff !== 0 ? diff : a.name.localeCompare(b.name);
      }
      case "name_asc":
      default:
        return a.name.localeCompare(b.name);
    }
  });

  return {
    totalAuthorizedCount,
    baseFilteredSites,
    tabCounts,
    filteredSites: sorted,
  };
}
