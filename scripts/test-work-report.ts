import assert from "node:assert/strict";
import {
  buildCanonicalReportDocument,
  buildReportScopeKey,
  buildVerifiedWorkCsv,
  computePresetRangeNpt,
  htmlToPlainTextWithLinks,
  sanitizeReportHtml,
  segmentGraphemes,
} from "../src/lib/work-report-builder";

function runTests() {
  // 1. NPT date presets (2026-12-29T10:55:00Z = 2026-12-29 16:40 NPT)
  const sampleNow = new Date("2026-12-29T10:55:00.000Z");
  const todayRange = computePresetRangeNpt("today", sampleNow);
  assert.deepEqual(todayRange, { startDate: "2026-12-29", endDate: "2026-12-29" });
  const yesterdayRange = computePresetRangeNpt("yesterday", sampleNow);
  assert.deepEqual(yesterdayRange, { startDate: "2026-12-28", endDate: "2026-12-28" });
  const weekRange = computePresetRangeNpt("this_week", sampleNow);
  assert.deepEqual(weekRange, { startDate: "2026-12-28", endDate: "2026-12-29" }); // Dec 28 is Monday

  // 2. Scope key uniqueness
  const keyA = buildReportScopeKey({
    viewerId: "v1",
    targetUserId: "u1",
    targetRole: "WRITER",
    preset: "today",
    startDate: "2026-12-29",
    endDate: "2026-12-29",
    timezone: "Asia/Kathmandu",
  });
  const keyB = buildReportScopeKey({
    viewerId: "v1",
    targetUserId: "u2",
    targetRole: "WRITER",
    preset: "today",
    startDate: "2026-12-29",
    endDate: "2026-12-29",
    timezone: "Asia/Kathmandu",
  });
  assert.notEqual(keyA, keyB);

  // 3. Grapheme-safe segmentation (Nepali + emoji + ASCII)
  const graphemes = segmentGraphemes("नमस्ते 🚀 Work");
  assert.equal(graphemes.join(""), "नमस्ते 🚀 Work");
  assert.ok(graphemes.includes("🚀"));

  // 4. Canonical Writer report + CSV export + plain-text link preservation
  const writerPayload = {
    caller: { id: "tl1", role: "TEAM_LEAD" },
    targetUser: { id: "w1", name: "Sita Thapa", role: "WRITER" },
    reportData: {
      writer: {
        newArticles: [
          {
            id: "art_1",
            productName: "Cedar Desk Lamp",
            siteName: "Supplement Vibes",
            articleLink: "https://example.com/cedar-desk-lamp",
            status: "COMPLETED",
            date: "2026-12-29T08:00:00.000Z",
            writingTimeMin: 90,
          },
        ],
        updates: [],
        fixes: [
          {
            id: "fix_1",
            productName: "Orbit Mug",
            siteName: "Daily Health",
            articleLink: "https://example.com/orbit-mug",
            notes: "Added dimensions",
            date: "2026-12-29T09:00:00.000Z",
          },
        ],
      },
    },
  };

  const doc = buildCanonicalReportDocument(writerPayload, "2026-12-29", "2026-12-29");
  assert.equal(doc.isEmpty, false);
  assert.equal(doc.totalEntries, 2);
  assert.ok(doc.html.includes("https://example.com/cedar-desk-lamp"));
  assert.ok(doc.plainText.includes("Cedar Desk Lamp"));

  // Plain-text conversion preserves real URLs
  const plainFromHtml = htmlToPlainTextWithLinks(doc.html);
  assert.ok(plainFromHtml.includes("https://example.com/cedar-desk-lamp"));

  // Sanitizer strips script & javascript: links while keeping safe links
  const dirty = `<p>Hello</p><script>alert(1)</script><a href="javascript:alert(2)" onclick="evil()">Bad</a><a href="https://example.com/ok">Good</a>`;
  const cleaned = sanitizeReportHtml(dirty);
  assert.ok(!cleaned.includes("<script"));
  assert.ok(!cleaned.includes("javascript:"));
  assert.ok(!cleaned.includes("onclick"));
  assert.ok(cleaned.includes('href="https://example.com/ok"'));

  // CSV export preserves exact Writer columns
  const { csvContent } = buildVerifiedWorkCsv(writerPayload);
  assert.ok(
    csvContent.startsWith(
      "Type,Product,Site,Article Link,Date,Status / Notes,Writing Time (Min)"
    )
  );
  assert.ok(csvContent.includes("Cedar Desk Lamp"));
  assert.ok(csvContent.includes("https://example.com/cedar-desk-lamp"));

  // Empty period report
  const emptyDoc = buildCanonicalReportDocument(
    {
      caller: { id: "w1", role: "WRITER" },
      targetUser: { id: "w1", name: "Sita Thapa", role: "WRITER" },
      reportData: { writer: { newArticles: [], updates: [], fixes: [] } },
    },
    "2026-12-29",
    "2026-12-29"
  );
  assert.equal(emptyDoc.isEmpty, true);
  assert.equal(emptyDoc.totalEntries, 0);

  console.log("All Work Report builder & sanitizer tests passed!");
}

runTests();
