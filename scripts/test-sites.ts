import assert from "node:assert/strict";
import {
  SiteData,
  computeSitesAggregations,
  extractHostname,
  parseBridgeUrls,
  validateBridgeUrlsInput,
} from "../src/lib/sitesBoard";

const FIXTURES: SiteData[] = [
  {
    id: "s1",
    name: "Supplement Vibes",
    url: "https://www.supplementvibes.com/reviews",
    bridgeUrl: "https://go.supplementvibes.com, https://bridge.supplementvibes.com",
    productsCount: 24,
    categoriesCount: 2,
    linksCount: 40,
    categories: [
      { id: "c1", name: "Nutra" },
      { id: "c2", name: "Health" },
    ],
    teamMembers: [
      { id: "u1", name: "Aayusha Adhikari", role: "WRITER" },
      { id: "u2", name: "Muna Pun", role: "LINKER" },
    ],
  },
  {
    id: "s2",
    name: "Daily Tech Guide",
    url: "https://dailytechguide.org",
    bridgeUrl: null,
    productsCount: 12,
    categoriesCount: 1,
    linksCount: 55,
    categories: [{ id: "c3", name: "Ecom" }],
    teamMembers: [{ id: "u3", name: "Samikshya Khand", role: "TEAM_LEAD" }],
  },
  {
    id: "s3",
    name: "AlphaWellnessNoSpaces",
    url: null,
    bridgeUrl: "https://presell.alphawellness.io/offer",
    productsCount: 0,
    categoriesCount: 0,
    linksCount: 0,
    categories: [{ id: "c1", name: "Nutra" }],
    teamMembers: [],
  },
];

// 1. Primary URL alone never counts as bridge
assert.equal(parseBridgeUrls(FIXTURES[1].bridgeUrl).length, 0);
assert.equal(parseBridgeUrls(FIXTURES[0].bridgeUrl).length, 2);

// 2. Hostname extraction preserves clean host while keeping full URL separately
assert.equal(extractHostname(FIXTURES[0].url), "supplementvibes.com");
assert.equal(extractHostname("https://presell.alphawellness.io/offer"), "presell.alphawellness.io");

// 3. Bridge URL validation
assert.equal(validateBridgeUrlsInput("https://a.com, https://b.com"), "");
assert.notEqual(validateBridgeUrlsInput("not-a-url"), "");

// 4. Tab counts reflect search + productType BEFORE bridge tab
const agg = computeSitesAggregations(FIXTURES, {
  search: "Nutra",
  productTypeId: "ALL",
  bridgeTab: "no_bridge",
  sort: "name_asc",
});
assert.equal(agg.totalAuthorizedCount, 3);
assert.equal(agg.tabCounts.all, 2);
assert.equal(agg.tabCounts.with_bridge, 2);
assert.equal(agg.tabCounts.no_bridge, 0);
assert.equal(agg.filteredSites.length, 0);

// 5. Search by member name & sorting
const byLinks = computeSitesAggregations(FIXTURES, {
  search: "",
  productTypeId: "ALL",
  bridgeTab: "all",
  sort: "most_links",
});
assert.deepEqual(
  byLinks.filteredSites.map((s) => s.id),
  ["s2", "s1", "s3"]
);

const byMember = computeSitesAggregations(FIXTURES, {
  search: "Aayusha",
  productTypeId: "ALL",
  bridgeTab: "all",
  sort: "name_asc",
});
assert.deepEqual(
  byMember.filteredSites.map((s) => s.id),
  ["s1"]
);

console.log("All Sites board unit & aggregation tests passed!");
