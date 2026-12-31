import assert from "node:assert/strict";
import {
  AffiliateData,
  LinkerSummary,
  buildAffiliatesCsv,
  computeAffiliatesBoard,
  computePeriodRange,
  formatSharePercent,
  getLastModifiedDisplay,
  validateCustomDateRange,
} from "../src/lib/affiliatesBoard";

// 1. Controlled fixture matching 41 networks, 0 owners, 1 linker, 2 products, 1 leading network at 100%
const empty40: AffiliateData[] = Array.from({ length: 40 }, (_, i) => ({
  id: `net-${i + 2}`,
  name: i === 13 ? "ClickBank" : `Partner${i + 2}`,
  ownerName: null,
  owners: [],
  productCount: 0,
  percentage: 0,
  linkers: [],
  products: [],
}));

const active1: AffiliateData = {
  id: "net-1",
  name: "BuyGoods",
  ownerName: null,
  owners: [],
  productCount: 2,
  percentage: 100,
  linkers: [{ userId: "l1", userName: "Muna Pun", userRole: "LINKER", count: 2 }],
  products: [
    {
      id: "p1",
      name: "Inflamora Turmeric Curcumin",
      slug: "inflamora",
      siteName: "Supplement Vibes",
      addedByName: "Muna Pun",
      addedById: "l1",
      addedByRole: "LINKER",
      addedAt: "2026-12-29T08:00:00.000Z",
      updatedByName: null,
      updatedAt: "2026-12-29T08:00:00.000Z",
      previewLink: null,
      trendLink: null,
    },
    {
      id: "p2",
      name: "NeuroPrime",
      slug: "neuroprime",
      siteName: "Supplement Coach",
      addedByName: "Muna Pun",
      addedById: "l1",
      addedByRole: "LINKER",
      addedAt: "2026-12-29T09:00:00.000Z",
      updatedByName: "Abishek Khadka",
      updatedAt: "2026-12-30T10:00:00.000Z",
      previewLink: null,
      trendLink: null,
    },
  ],
};

const all41 = [active1, ...empty40];
const linkers: LinkerSummary[] = [
  {
    userId: "l1",
    userName: "Muna Pun",
    userRole: "LINKER",
    totalProducts: 2,
    affiliateProductsCount: 2,
    affiliates: [{ name: "BuyGoods", count: 2 }],
  },
];

const initialBoard = computeAffiliatesBoard({
  affiliates: all41,
  owners: [],
  linkers,
  search: "",
  sort: "most_products",
});

assert.equal(initialBoard.activeNetworks.length, 1);
assert.equal(initialBoard.emptyNetworks.length, 40);
assert.equal(formatSharePercent(2, 2), 100);
assert.equal(formatSharePercent(0, 0), 0);
assert.equal(formatSharePercent(1, 3), 33.3);

// 2. Searching for a zero-result network reveals it in emptyNetworks without clearing search
const searchZero = computeAffiliatesBoard({
  affiliates: all41,
  owners: [],
  linkers,
  search: "ClickBank",
  sort: "most_products",
});
assert.equal(searchZero.activeNetworks.length, 0);
assert.equal(searchZero.emptyNetworks.length, 1);
assert.equal(searchZero.emptyNetworks[0].name, "ClickBank");

// 3. Audit status: confirmed unedited vs edited vs unavailable
assert.equal(getLastModifiedDisplay(active1.products[0]).status, "no_edits");
assert.equal(getLastModifiedDisplay(active1.products[1]).status, "edited");
assert.equal(getLastModifiedDisplay(active1.products[1]).actor, "Abishek Khadka");

// 4. Asia/Kathmandu period range & custom date validation
const todayRange = computePeriodRange("today", new Date("2026-12-31T05:00:00.000Z"));
assert.equal(todayRange.startDate, "2026-12-31");
assert.equal(todayRange.endDate, "2026-12-31");
assert.equal(validateCustomDateRange("2026-12-01", "2026-12-31"), null);
assert.notEqual(validateCustomDateRange("2026-12-31", "2026-12-01"), null);

// 5. CSV export preserves schema & quoting
const csv = buildAffiliatesCsv({
  tab: "affiliates",
  affiliates: [active1],
  owners: [],
  linkers,
  totalAffiliateProducts: 2,
});
assert.ok(csv.startsWith("Affiliate Name,Affiliate Owner,Total Products,Share (%),Contributing Linkers & Counts"));
assert.ok(csv.includes('"BuyGoods","",2,100%,"Muna Pun (2)"'));

console.log("All Affiliate Insights tests passed!");
