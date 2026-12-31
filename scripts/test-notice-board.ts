import assert from "node:assert/strict";
import {
  NoticeItem,
  computeNoticeAggregations,
  formatAudienceRecap,
  mergeNoticeQueue,
  parseNoticeParagraphs,
  toggleAudienceRole,
} from "../src/lib/noticeBoard";
import { isUserTargeted } from "../src/lib/noticeUtils";

const FIXTURES: NoticeItem[] = [
  {
    id: "n1",
    title: "Q4 Editorial Guidelines",
    content: "Please review https://example.com/guidelines before Friday.",
    category: "URGENT",
    targetRoles: "WRITER,TEAM_LEAD",
    createdAt: "2026-12-30T10:00:00.000Z",
    createdBy: { id: "u1", name: "Alice Admin", role: "ADMIN" },
    isRead: false,
    totalAcknowledgments: 2,
  },
  {
    id: "n2",
    title: "Affiliate Link Audit",
    content: "All linkers check DE and UK campaigns.",
    category: "IMPORTANT",
    targetRoles: "LINKER",
    createdAt: "2026-12-29T10:00:00.000Z",
    createdBy: { id: "u1", name: "Alice Admin", role: "ADMIN" },
    isRead: false,
    totalAcknowledgments: 1,
  },
  {
    id: "n3",
    title: "Holiday Schedule",
    content: "Office hours adjusted next week.",
    category: "ANNOUNCEMENT",
    targetRoles: "ALL",
    createdAt: "2026-12-28T10:00:00.000Z",
    createdBy: { id: "u2", name: "Bob Super", role: "SUPER_ADMIN" },
    isRead: true,
    readAt: "2026-12-28T12:00:00.000Z",
    totalAcknowledgments: 10,
  },
  {
    id: "n4",
    title: "General Tip",
    content: "Keep drafts synced.",
    category: "GENERAL",
    targetRoles: "WRITER",
    createdAt: "2026-12-27T10:00:00.000Z",
    createdBy: { id: "u1", name: "Alice Admin", role: "ADMIN" },
    isRead: false,
    totalAcknowledgments: 0,
  },
];

// 1. Role targeting & permission filtering
assert.equal(isUserTargeted("WRITER,TEAM_LEAD", "WRITER"), true);
assert.equal(isUserTargeted("WRITER,TEAM_LEAD", "TEAM_LEAD"), true);
assert.equal(isUserTargeted("WRITER,TEAM_LEAD", "LINKER"), false);
assert.equal(isUserTargeted("ALL", "LINKER"), true);

const writerAgg = computeNoticeAggregations(FIXTURES, {
  search: "",
  category: "ALL",
  role: "ALL",
  unreadOnly: false,
  isAdmin: false,
  userRole: "WRITER",
});
assert.equal(writerAgg.authorizedNotices.length, 3, "Writer sees n1, n3, n4 only");
assert.equal(writerAgg.inboxUnreadCount, 2, "Writer has 2 unread (n1, n4)");
assert.equal(writerAgg.categoryCounts.URGENT, 1);
assert.equal(writerAgg.categoryCounts.IMPORTANT, 0);

// 2. Category counts reflect search + unread filters BEFORE applying category, while inboxUnreadCount stays full
const writerFiltered = computeNoticeAggregations(FIXTURES, {
  search: "Editorial",
  category: "GENERAL",
  role: "ALL",
  unreadOnly: true,
  isAdmin: false,
  userRole: "WRITER",
});
assert.equal(writerFiltered.inboxUnreadCount, 2, "Full inbox unread count stays 2");
assert.equal(writerFiltered.categoryCounts.URGENT, 1, "Pre-category count shows 1 Urgent match");
assert.equal(writerFiltered.filteredNotices.length, 0, "GENERAL category has 0 matches for Editorial");

// 3. Audience multi-select rules: Everyone exclusive, never broaden to ALL on last removal
let roles = toggleAudienceRole(["ALL"], "WRITER");
assert.deepEqual(roles, ["WRITER"]);
roles = toggleAudienceRole(roles, "TEAM_LEAD");
assert.deepEqual(roles, ["WRITER", "TEAM_LEAD"]);
assert.equal(formatAudienceRecap(roles), "Writers and Team Leads");
roles = toggleAudienceRole(roles, "WRITER");
assert.deepEqual(roles, ["TEAM_LEAD"]);
roles = toggleAudienceRole(roles, "TEAM_LEAD");
assert.deepEqual(roles, [], "Removing last role must NOT broaden to ALL");
assert.equal(formatAudienceRecap(roles), "No audience selected");
roles = toggleAudienceRole(roles, "ALL");
assert.deepEqual(roles, ["ALL"]);
assert.equal(formatAudienceRecap(roles), "Everyone");

// 4. Queue deduplication across initial load, reconnects & duplicate live events
const q1 = mergeNoticeQueue([FIXTURES[0], FIXTURES[2]], [FIXTURES[0], FIXTURES[1]], "append");
assert.deepEqual(
  q1.map((n) => n.id),
  ["n1", "n3", "n2"]
);
const q2 = mergeNoticeQueue(q1, [FIXTURES[3], FIXTURES[1]], "prepend");
assert.deepEqual(
  q2.map((n) => n.id),
  ["n4", "n1", "n3", "n2"]
);

// 5. Safe paragraph & link parsing
const parsed = parseNoticeParagraphs("Check https://example.com/guidelines now.\n\nSecond paragraph.");
assert.equal(parsed.length, 2);
assert.equal(parsed[0][1].type, "link");
assert.equal(parsed[0][1].value, "https://example.com/guidelines");
assert.equal(parsed[1][0].value, "Second paragraph.");

console.log("All Notice Board unit & regression tests passed!");
