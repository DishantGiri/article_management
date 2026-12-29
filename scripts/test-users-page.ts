import assert from "node:assert/strict";
import {
  canViewerManageTargetUser,
  filterManagedUsers,
  getInitials,
  getSitePreviewSummary,
  getUserTeamLeads,
  type ManagedUser,
} from "../src/lib/users-page-helpers";

function runTests() {
  // Controlled fixture covering:
  // - Duplicate names
  // - Long email addresses
  // - 0, 1, 2, and 17 sites
  // - Multiple roles per site (SA, ADMIN, LINKER, WRITER, TEAM_LEAD, PRODUCT_RESEARCHER)
  // - No team lead, assigned team lead, direct oversight, departed with Party Fund
  const makeSite = (i: number) => ({
    site: { id: `site_${i}`, name: `Site ${i}` },
    roles: i === 0 ? "WRITER,LINKER,TEAM_LEAD" : "WRITER",
    role: "WRITER",
  });

  const fixture: ManagedUser[] = [
    {
      id: "u_sa",
      name: "Super Owner",
      email: "owner.super@fishtailinfosolutions.com",
      role: "SUPER_ADMIN",
      allowLinkLogAccess: true,
      approved: true,
      siteAccess: [],
    },
    {
      id: "u_dup_1",
      name: "Alex Sharma",
      email: "alex.sharma.very.long.corporate.address@fishtailinfosolutions.com",
      role: "WRITER",
      allowLinkLogAccess: false,
      approved: true,
      siteAccess: Array.from({ length: 17 }, (_, i) => makeSite(i)),
      teamLeads: [{ id: "u_tl", name: "Maya Lead" }],
    },
    {
      id: "u_dup_2",
      name: "Alex Sharma",
      email: "alex.sharma.2@fishtailinfosolutions.com",
      role: "WRITER",
      allowLinkLogAccess: false,
      approved: false,
      hasLeftCompany: true,
      commissionToPartyFund: true,
      siteAccess: [makeSite(1)],
      teamLeads: [],
    },
    {
      id: "u_tl",
      name: "Maya Lead",
      email: "maya.lead@fishtailinfosolutions.com",
      role: "TEAM_LEAD",
      allowLinkLogAccess: true,
      approved: true,
      siteAccess: [
        {
          site: { id: "site_0", name: "Site 0" },
          roles: "TEAM_LEAD,WRITER",
          role: "TEAM_LEAD",
        },
        {
          site: { id: "site_2", name: "Site 2" },
          roles: "LINKER",
          role: "LINKER",
        },
      ],
      teamMembers: [{ id: "u_dup_1", name: "Alex Sharma" }],
    },
  ];

  // 1. Permission boundary: ADMIN cannot see SUPER_ADMIN
  const adminVisible = filterManagedUsers(fixture, {
    currentUserRole: "ADMIN",
    currentUserId: "u_admin",
    roleFilter: "ALL",
    siteFilter: "ALL",
    tlFilter: "ALL",
    statusFilter: "ALL",
    search: "",
  });
  assert.equal(adminVisible.length, 3);
  assert.ok(!adminVisible.some((u) => u.id === "u_sa"));

  // 2. Permission boundary: TEAM_LEAD sees only assigned writers
  const tlVisible = filterManagedUsers(fixture, {
    currentUserRole: "TEAM_LEAD",
    currentUserId: "u_tl",
    roleFilter: "ALL",
    siteFilter: "ALL",
    tlFilter: "ALL",
    statusFilter: "ALL",
    search: "",
  });
  assert.equal(tlVisible.length, 1);
  assert.equal(tlVisible[0].id, "u_dup_1");

  // 3. Site preview: 17 sites -> 2 previews + 15 remaining, preserving multi-role on site_0
  const preview17 = getSitePreviewSummary(fixture[1].siteAccess, 2);
  assert.equal(preview17.totalSites, 17);
  assert.equal(preview17.previewSites.length, 2);
  assert.equal(preview17.remainingCount, 15);
  assert.deepEqual(preview17.previewSites[0].roles, ["WRITER", "LINKER", "TEAM_LEAD"]);

  // 4. Site preview: 0 sites -> 0 remaining
  const preview0 = getSitePreviewSummary(fixture[0].siteAccess, 2);
  assert.equal(preview0.totalSites, 0);
  assert.equal(preview0.remainingCount, 0);

  // 5. Role permission matrix
  assert.equal(canViewerManageTargetUser("SUPER_ADMIN", "ADMIN"), true);
  assert.equal(canViewerManageTargetUser("ADMIN", "SUPER_ADMIN"), false);
  assert.equal(canViewerManageTargetUser("ADMIN", "ADMIN"), false);
  assert.equal(canViewerManageTargetUser("ADMIN", "WRITER"), true);
  assert.equal(canViewerManageTargetUser("TEAM_LEAD", "WRITER"), false);

  // 6. Status + Search + TL filters combine
  const leftFiltered = filterManagedUsers(fixture, {
    currentUserRole: "SUPER_ADMIN",
    currentUserId: "u_sa",
    roleFilter: "WRITER",
    siteFilter: "ALL",
    tlFilter: "NONE",
    statusFilter: "LEFT",
    search: "alex",
  });
  assert.equal(leftFiltered.length, 1);
  assert.equal(leftFiltered[0].id, "u_dup_2");
  assert.equal(leftFiltered[0].commissionToPartyFund, true);

  assert.equal(getUserTeamLeads(fixture[1])[0].name, "Maya Lead");
  assert.equal(getInitials("Alex Sharma"), "AS");

  console.log("All User Management helper regression tests passed!");
}

runTests();
