import { fuzzyMatchAny } from "@/lib/fuzzy";
import { parseSiteRoles } from "@/lib/permissions-utils";

export interface UserSiteAccessItem {
  id?: string;
  siteId?: string;
  role?: string | null;
  roles?: string | null;
  canAddProduct?: boolean;
  canAddLink?: boolean;
  canWrite?: boolean;
  canReview?: boolean;
  site: {
    id: string;
    name: string;
  };
}

export interface ManagedUser {
  id: string;
  name: string;
  email: string;
  role:
    | "SUPER_ADMIN"
    | "ADMIN"
    | "LINKER"
    | "WRITER"
    | "TEAM_LEAD"
    | "PRODUCT_RESEARCHER"
    | "GUEST"
    | null;
  allowLinkLogAccess: boolean;
  approved: boolean;
  hasLeftCompany?: boolean;
  commissionToPartyFund?: boolean;
  siteAccess: UserSiteAccessItem[];
  teamLead?: {
    id: string;
    name: string;
  } | null;
  teamLeads?: {
    id: string;
    name: string;
  }[];
  teamMembers?: {
    id: string;
    name: string;
  }[];
  createdAt?: string;
}

export const ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: "Super Admin",
  ADMIN: "Admin",
  LINKER: "Linker",
  WRITER: "Writer",
  TEAM_LEAD: "Team Lead",
  PRODUCT_RESEARCHER: "Product Researcher",
  GUEST: "Guest / Pending",
};

export function getUserTeamLeads(
  u: Pick<ManagedUser, "teamLead" | "teamLeads">
): { id: string; name: string }[] {
  if (Array.isArray(u.teamLeads) && u.teamLeads.length > 0) {
    return u.teamLeads;
  }
  return u.teamLead ? [u.teamLead] : [];
}

export function getSiteRoleLabel(role: string): string {
  switch (role) {
    case "SUPER_ADMIN":
      return "SA";
    case "ADMIN":
      return "Admin";
    case "LINKER":
      return "Linker";
    case "WRITER":
      return "Writer";
    case "PRODUCT_RESEARCHER":
      return "Researcher";
    case "TEAM_LEAD":
      return "TL";
    default:
      return role;
  }
}

export interface UserFilterOptions {
  currentUserRole: string;
  currentUserId: string | null;
  roleFilter: string;
  siteFilter: string;
  tlFilter: string;
  statusFilter: string;
  search: string;
}

export function filterManagedUsers<T extends ManagedUser>(
  users: T[],
  opts: UserFilterOptions
): T[] {
  const {
    currentUserRole,
    currentUserId,
    roleFilter,
    siteFilter,
    tlFilter,
    statusFilter,
    search,
  } = opts;

  return users.filter((u) => {
    const userTls = getUserTeamLeads(u);

    // Permission boundaries
    if (currentUserRole === "ADMIN" && u.role === "SUPER_ADMIN") return false;
    if (
      currentUserRole === "TEAM_LEAD" &&
      !userTls.some((tl) => tl.id === currentUserId)
    ) {
      return false;
    }

    // Role filter
    if (roleFilter !== "ALL" && u.role !== roleFilter) return false;

    // Site filter
    if (siteFilter !== "ALL") {
      const hasSite = u.siteAccess?.some(
        (sa) => String(sa.site.id) === siteFilter
      );
      if (!hasSite) return false;
    }

    // Team Lead filter
    if (tlFilter !== "ALL") {
      if (tlFilter === "NONE") {
        if (u.role === "WRITER" && userTls.length > 0) return false;
      } else if (!userTls.some((tl) => String(tl.id) === tlFilter)) {
        return false;
      }
    }

    // Status filter
    if (statusFilter === "APPROVED" && !u.approved) return false;
    if (statusFilter === "PENDING" && u.approved) return false;
    if (statusFilter === "LEFT" && !u.hasLeftCompany) return false;
    if (statusFilter === "ACTIVE" && u.hasLeftCompany) return false;

    // Fuzzy search
    if (search.trim()) {
      const siteNames = u.siteAccess?.map((sa) => sa.site.name) || [];
      const roleName = u.role ? ROLE_LABELS[u.role] || u.role : "";
      const tlNames = userTls.map((tl) => tl.name);
      const isMatch = fuzzyMatchAny(
        [u.name, u.email, roleName, ...tlNames, ...siteNames],
        search
      );
      if (!isMatch) return false;
    }

    return true;
  });
}

export interface SitePreviewResult {
  previewSites: {
    siteId: string;
    siteName: string;
    roles: string[];
  }[];
  totalSites: number;
  remainingCount: number;
}

export function getSitePreviewSummary(
  siteAccess: UserSiteAccessItem[] | undefined,
  previewLimit = 2
): SitePreviewResult {
  const list = siteAccess || [];
  const previewSites = list.slice(0, previewLimit).map((sa) => ({
    siteId: sa.site.id,
    siteName: sa.site.name,
    roles: parseSiteRoles(sa.roles, sa.role),
  }));
  return {
    previewSites,
    totalSites: list.length,
    remainingCount: Math.max(0, list.length - previewLimit),
  };
}

export function canViewerManageTargetUser(
  viewerRole: string,
  targetRole: ManagedUser["role"]
): boolean {
  const isViewerSuperAdmin = viewerRole === "SUPER_ADMIN";
  const isViewerAdminOrSA =
    viewerRole === "ADMIN" || viewerRole === "SUPER_ADMIN";
  if (!isViewerAdminOrSA) return false;
  if (isViewerSuperAdmin) return true;
  return targetRole !== "SUPER_ADMIN" && targetRole !== "ADMIN";
}

export function getInitials(name: string): string {
  if (!name) return "U";
  const cleaned = name.replace(/[^\p{L}\s]/gu, "").trim();
  if (!cleaned) return name.substring(0, 2).toUpperCase() || "U";
  return cleaned
    .split(/\s+/)
    .map((n) => n[0])
    .join("")
    .substring(0, 2)
    .toUpperCase();
}
