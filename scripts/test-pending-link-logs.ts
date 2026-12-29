import assert from "node:assert/strict";
import {
  computePendingSiteCounts,
  filterPendingProductsBySearch,
  filterPendingProductsBySite,
  getSiteSummaryForGroup,
  getUniquePendingSites,
  getValidPendingProducts,
  groupPendingProducts,
  paginatePendingItems,
  resolveSelectedRecordForGroup,
  type PendingProduct,
} from "../src/lib/pending-link-logs";

function runTests() {
  // Controlled dataset:
  // - Includes a research site (must be filtered out)
  // - Includes a product with 4 pending records across ONLY 2 distinct sites (3 on Alpha, 1 on Beta)
  // - Includes two distinct records with identical name "Cedar Desk Lamp" on different sites
  const dataset: PendingProduct[] = [
    { id: "rec_alpha_1", name: "Multi Link Widget", site: { id: "s1", name: "Alpha Site" } },
    { id: "rec_alpha_2", name: "Multi Link Widget", site: { id: "s1", name: "Alpha Site" } },
    { id: "rec_alpha_3", name: "Multi Link Widget", site: { id: "s1", name: "Alpha Site" } },
    { id: "rec_beta_1", name: "Multi Link Widget", site: { id: "s2", name: "Beta Site" } },
    { id: "rec_cedar_1", name: "Cedar Desk Lamp", site: { id: "s1", name: "Alpha Site" } },
    { id: "rec_cedar_2", name: "Cedar Desk Lamp", site: { id: "s3", name: "Gamma Site" } },
    { id: "rec_research", name: "Research Only Item", site: { id: "sr", name: "Product Research" } },
    { id: "rec_nosite", name: "No Site Item" },
  ];

  // 1. Valid filtering excludes research sites and missing sites
  const valid = getValidPendingProducts(dataset);
  assert.equal(valid.length, 6, "Should exclude research & missing site records");

  // 2. Unique sites sorted alphabetically
  const uniqueSites = getUniquePendingSites(valid);
  assert.deepEqual(uniqueSites, ["Alpha Site", "Beta Site", "Gamma Site"]);

  // 3. Site counts reflect individual pending records (not deduplicated by product)
  const countsAll = computePendingSiteCounts(uniqueSites, valid);
  assert.deepEqual(countsAll, {
    "Alpha Site": 4,
    "Beta Site": 1,
    "Gamma Site": 1,
  });

  // 4. Grouping preserves exact record multiplicity (4 records on 2 sites -> 1 group with 4 items)
  const groups = groupPendingProducts(valid);
  assert.equal(groups.length, 2);
  const multiGroup = groups.find((g) => g.name === "Multi Link Widget")!;
  assert.equal(multiGroup.items.length, 4);

  const siteSummary = getSiteSummaryForGroup(multiGroup.items);
  assert.equal(siteSummary.length, 2, "4 pending records across 2 distinct sites");
  assert.equal(siteSummary[0].siteName, "Alpha Site");
  assert.equal(siteSummary[0].records.length, 3);

  // 5. Selecting a specific record on the same site resolves that exact record ID (not silently first)
  const selectedSecond = resolveSelectedRecordForGroup(multiGroup, "rec_alpha_2");
  assert.equal(selectedSecond?.id, "rec_alpha_2");
  const fallbackFirst = resolveSelectedRecordForGroup(multiGroup, "nonexistent");
  assert.equal(fallbackFirst?.id, "rec_alpha_1");

  // 6. Search + Site filter combine properly and site counts update from search
  const searchCedar = filterPendingProductsBySearch(valid, "cedar");
  assert.equal(searchCedar.length, 2);
  const cedarCounts = computePendingSiteCounts(uniqueSites, searchCedar);
  assert.deepEqual(cedarCounts, {
    "Alpha Site": 1,
    "Beta Site": 0,
    "Gamma Site": 1,
  });
  const cedarGamma = filterPendingProductsBySite(searchCedar, "Gamma Site");
  assert.equal(cedarGamma.length, 1);
  assert.equal(cedarGamma[0].id, "rec_cedar_2");

  // 7. Pagination handles 12 default and -1 Show all
  const bigDataset: PendingProduct[] = Array.from({ length: 2284 }, (_, i) => ({
    id: `rec_${i}`,
    name: `Product ${i % 1870}`,
    site: { id: `s_${i % 5}`, name: `Site ${i % 5}` },
  }));

  const t0 = performance.now();
  const bigValid = getValidPendingProducts(bigDataset);
  const bigSites = getUniquePendingSites(bigValid);
  const bigFiltered = filterPendingProductsBySearch(bigValid, "");
  const bigCounts = computePendingSiteCounts(bigSites, bigFiltered);
  const bigGroups = groupPendingProducts(bigFiltered);
  const page12 = paginatePendingItems(bigGroups, 12);
  const allItems = paginatePendingItems(bigGroups, -1);
  const elapsedMs = performance.now() - t0;

  assert.equal(bigValid.length, 2284);
  assert.equal(bigGroups.length, 1870);
  assert.equal(page12.length, 12);
  assert.equal(allItems.length, 1870);
  assert.equal(Object.values(bigCounts).reduce((a, b) => a + b, 0), 2284);
  assert.ok(elapsedMs < 250, `Expected <250ms for 2284 records, got ${elapsedMs.toFixed(1)}ms`);

  console.log(
    `All pending-link-logs regression tests passed! (2,284 records / 1,870 groups processed in ${elapsedMs.toFixed(2)}ms)`
  );
}

runTests();
