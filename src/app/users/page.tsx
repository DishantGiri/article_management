"use client";

import { useEffect, useState, useMemo, useCallback, useSyncExternalStore } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { parseSiteRoles } from "@/lib/permissions-utils";
import { validateUserName, filterNameInput, handleNameKeyDown } from "@/lib/user-validation";
import UserSiteManagerDrawer from "@/components/users/UserSiteManagerDrawer";
import { UserCardGrid, UserTableView } from "@/components/users/UserCardsAndTable";
import {
  filterManagedUsers,
  getUserTeamLeads as getHelperUserTeamLeads,
  ROLE_LABELS as HELPER_ROLE_LABELS,
  type ManagedUser,
} from "@/lib/users-page-helpers";
import {
  Users,
  Search,
  Plus,
  Pencil,
  X,
  Calendar as CalendarIcon,
  ArrowRightLeft,
  ShieldCheck,
  ShieldAlert,
  Shield,
  Globe,
  Award,
  Coins,
  ArrowUpCircle,
  Check,
  CheckCircle2,
  UserCheck,
  UserX,
  SlidersHorizontal,
  LayoutGrid,
  Table as TableIcon,
  ArrowUpRight,
  ChevronRight,
  UserPlus,
  RefreshCw,
  Mail,
  Building2,
  Eye,
  CheckSquare,
  AlertCircle,
  Clock,
  Lock,
} from "lucide-react";
import { useSession } from "next-auth/react";
import { setActiveWorkspace } from "@/lib/workspace";
import CustomSelect from "@/components/CustomSelect";
import { Toggle } from "@/components/ui/toggle";
import { toast } from "react-hot-toast";
import LoadingScreen from "@/components/LoadingScreen";
import SearchInput from "@/components/SearchInput";
import SearchFilterBar, { FilterResetButton } from "@/components/SearchFilterBar";
import { fuzzyMatchAny } from "@/lib/fuzzy";

interface Site {
  id: string;
  name: string;
}

interface User {
  id: string;
  name: string;
  email: string;
  role: "SUPER_ADMIN" | "ADMIN" | "LINKER" | "WRITER" | "TEAM_LEAD" | "PRODUCT_RESEARCHER" | "GUEST" | null;
  allowLinkLogAccess: boolean;
  approved: boolean;
  hasLeftCompany?: boolean;
  commissionToPartyFund?: boolean;
  siteAccess: {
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
  }[];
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

function getUserTeamLeads(u: Pick<User, "teamLead" | "teamLeads">): { id: string; name: string }[] {
  if (Array.isArray(u.teamLeads) && u.teamLeads.length > 0) {
    return u.teamLeads;
  }
  return u.teamLead ? [u.teamLead] : [];
}

const ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: "Super Admin",
  ADMIN: "Admin",
  LINKER: "Linker",
  WRITER: "Writer",
  TEAM_LEAD: "Team Lead",
  PRODUCT_RESEARCHER: "Product Researcher",
  GUEST: "Guest / Pending",
};

const NEUTRAL_SITE_ROLE_BADGE =
  "bg-slate-100 text-slate-600 dark:bg-[#101318] dark:text-[#A3ACB8] border border-slate-200/80 dark:border-[#2A313B]";

function getSiteRoleBadgeMeta(role: string) {
  switch (role) {
    case "LINKER":
      return { title: "Linker", shortLabel: "Linker", className: NEUTRAL_SITE_ROLE_BADGE };
    case "WRITER":
      return { title: "Writer", shortLabel: "Writer", className: NEUTRAL_SITE_ROLE_BADGE };
    case "PRODUCT_RESEARCHER":
      return { title: "Product Researcher", shortLabel: "Researcher", className: NEUTRAL_SITE_ROLE_BADGE };
    case "SUPER_ADMIN":
      return { title: "Super Admin", shortLabel: "SA", className: NEUTRAL_SITE_ROLE_BADGE };
    case "ADMIN":
      return { title: "Admin", shortLabel: "Admin", className: NEUTRAL_SITE_ROLE_BADGE };
    default:
      return { title: "Team Lead", shortLabel: "TL", className: NEUTRAL_SITE_ROLE_BADGE };
  }
}

const UNIFIED_AVATAR =
  "from-slate-100 to-slate-200 text-slate-700 border border-slate-200 dark:from-[#1C222B] dark:to-[#15191F] dark:text-[#F3F5F7] dark:border-[#2A313B]";
const NEUTRAL_ROLE_BADGE =
  "bg-slate-100 dark:bg-[#1C222B] text-slate-700 dark:text-[#A3ACB8] border-slate-200 dark:border-[#2A313B]";
const PRIMARY_ROLE_BADGE =
  "bg-[#6D8196]/12 dark:bg-[#8EAAC4]/15 text-[#3D4F61] dark:text-[#A7BED3] border-[#6D8196]/30 dark:border-[#8EAAC4]/30";
const NEUTRAL_CARD_BORDER = "border-slate-200/80 dark:border-[#2A313B]";

const ROLE_STYLES: Record<string, { badge: string; avatar: string; border: string }> = {
  SUPER_ADMIN: {
    badge: PRIMARY_ROLE_BADGE,
    avatar: UNIFIED_AVATAR,
    border: NEUTRAL_CARD_BORDER,
  },
  ADMIN: {
    badge: PRIMARY_ROLE_BADGE,
    avatar: UNIFIED_AVATAR,
    border: NEUTRAL_CARD_BORDER,
  },
  TEAM_LEAD: {
    badge: NEUTRAL_ROLE_BADGE,
    avatar: UNIFIED_AVATAR,
    border: NEUTRAL_CARD_BORDER,
  },
  WRITER: {
    badge: NEUTRAL_ROLE_BADGE,
    avatar: UNIFIED_AVATAR,
    border: NEUTRAL_CARD_BORDER,
  },
  LINKER: {
    badge: NEUTRAL_ROLE_BADGE,
    avatar: UNIFIED_AVATAR,
    border: NEUTRAL_CARD_BORDER,
  },
  PRODUCT_RESEARCHER: {
    badge: NEUTRAL_ROLE_BADGE,
    avatar: UNIFIED_AVATAR,
    border: NEUTRAL_CARD_BORDER,
  },
  GUEST: {
    badge: NEUTRAL_ROLE_BADGE,
    avatar: UNIFIED_AVATAR,
    border: NEUTRAL_CARD_BORDER,
  },
};

type UsersViewMode = "CARD" | "TABLE";

function getViewModeStorageKey(userId: string | null) {
  return `ams_users_view_mode_${userId || "default"}`;
}

function readStoredUsersViewMode(userId: string | null): UsersViewMode {
  if (typeof window === "undefined") return "CARD";
  try {
    const val = window.localStorage.getItem(getViewModeStorageKey(userId));
    if (val === "TABLE" || val === "CARD") return val;
  } catch {
    // Ignore storage errors
  }
  return "CARD";
}

function writeStoredUsersViewMode(userId: string | null, mode: UsersViewMode) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(getViewModeStorageKey(userId), mode);
    window.dispatchEvent(new Event("users-view-mode-change"));
  } catch {
    // Ignore storage errors
  }
}

function subscribeUsersViewMode(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = () => cb();
  window.addEventListener("storage", onStorage);
  window.addEventListener("users-view-mode-change", onStorage);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("users-view-mode-change", onStorage);
  };
}

export default function UsersPage() {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [users, setUsers] = useState<User[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Session & Access info
  const { data: session, status, update: updateSession } = useSession();

  const [currentUserRole, setCurrentUserRole] = useState("");
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  // View Mode: Cards (default) vs Table, persisted per viewer
  const viewMode = useSyncExternalStore(
    subscribeUsersViewMode,
    () => readStoredUsersViewMode(session?.user?.id || currentUserId),
    () => "CARD" as UsersViewMode
  );
  const handleViewModeChange = useCallback(
    (next: UsersViewMode) => {
      writeStoredUsersViewMode(session?.user?.id || currentUserId, next);
    },
    [session?.user?.id, currentUserId]
  );

  // Filter States
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [siteFilter, setSiteFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [tlFilter, setTlFilter] = useState("ALL");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = viewMode === "CARD" ? 12 : 10;

  const syncOwnSessionIfSelf = async (updatedUser: User) => {
    if (!updatedUser || String(updatedUser.id) !== String(currentUserId)) return;
    const roleSet = new Set<string>();
    if (updatedUser.role) roleSet.add(updatedUser.role.toUpperCase());
    (updatedUser.siteAccess || []).forEach((sa) => {
      parseSiteRoles(sa.roles, sa.role).forEach((r) => roleSet.add(r));
    });
    const nextRoles = roleSet.size > 0 ? Array.from(roleSet) : ["GUEST"];
    const nextPrimary = (updatedUser.role || nextRoles[0] || "GUEST").toUpperCase();
    setActiveWorkspace(nextPrimary, nextRoles);
    await updateSession();
  };

  const isSuperAdmin = currentUserRole === "SUPER_ADMIN";
  const isAdminOrSuperAdmin = currentUserRole === "ADMIN" || currentUserRole === "SUPER_ADMIN";

  // Quick Action Modal States
  // 1. Migrate Team Lead Modal
  const [migrateTlUser, setMigrateTlUser] = useState<User | null>(null);
  const [selectedNewTlIds, setSelectedNewTlIds] = useState<string[]>([]);
  const [migratingTl, setMigratingTl] = useState(false);

  // 2. Migrate / Manage Sites Drawer
  const [migrateSitesUser, setMigrateSitesUser] = useState<User | null>(null);
  const [migrateSitesReadOnly, setMigrateSitesReadOnly] = useState(false);
  const [selectedSiteIds, setSelectedSiteIds] = useState<string[]>([]);
  const [selectedSiteRolesMap, setSelectedSiteRolesMap] = useState<Record<string, string[]>>({});
  const [migratingSites, setMigratingSites] = useState(false);

  // 3. Promote / Change Role Modal
  const [promoteRoleUser, setPromoteRoleUser] = useState<User | null>(null);
  const [selectedNewRole, setSelectedNewRole] = useState<string>("");
  const [promotingRole, setPromotingRole] = useState(false);

  // 4. Full Add / Edit Modal
  const [showModal, setShowModal] = useState(false);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [formSubmitted, setFormSubmitted] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; email?: string }>({});
  const [form, setForm] = useState({
    name: "",
    email: "",
    role: "WRITER",
    siteIds: [] as string[],
    siteRolesMap: {} as Record<string, string[]>,
    teamLeadIds: [] as string[],
    allowLinkLogAccess: false,
    approved: true,
    hasLeftCompany: false,
    commissionToPartyFund: false,
  });

  // Email validation for Add User
  const emailValidationError = useMemo(() => {
    if (editingUserId) return null;
    const trimmed = form.email.trim();
    if (!trimmed) return null;

    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    if (!emailRegex.test(trimmed)) {
      return "Invalid email format (e.g. name@fishtailinfosolutions.com)";
    }
    if (!trimmed.toLowerCase().endsWith("@fishtailinfosolutions.com")) {
      return "Email must belong to @fishtailinfosolutions.com";
    }
    if (users.some((u) => u.email.toLowerCase() === trimmed.toLowerCase())) {
      return "This email is already in use by another user";
    }
    return null;
  }, [form.email, editingUserId, users]);

  const isEmailValid = useMemo(() => {
    if (editingUserId) return true;
    const trimmed = form.email.trim();
    if (!trimmed) return false;
    return emailValidationError === null;
  }, [form.email, editingUserId, emailValidationError]);

  // Available Team Leads (includes global TEAM_LEADs AND users assigned TEAM_LEAD on any site)
  const teamLeads = useMemo(
    () =>
      users.filter(
        (u) =>
          u.role === "TEAM_LEAD" ||
          (u.siteAccess || []).some((sa) =>
            parseSiteRoles(sa.roles, sa.role).includes("TEAM_LEAD")
          )
      ),
    [users]
  );

  // Dashboard Stats
  const [stats, setStats] = useState<any>(null);

  // Fetch Users & Sites
  const fetchData = async (showLoading = false) => {
    if (!session?.user?.id) return;
    const stored = session.user.id;
    setCurrentUserId(stored);
    const uRole = session.user.role || "WRITER";
    setCurrentUserRole(uRole);

    if (uRole !== "ADMIN" && uRole !== "SUPER_ADMIN" && uRole !== "TEAM_LEAD") {
      setLoading(false);
      return;
    }

    try {
      if (showLoading && users.length === 0) setLoading(true);
      setLoadError(null);
      const [usersRes, sitesRes] = await Promise.all([
        fetch("/api/users", { cache: "no-store" }),
        fetch("/api/sites", { cache: "no-store" }),
      ]);
      if (!usersRes.ok) {
        throw new Error("Failed to fetch users");
      }
      const usersData = await usersRes.json();
      const sitesData = sitesRes.ok ? await sitesRes.json() : [];

      setUsers(Array.isArray(usersData) ? usersData : []);
      setSites(Array.isArray(sitesData) ? sitesData : []);
    } catch (e: any) {
      console.error(e);
      setLoadError(e?.message || "Failed to load users data");
      toast.error("Failed to load users data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [session?.user?.id, session?.user?.role]);

  // ─────────────────────────────────────────────────────────────────────────
  // QUICK ACTIONS: MIGRATE TL, SITES, ROLE
  // ─────────────────────────────────────────────────────────────────────────

  // 1. Team Lead Assignment / Migration (supports multiple TLs per writer)
  const handleOpenMigrateTl = (u: User) => {
    setMigrateTlUser(u);
    setSelectedNewTlIds(getUserTeamLeads(u).map((tl) => String(tl.id)));
  };

  const handleExecuteMigrateTl = async () => {
    if (!migrateTlUser) return;
    setMigratingTl(true);
    try {
      const res = await fetch(`/api/users/${migrateTlUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teamLeadIds: selectedNewTlIds,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to update Team Leads");
      }
      const updatedUser = await res.json();
      setUsers((prev) => prev.map((u) => (u.id === migrateTlUser.id ? updatedUser : u)));
      toast.success(
        selectedNewTlIds.length > 0
          ? `Updated ${selectedNewTlIds.length} Team Lead${selectedNewTlIds.length > 1 ? "s" : ""} for ${migrateTlUser.name}!`
          : `Removed Team Leads for ${migrateTlUser.name}`
      );
      setMigrateTlUser(null);
      fetchData(false);
    } catch (e: any) {
      toast.error(e.message || "Team Lead update failed");
    } finally {
      setMigratingTl(false);
    }
  };

  // 2. Sites Migration
  const handleOpenMigrateSites = (u: User, readOnly = false) => {
    setMigrateSitesUser(u);
    setMigrateSitesReadOnly(readOnly);
    const initialSiteIds = u.siteAccess ? u.siteAccess.map((sa) => sa.site.id) : [];
    setSelectedSiteIds(initialSiteIds);
    const rolesMap: Record<string, string[]> = {};
    (u.siteAccess || []).forEach((sa) => {
      const roles = parseSiteRoles(sa.roles, sa.role);
      rolesMap[sa.site.id] = roles.length > 0 ? roles : [u.role || "WRITER"];
    });
    setSelectedSiteRolesMap(rolesMap);
  };

  const handleToggleSiteSelection = (siteId: string) => {
    setSelectedSiteIds((prev) => {
      if (prev.includes(siteId)) {
        return prev.filter((id) => id !== siteId);
      } else {
        if (!selectedSiteRolesMap[siteId] || selectedSiteRolesMap[siteId].length === 0) {
          setSelectedSiteRolesMap((rMap) => ({
            ...rMap,
            [siteId]: [migrateSitesUser?.role || "WRITER"],
          }));
        }
        return [...prev, siteId];
      }
    });
  };

  const handleToggleMigrateSiteRole = (siteId: string, roleToToggle: string) => {
    setSelectedSiteRolesMap((prev) => {
      const currentRoles = prev[siteId] || [migrateSitesUser?.role || "WRITER"];
      let updatedRoles: string[];
      if (currentRoles.includes(roleToToggle)) {
        if (currentRoles.length === 1) {
          toast.error("A site must have at least one assigned role");
          return prev;
        }
        updatedRoles = currentRoles.filter((r) => r !== roleToToggle);
      } else {
        updatedRoles = [...currentRoles, roleToToggle];
      }
      return { ...prev, [siteId]: updatedRoles };
    });
  };

  const handleExecuteMigrateSites = async () => {
    if (!migrateSitesUser) return;
    setMigratingSites(true);
    try {
      const siteAccess = selectedSiteIds.map((siteId) => ({
        siteId,
        roles: selectedSiteRolesMap[siteId] || [migrateSitesUser.role || "WRITER"],
      }));

      const primaryInferredRole =
        migrateSitesUser.role ||
        (selectedSiteIds.length > 0 && selectedSiteRolesMap[selectedSiteIds[0]]?.[0]) ||
        "WRITER";

      const res = await fetch(`/api/users/${migrateSitesUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          siteAccess,
          siteIds: selectedSiteIds,
          role: primaryInferredRole,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to update site access");
      }
      const updatedUser = await res.json();
      setUsers((prev) => prev.map((u) => (u.id === migrateSitesUser.id ? updatedUser : u)));
      await syncOwnSessionIfSelf(updatedUser);
      toast.success(`Updated site access & roles for ${migrateSitesUser.name}!`);
      setMigrateSitesUser(null);
    } catch (e: any) {
      toast.error(e.message || "Site migration failed");
    } finally {
      setMigratingSites(false);
    }
  };

  // 3. Promote / Change Role
  const handleOpenPromoteRole = (u: User) => {
    setPromoteRoleUser(u);
    setSelectedNewRole(u.role || "WRITER");
  };

  const handleExecutePromoteRole = async () => {
    if (!promoteRoleUser || !selectedNewRole) return;
    setPromotingRole(true);
    try {
      const res = await fetch(`/api/users/${promoteRoleUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: selectedNewRole,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to change role");
      }
      const updatedUser = await res.json();
      setUsers((prev) => prev.map((u) => (u.id === promoteRoleUser.id ? updatedUser : u)));
      await syncOwnSessionIfSelf(updatedUser);
      toast.success(
        `Changed ${promoteRoleUser.name}'s role to ${ROLE_LABELS[selectedNewRole] || selectedNewRole}!`
      );
      setPromoteRoleUser(null);
      fetchData(false);
    } catch (e: any) {
      toast.error(e.message || "Role change failed");
    } finally {
      setPromotingRole(false);
    }
  };

  // 4. Quick Toggle Approval Status
  const handleQuickToggleApproval = async (u: User) => {
    if (!isAdminOrSuperAdmin) return;
    if (u.role === "SUPER_ADMIN" && !isSuperAdmin) {
      toast.error("Cannot modify Super Admin");
      return;
    }
    if (u.hasLeftCompany) {
      toast.error("Cannot approve access for a former employee. Please restore them to active first.");
      return;
    }
    const nextApproved = !u.approved;
    try {
      const payload: any = { approved: nextApproved };
      if (nextApproved) {
        payload.hasLeftCompany = false;
        if (!u.role) {
          const siteRole = u.siteAccess?.[0]?.roles?.split(",")?.[0]?.trim() || u.siteAccess?.[0]?.role;
          payload.role = siteRole || "WRITER";
        }
      }
      const res = await fetch(`/api/users/${u.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to toggle status");
      }
      const updatedUser = await res.json();
      setUsers((prev) => prev.map((user) => (user.id === u.id ? updatedUser : user)));
      toast.success(`${u.name} is now ${nextApproved ? "Approved" : "Pending Approval"}`);
    } catch (e: any) {
      toast.error(e.message || "Failed to toggle approval");
    }
  };

  // Quick Toggle Left Company Status
  const handleQuickToggleLeftCompany = async (u: User) => {
    if (!isAdminOrSuperAdmin) return;
    if (u.role === "SUPER_ADMIN" && !isSuperAdmin) {
      toast.error("Cannot modify Super Admin");
      return;
    }
    const nextLeft = !u.hasLeftCompany;
    try {
      const payload: any = { hasLeftCompany: nextLeft };
      if (nextLeft) {
        payload.approved = false;
        payload.commissionToPartyFund = false;
      }
      const res = await fetch(`/api/users/${u.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to toggle departure status");
      }
      const updatedUser = await res.json();
      setUsers((prev) => prev.map((user) => (user.id === u.id ? updatedUser : user)));
      toast.success(
        nextLeft
          ? `${u.name} marked as Left Company. Access revoked & commissions routed to Party Fund!`
          : `${u.name} marked as active employee.`
      );
    } catch (e: any) {
      toast.error(e.message || "Failed to toggle departure status");
    }
  };

  // Quick Toggle Commission to Party Fund
  const handleQuickTogglePartyFund = async (u: User) => {
    if (!isAdminOrSuperAdmin) return;
    if (u.role === "SUPER_ADMIN" && !isSuperAdmin) {
      toast.error("Cannot modify Super Admin");
      return;
    }
    const nextParty = !u.commissionToPartyFund;
    try {
      const res = await fetch(`/api/users/${u.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ commissionToPartyFund: nextParty }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to toggle party fund routing");
      }
      const updatedUser = await res.json();
      setUsers((prev) => prev.map((user) => (user.id === u.id ? updatedUser : user)));
      toast.success(
        nextParty
          ? `${u.name}'s commissions will route directly to Party Fund!`
          : `${u.name}'s commissions restored to standard payout.`
      );
    } catch (e: any) {
      toast.error(e.message || "Failed to toggle party fund routing");
    }
  };

  // 5. Full Add / Edit Modal
  const openAddModal = () => {
    setEditingUserId(null);
    setForm({
      name: "",
      email: "",
      role: "WRITER",
      siteIds: [],
      siteRolesMap: {},
      teamLeadIds: [],
      allowLinkLogAccess: false,
      approved: true,
      hasLeftCompany: false,
      commissionToPartyFund: false,
    });
    setError("");
    setFieldErrors({});
    setFormSubmitted(false);
    setShowModal(true);
  };

  const openEditModal = (u: User) => {
    setEditingUserId(u.id);
    const hasLeft = Boolean(u.hasLeftCompany);
    const sRolesMap: Record<string, string[]> = {};
    (u.siteAccess || []).forEach((sa) => {
      const roles = parseSiteRoles(sa.roles, sa.role);
      sRolesMap[sa.site.id] = roles.length > 0 ? roles : [u.role || "WRITER"];
    });
    setForm({
      name: u.name,
      email: u.email,
      role: u.role || "WRITER",
      siteIds: u.siteAccess ? u.siteAccess.map((sa) => sa.site.id) : [],
      siteRolesMap: sRolesMap,
      teamLeadIds: getUserTeamLeads(u).map((tl) => String(tl.id)),
      allowLinkLogAccess: u.allowLinkLogAccess,
      approved: hasLeft ? false : Boolean(u.approved),
      hasLeftCompany: hasLeft,
      commissionToPartyFund: hasLeft ? false : Boolean(u.commissionToPartyFund),
    });
    setError("");
    setFieldErrors({});
    setFormSubmitted(false);
    setShowModal(true);
  };

  const handleSaveUser = async () => {
    setFormSubmitted(true);
    const trimmedName = form.name.trim();
    const trimmedEmail = form.email.trim().toLowerCase();
    const editingOrig = editingUserId ? users.find((u) => u.id === editingUserId) : null;
    const isNameUnchangedOnEdit = Boolean(
      editingUserId && editingOrig && trimmedName === (editingOrig.name || "").trim()
    );

    const errors: { name?: string; email?: string } = {};

    if (!isNameUnchangedOnEdit) {
      const nameValidation = validateUserName(trimmedName);
      if (!nameValidation.isValid) {
        errors.name = nameValidation.error;
      }
    }

    if (!editingUserId) {
      if (!trimmedEmail) {
        errors.email = "Please enter an email address";
      } else {
        const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
        if (!emailRegex.test(trimmedEmail)) {
          errors.email = "Invalid email format (e.g. name@fishtailinfosolutions.com)";
        } else if (!trimmedEmail.endsWith("@fishtailinfosolutions.com")) {
          errors.email = "Email must belong to @fishtailinfosolutions.com corporate domain";
        } else if (users.some((u) => u.email.toLowerCase() === trimmedEmail)) {
          errors.email = "A user with this email address already exists";
        }
      }
    }

    setFieldErrors(errors);

    if (errors.name && errors.email) {
      const msg = "Please enter full name and email address";
      setError(msg);
      toast.error(msg);
      return;
    }

    if (errors.name) {
      setError(errors.name);
      toast.error(errors.name);
      return;
    }

    if (errors.email) {
      setError(errors.email);
      toast.error(errors.email);
      return;
    }

    if (form.hasLeftCompany && form.approved) {
      const msg = "A former employee (Has Left Company) cannot have login access approved.";
      setError(msg);
      toast.error(msg);
      return;
    }

    setSaving(true);
    setError("");
    try {
      const url = editingUserId ? `/api/users/${editingUserId}` : "/api/users";
      const method = editingUserId ? "PATCH" : "POST";
      const isGlobalOrGuestFormRole =
        form.role === "ADMIN" || form.role === "SUPER_ADMIN" || form.role === "GUEST";
      const roleChangedFromOrig = Boolean(editingOrig && editingOrig.role !== form.role);
      const shouldOmitSiteAccessOnAdminEdit =
        Boolean(editingOrig) &&
        !roleChangedFromOrig &&
        (form.role === "ADMIN" || form.role === "SUPER_ADMIN");

      const siteAccess = isGlobalOrGuestFormRole
        ? []
        : form.siteIds.map((siteId) => ({
          siteId,
          roles: form.siteRolesMap[siteId] || [form.role || "WRITER"],
        }));

      const payload: any = {
        ...form,
        ...(isGlobalOrGuestFormRole ? { siteIds: [], siteRolesMap: {}, teamLeadIds: [] } : {}),
        creatorId: currentUserId,
        ...(shouldOmitSiteAccessOnAdminEdit ? {} : { siteAccess }),
      };

      if (shouldOmitSiteAccessOnAdminEdit) {
        delete payload.siteIds;
        delete payload.siteAccess;
      }

      if (isNameUnchangedOnEdit) {
        delete payload.name;
      } else {
        payload.name = trimmedName;
      }

      if (!editingUserId) {
        payload.email = trimmedEmail;
      }

      if (payload.hasLeftCompany) {
        payload.approved = false;
        payload.commissionToPartyFund = true;
      } else if (payload.approved) {
        payload.hasLeftCompany = false;
      }

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save user");

      if (editingUserId) {
        setUsers((prev) => prev.map((u) => (u.id === editingUserId ? data : u)));
        await syncOwnSessionIfSelf(data);
        toast.success("User updated successfully!");
      } else {
        setUsers((prev) => [data, ...prev]);
        toast.success("User created successfully!");
      }
      setShowModal(false);
      fetchData(false);
    } catch (e: any) {
      setError(e.message || "Failed to save user");
    } finally {
      setSaving(false);
    }
  };

  // ─────────────────────────────────────────────────────────────────────────
  // FUZZY SEARCH & FILTERS
  // ─────────────────────────────────────────────────────────────────────────
  const filtered = useMemo(
    () =>
      filterManagedUsers(users, {
        currentUserRole,
        currentUserId,
        roleFilter,
        siteFilter,
        tlFilter,
        statusFilter,
        search,
      }),
    [users, currentUserRole, currentUserId, roleFilter, siteFilter, tlFilter, statusFilter, search]
  );

  const orgActiveCount = useMemo(
    () =>
      users.filter((u) => {
        if (currentUserRole === "ADMIN" && u.role === "SUPER_ADMIN") return false;
        if (
          currentUserRole === "TEAM_LEAD" &&
          !getHelperUserTeamLeads(u).some((tl) => tl.id === currentUserId)
        ) {
          return false;
        }
        return !u.hasLeftCompany;
      }).length,
    [users, currentUserRole, currentUserId]
  );

  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (roleFilter !== "ALL") count++;
    if (siteFilter !== "ALL") count++;
    if (tlFilter !== "ALL") count++;
    if (statusFilter !== "ALL") count++;
    return count;
  }, [roleFilter, siteFilter, tlFilter, statusFilter]);

  const hasAnyFilter = Boolean(search.trim()) || activeFiltersCount > 0;

  const totalPages = Math.ceil(filtered.length / itemsPerPage);
  const paginated = filtered.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const getInitials = (name: string) => {
    if (!name) return "U";
    const cleaned = name.replace(/[^\p{L}\s]/gu, "").trim();
    if (!cleaned) return name.substring(0, 2).toUpperCase() || "U";
    return cleaned
      .split(/\s+/)
      .map((n) => n[0])
      .join("")
      .substring(0, 2)
      .toUpperCase();
  };

  // ─────────────────────────────────────────────────────────────────────────
  // PAGINATION RENDERER
  // ─────────────────────────────────────────────────────────────────────────
  const renderPagination = () => {
    if (totalPages <= 1) return null;

    const pageSize = 5;
    const currentBlock = Math.floor((currentPage - 1) / pageSize);
    const start = currentBlock * pageSize + 1;
    const end = Math.min(totalPages, start + pageSize - 1);

    const pages = [];
    for (let i = start; i <= end; i++) {
      pages.push(i);
    }

    return (
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mt-6 py-3 px-2 border-t border-slate-200 dark:border-slate-800 text-xs">
        <p className="font-semibold text-slate-400">
          Showing {filtered.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1}-
          {Math.min(currentPage * itemsPerPage, filtered.length)} of {filtered.length} users
        </p>
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            onClick={() => setCurrentPage(1)}
            disabled={currentPage === 1}
            className="px-2.5 h-7 flex items-center justify-center rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 transition cursor-pointer"
            title="First Page"
          >
            First
          </button>
          <button
            onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
            disabled={currentPage === 1}
            className="w-7 h-7 flex items-center justify-center rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 transition cursor-pointer"
            title="Previous Page"
          >
            &lt;
          </button>

          {pages.map((p) => (
            <button
              key={p}
              onClick={() => setCurrentPage(p)}
              className={`w-7 h-7 flex items-center justify-center rounded-lg text-xs font-bold transition-all cursor-pointer ${currentPage === p
                ? "bg-[#6D8196] text-white border border-[#6D8196] shadow-xs"
                : "bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
                }`}
            >
              {p}
            </button>
          ))}

          <button
            onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
            disabled={currentPage === totalPages || totalPages === 0}
            className="w-7 h-7 flex items-center justify-center rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 transition cursor-pointer"
            title="Next Page"
          >
            &gt;
          </button>
          <button
            onClick={() => setCurrentPage(totalPages)}
            disabled={currentPage === totalPages || totalPages === 0}
            className="px-2.5 h-7 flex items-center justify-center rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 transition cursor-pointer"
            title="Last Page"
          >
            Last
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto min-h-screen bg-[#F5F7FA] dark:bg-slate-950 text-[#10132C] dark:text-slate-200 transition-colors pb-24 sm:pb-10">
      {/* ───────────────────────────────────────────────────────────────── */}
      {/* HEADER ROW */}
      {/* ───────────────────────────────────────────────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200/80 dark:border-indigo-800/60 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shadow-2xs shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-bold text-[#10132C] dark:text-[#F3F5F7] tracking-tight">
                {currentUserRole === "TEAM_LEAD" ? "Your Team Members" : "User management"}
              </h1>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white dark:bg-[#1C222B] text-slate-700 dark:text-[#A3ACB8] border border-slate-200/80 dark:border-[#2A313B]">
                {orgActiveCount} active
              </span>
              {hasAnyFilter && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60">
                  {filtered.length} matching
                </span>
              )}
            </div>
            <p className="text-[#565D73] dark:text-[#77818E] text-xs sm:text-[13px] font-medium mt-0.5">
              Manage roles, site access, approvals and team leads.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* View Mode Toggle: Cards vs Table */}
          <div
            role="group"
            aria-label="User layout mode"
            className="inline-flex items-center bg-white dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] p-1 rounded-xl shadow-2xs"
          >
            {(["CARD", "TABLE"] as const).map((mode) => {
              const active = viewMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleViewModeChange(mode)}
                  className={`relative flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg text-xs font-semibold transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                    active
                      ? "text-white"
                      : "text-slate-600 dark:text-[#A3ACB8] hover:text-slate-900 dark:hover:text-[#F3F5F7]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="users-view-mode-pill"
                      transition={{
                        duration: prefersReducedMotion ? 0 : 0.16,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      className="absolute inset-0 rounded-lg bg-indigo-600 shadow-2xs"
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-1.5">
                    {mode === "CARD" ? (
                      <>
                        <LayoutGrid className="w-3.5 h-3.5" />
                        <span>Cards</span>
                      </>
                    ) : (
                      <>
                        <TableIcon className="w-3.5 h-3.5" />
                        <span>Table</span>
                      </>
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          <Link
            href="/calendar"
            className="min-h-[40px] px-3.5 py-2 bg-white dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] text-slate-700 dark:text-[#F3F5F7] rounded-xl text-xs font-semibold hover:bg-slate-50 dark:hover:bg-[#1C222B] shadow-2xs transition flex items-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <CalendarIcon className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>Work calendar</span>
          </Link>

          {isAdminOrSuperAdmin && (
            <button
              type="button"
              onClick={openAddModal}
              className="min-h-[40px] px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-2xs transition flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add user</span>
            </button>
          )}
        </div>
      </div>

      {/* ───────────────────────────────────────────────────────────────── */}
      {/* STATS METRIC CARDS */}
      {/* ───────────────────────────────────────────────────────────────── */}
      {stats && currentUserRole !== "TEAM_LEAD" && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                Total Writers
              </span>
              <div className="w-7 h-7 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                <Users className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl sm:text-3xl font-black text-slate-800 dark:text-white mt-2">
              {users.filter((u) => u.role === "WRITER").length}
            </p>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                Total Linkers
              </span>
              <div className="w-7 h-7 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                <Users className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl sm:text-3xl font-black text-slate-800 dark:text-white mt-2">
              {users.filter((u) => u.role === "LINKER").length}
            </p>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                Team Leads
              </span>
              <div className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <Award className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl sm:text-3xl font-black text-slate-800 dark:text-white mt-2">
              {teamLeads.length}
            </p>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                Approved Users
              </span>
              <div className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                <ShieldCheck className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl sm:text-3xl font-black text-slate-800 dark:text-white mt-2">
              {users.filter((u) => u.approved).length}{" "}
              <span className="text-xs text-slate-400 font-semibold">/ {users.length}</span>
            </p>
          </div>
        </div>
      )}

      {/* ───────────────────────────────────────────────────────────────── */}
      {/* SEARCH & FILTERS BAR */}
      {/* ───────────────────────────────────────────────────────────────── */}
      <SearchFilterBar className="mb-6">
        {/* Fuzzy Search Input + Mobile Filter Button */}
        <div className="flex items-center gap-2 w-full lg:flex-1 lg:max-w-md">
          <SearchInput
            value={search}
            onChange={(val) => {
              setSearch(val);
              setCurrentPage(1);
            }}
            placeholder="Search name, email, role, site, TL..."
            className="flex-1"
            inputClassName="w-full h-11 sm:h-9 pl-9 pr-8 text-[16px] sm:text-xs font-medium bg-slate-50/90 dark:bg-slate-800/80 border border-slate-200/90 dark:border-slate-700/80 hover:border-slate-300 dark:hover:border-slate-600 focus:bg-white dark:focus:bg-slate-900 rounded-xl text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500 transition shadow-2xs"
          />

          <button
            type="button"
            onClick={() => setMobileFiltersOpen(true)}
            className="sm:hidden min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>Filters</span>
            {activeFiltersCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-bold">
                {activeFiltersCount}
              </span>
            )}
          </button>
        </div>

        {/* Desktop & Tablet Quick Filters */}
        <div className="hidden sm:flex flex-wrap items-center gap-2">
          {/* Role Filter */}
          <CustomSelect
            value={roleFilter}
            onChange={(val) => {
              setRoleFilter(val);
              setCurrentPage(1);
            }}
            options={[
              { value: "ALL", label: "All roles" },
              ...(isSuperAdmin ? [{ value: "SUPER_ADMIN", label: "Super Admin" }] : []),
              { value: "ADMIN", label: "Admin" },
              { value: "TEAM_LEAD", label: "Team Lead" },
              { value: "WRITER", label: "Writer" },
              { value: "LINKER", label: "Linker" },
              { value: "PRODUCT_RESEARCHER", label: "Product Researcher" },
              { value: "GUEST", label: "Guest / Pending" },
            ]}
            className="w-40 shrink-0"
          />

          {/* Site Filter */}
          <CustomSelect
            value={siteFilter}
            onChange={(val) => {
              setSiteFilter(val);
              setCurrentPage(1);
            }}
            options={[
              { value: "ALL", label: "All sites" },
              ...sites.map((s) => ({ value: String(s.id), label: s.name })),
            ]}
            searchable={sites.length > 5}
            searchPlaceholder="Search site..."
            className="w-40 shrink-0"
          />

          {/* Team Lead Filter */}
          <CustomSelect
            value={tlFilter}
            onChange={(val) => {
              setTlFilter(val);
              setCurrentPage(1);
            }}
            options={[
              { value: "ALL", label: "All team leads" },
              { value: "NONE", label: "No TL Assigned" },
              ...teamLeads.map((tl) => ({ value: String(tl.id), label: tl.name })),
            ]}
            searchable={teamLeads.length > 5}
            searchPlaceholder="Search team lead..."
            className="w-44 shrink-0"
          />

          {/* Status Filter */}
          <CustomSelect
            value={statusFilter}
            onChange={(val) => {
              setStatusFilter(val);
              setCurrentPage(1);
            }}
            options={[
              { value: "ALL", label: "All statuses" },
              { value: "ACTIVE", label: "Active Employees" },
              { value: "LEFT", label: "Left Company" },
              { value: "APPROVED", label: "Approved Only" },
              { value: "PENDING", label: "Pending Only" },
            ]}
            className="w-40 shrink-0"
          />

          {hasAnyFilter && (
            <FilterResetButton
              onClick={() => {
                setSearch("");
                setRoleFilter("ALL");
                setSiteFilter("ALL");
                setTlFilter("ALL");
                setStatusFilter("ALL");
                setCurrentPage(1);
              }}
            />
          )}
        </div>
      </SearchFilterBar>

      {/* Mobile Filter Sheet */}
      <AnimatePresence>
        {mobileFiltersOpen && (
          <div className="sm:hidden fixed inset-0 z-[105] flex flex-col justify-end">
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
              onClick={() => setMobileFiltersOpen(false)}
              className="fixed inset-0 bg-slate-950/50"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Filter users"
              initial={prefersReducedMotion ? false : { y: "100%" }}
              animate={{ y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { y: "100%" }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 bg-white dark:bg-slate-900 rounded-t-2xl border-t border-slate-200 dark:border-slate-800 p-4 space-y-3 pb-[calc(1rem+env(safe-area-inset-bottom))]"
            >
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  Filters
                </span>
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen(false)}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-2.5">
                <CustomSelect
                  value={roleFilter}
                  onChange={(val) => { setRoleFilter(val); setCurrentPage(1); }}
                  options={[
                    { value: "ALL", label: "All roles" },
                    ...(isSuperAdmin ? [{ value: "SUPER_ADMIN", label: "Super Admin" }] : []),
                    { value: "ADMIN", label: "Admin" },
                    { value: "TEAM_LEAD", label: "Team Lead" },
                    { value: "WRITER", label: "Writer" },
                    { value: "LINKER", label: "Linker" },
                    { value: "PRODUCT_RESEARCHER", label: "Product Researcher" },
                    { value: "GUEST", label: "Guest / Pending" },
                  ]}
                  className="w-full"
                />
                <CustomSelect
                  value={siteFilter}
                  onChange={(val) => { setSiteFilter(val); setCurrentPage(1); }}
                  options={[
                    { value: "ALL", label: "All sites" },
                    ...sites.map((s) => ({ value: String(s.id), label: s.name })),
                  ]}
                  searchable={sites.length > 5}
                  searchPlaceholder="Search site..."
                  className="w-full"
                />
                <CustomSelect
                  value={tlFilter}
                  onChange={(val) => { setTlFilter(val); setCurrentPage(1); }}
                  options={[
                    { value: "ALL", label: "All team leads" },
                    { value: "NONE", label: "No TL Assigned" },
                    ...teamLeads.map((tl) => ({ value: String(tl.id), label: tl.name })),
                  ]}
                  className="w-full"
                />
                <CustomSelect
                  value={statusFilter}
                  onChange={(val) => { setStatusFilter(val); setCurrentPage(1); }}
                  options={[
                    { value: "ALL", label: "All statuses" },
                    { value: "ACTIVE", label: "Active Employees" },
                    { value: "LEFT", label: "Left Company" },
                    { value: "APPROVED", label: "Approved Only" },
                    { value: "PENDING", label: "Pending Only" },
                  ]}
                  className="w-full"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                {hasAnyFilter && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch("");
                      setRoleFilter("ALL");
                      setSiteFilter("ALL");
                      setTlFilter("ALL");
                      setStatusFilter("ALL");
                      setCurrentPage(1);
                    }}
                    className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Reset filters
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen(false)}
                  className="flex-1 min-h-[44px] rounded-xl bg-indigo-600 text-white text-xs font-semibold"
                >
                  Apply ({filtered.length})
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ───────────────────────────────────────────────────────────────── */}
      {/* MAIN CONTENT AREA */}
      {/* ───────────────────────────────────────────────────────────────── */}
      {loading && users.length === 0 ? (
        <div className="py-16 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800">
          <LoadingScreen
            message="Loading team members..."
            subtext="Fetching user profiles, permissions, sites, and Team Lead linkages"
            size="md"
          />
        </div>
      ) : loadError && users.length === 0 ? (
        <div className="p-12 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-3">
          <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">
            Unable to load users
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">{loadError}</p>
          <button
            type="button"
            onClick={() => fetchData(true)}
            className="min-h-[40px] px-4 rounded-xl bg-indigo-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-16 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-3">
          <Users className="w-12 h-12 text-slate-300 dark:text-slate-700 mx-auto" />
          <h3 className="text-base font-bold text-slate-700 dark:text-slate-300">No users found</h3>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            Try adjusting your search query, role filter, site filter, or Team Lead selection.
          </p>
          {hasAnyFilter && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setRoleFilter("ALL");
                setSiteFilter("ALL");
                setTlFilter("ALL");
                setStatusFilter("ALL");
                setCurrentPage(1);
              }}
              className="min-h-[38px] px-4 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-semibold cursor-pointer"
            >
              Reset filters
            </button>
          )}
        </div>
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={viewMode}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0 }}
            transition={{
              duration: prefersReducedMotion ? 0 : 0.18,
              ease: [0.22, 1, 0.36, 1],
            }}
          >
            {viewMode === "CARD" ? (
              <UserCardGrid
                users={paginated as ManagedUser[]}
                currentUserRole={currentUserRole}
                isSuperAdmin={isSuperAdmin}
                isAdminOrSuperAdmin={isAdminOrSuperAdmin}
                onOpenRole={(u) => handleOpenPromoteRole(u as User)}
                onOpenTl={(u) => handleOpenMigrateTl(u as User)}
                onOpenSites={(u, ro) => handleOpenMigrateSites(u as User, ro)}
                onToggleApproval={(u) => handleQuickToggleApproval(u as User)}
                onToggleLeftCompany={(u) => handleQuickToggleLeftCompany(u as User)}
                onTogglePartyFund={(u) => handleQuickTogglePartyFund(u as User)}
                onOpenEdit={(u) => openEditModal(u as User)}
              />
            ) : (
              <UserTableView
                users={paginated as ManagedUser[]}
                currentUserRole={currentUserRole}
                isSuperAdmin={isSuperAdmin}
                isAdminOrSuperAdmin={isAdminOrSuperAdmin}
                onOpenRole={(u) => handleOpenPromoteRole(u as User)}
                onOpenTl={(u) => handleOpenMigrateTl(u as User)}
                onOpenSites={(u, ro) => handleOpenMigrateSites(u as User, ro)}
                onToggleApproval={(u) => handleQuickToggleApproval(u as User)}
                onToggleLeftCompany={(u) => handleQuickToggleLeftCompany(u as User)}
                onTogglePartyFund={(u) => handleQuickTogglePartyFund(u as User)}
                onOpenEdit={(u) => openEditModal(u as User)}
              />
            )}
            {renderPagination()}
          </motion.div>
        </AnimatePresence>
      )}

      {/* ───────────────────────────────────────────────────────────────── */}
      {/* MODAL 1: MIGRATE TEAM LEAD                                        */}
      {/* ───────────────────────────────────────────────────────────────── */}
      {migrateTlUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-100 dark:border-slate-800 w-full max-w-md overflow-hidden animate-scaleIn max-h-[90vh] overflow-y-auto">
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 flex items-center justify-center font-bold">
                  <ArrowRightLeft className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    Assign Team Leads
                  </h3>
                  <p className="text-[11px] text-slate-400">Select one or more Team Leads for this writer</p>
                </div>
              </div>
              <button
                onClick={() => setMigrateTlUser(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-6 space-y-4 text-xs">
              {/* Target User Info */}
              <div className="p-3 rounded-2xl bg-[#FAF9F5] dark:bg-slate-850 border border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-3">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase">Writer</span>
                  <p className="font-black text-slate-800 dark:text-white text-sm">
                    {migrateTlUser.name}
                  </p>
                </div>
                <div className="text-right min-w-0">
                  <span className="text-[10px] font-bold text-slate-400 uppercase">Current TLs</span>
                  <p className="font-bold text-emerald-600 dark:text-emerald-400 text-xs truncate max-w-[200px]">
                    {getUserTeamLeads(migrateTlUser).map((tl) => tl.name).join(", ") || "None (Unassigned)"}
                  </p>
                </div>
              </div>

              {/* Multi-Select Team Leads */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    Select Team Leads ({selectedNewTlIds.length} Selected)
                  </label>
                  {selectedNewTlIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedNewTlIds([])}
                      className="text-[10px] font-bold text-rose-500 hover:underline cursor-pointer"
                    >
                      Clear All
                    </button>
                  )}
                </div>
                <div className="max-h-56 overflow-y-auto space-y-1.5 p-2 rounded-2xl bg-[#FAF9F5] dark:bg-slate-850 border border-slate-200 dark:border-slate-800">
                  {teamLeads.filter((tl) => String(tl.id) !== String(migrateTlUser.id)).length === 0 ? (
                    <p className="text-center py-4 text-slate-400 italic">No Team Leads available</p>
                  ) : (
                    teamLeads
                      .filter((tl) => String(tl.id) !== String(migrateTlUser.id))
                      .map((tl) => {
                        const tlIdStr = String(tl.id);
                        const isChecked = selectedNewTlIds.includes(tlIdStr);
                        const tlSites =
                          tl.role !== "TEAM_LEAD"
                            ? (tl.siteAccess || [])
                              .filter((sa) => parseSiteRoles(sa.roles, sa.role).includes("TEAM_LEAD"))
                              .map((sa) => sa.site?.name)
                              .filter(Boolean)
                            : [];
                        return (
                          <button
                            key={tl.id}
                            type="button"
                            onClick={() =>
                              setSelectedNewTlIds((prev) =>
                                prev.includes(tlIdStr)
                                  ? prev.filter((id) => id !== tlIdStr)
                                  : [...prev, tlIdStr]
                              )
                            }
                            className={`w-full px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 transition cursor-pointer ${isChecked
                                ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200"
                                : "bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300"
                              }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition ${isChecked
                                    ? "bg-emerald-600 border-emerald-600 text-white"
                                    : "border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800"
                                  }`}
                              >
                                {isChecked && <Check className="w-3 h-3" />}
                              </span>
                              <span className="font-bold truncate">
                                {tl.name}
                                {tlSites.length > 0 && (
                                  <span className="ml-1.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                                    (Site TL: {tlSites.join(", ")})
                                  </span>
                                )}
                              </span>
                            </div>
                            <span className="text-[10px] font-semibold text-slate-400 shrink-0">
                              {tl.teamMembers?.length || 0} writers
                            </span>
                          </button>
                        );
                      })
                  )}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200/60 dark:border-blue-900/40 text-[11px] text-blue-700 dark:text-blue-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <p>
                  All selected Team Leads will receive notifications, calendar access, and review
                  permissions for this writer&apos;s articles.
                </p>
              </div>
            </div>

            <div className="px-6 py-4 bg-[#FAF9F5] dark:bg-slate-850 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5">
              <button
                onClick={() => setMigrateTlUser(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleExecuteMigrateTl}
                disabled={migratingTl}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold shadow-xs transition flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowRightLeft className="w-3.5 h-3.5" />
                <span>{migratingTl ? "Saving..." : "Save Team Leads"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ───────────────────────────────────────────────────────────────── */}
      {/* DRAWER 2: MIGRATE / MANAGE SITES                                  */}
      {/* ───────────────────────────────────────────────────────────────── */}
      <UserSiteManagerDrawer
        user={migrateSitesUser as ManagedUser | null}
        sites={sites}
        selectedSiteIds={selectedSiteIds}
        selectedSiteRolesMap={selectedSiteRolesMap}
        saving={migratingSites}
        readOnly={migrateSitesReadOnly}
        isSuperAdmin={isSuperAdmin}
        onClose={() => setMigrateSitesUser(null)}
        onToggleSite={handleToggleSiteSelection}
        onToggleSiteRole={handleToggleMigrateSiteRole}
        onSelectAllSites={() => {
          const allIds = sites.map((s) => s.id);
          setSelectedSiteIds(allIds);
          setSelectedSiteRolesMap((prev) => {
            const next = { ...prev };
            for (const id of allIds) {
              if (!next[id] || next[id].length === 0) {
                next[id] = [migrateSitesUser?.role || "WRITER"];
              }
            }
            return next;
          });
        }}
        onClearAllSites={() => setSelectedSiteIds([])}
        onSave={handleExecuteMigrateSites}
      />

      {/* ───────────────────────────────────────────────────────────────── */}
      {/* MODAL 3: PROMOTE / CHANGE ROLE                                    */}
      {/* ───────────────────────────────────────────────────────────────── */}
      {promoteRoleUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-100 dark:border-slate-800 w-full max-w-md overflow-hidden animate-scaleIn max-h-[90vh] overflow-y-auto">
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-purple-50 dark:bg-purple-950/40 text-purple-600 flex items-center justify-center font-bold">
                  <Award className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    Promote & Change Role
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Modify permissions and title for {promoteRoleUser.name}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setPromoteRoleUser(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-6 space-y-4 text-xs">
              {/* Current Role Banner */}
              <div className="p-3 rounded-2xl bg-[#FAF9F5] dark:bg-slate-850 border border-slate-200/70 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase">User</span>
                  <p className="font-black text-slate-800 dark:text-white text-sm">
                    {promoteRoleUser.name}
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-[10px] font-bold text-slate-400 uppercase">Current</span>
                  <p className="font-bold text-purple-600 dark:text-purple-400 text-xs">
                    {ROLE_LABELS[promoteRoleUser.role || "WRITER"] || promoteRoleUser.role}
                  </p>
                </div>
              </div>

              {/* Role Selection List */}
              <div className="space-y-2">
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Select New Role
                </label>

                <div className="space-y-2">
                  {[
                    {
                      role: "WRITER",
                      label: "Writer",
                      desc: "Writes articles, assigned to a Team Lead, gets writer commissions",
                      color: "text-amber-600",
                    },
                    {
                      role: "LINKER",
                      label: "Linker",
                      desc: "Manages links, adds products, independent tracking",
                      color: "text-rose-600",
                    },
                    {
                      role: "TEAM_LEAD",
                      label: "Team Lead",
                      desc: "Reviews articles, manages writers, earns TL override commissions",
                      color: "text-emerald-600",
                    },
                    {
                      role: "PRODUCT_RESEARCHER",
                      label: "Product Researcher",
                      desc: "Can add, edit, and manage products across all sites. No link management, articles, or commission access.",
                      color: "text-amber-500",
                    },
                    {
                      role: "GUEST",
                      label: "Guest / Pending",
                      desc: "Pending approval. Read-only access to products and commission rates.",
                      color: "text-slate-500",
                    },
                    ...(isSuperAdmin
                      ? [
                        {
                          role: "ADMIN",
                          label: "Admin",
                          desc: "Full administrative capabilities across users, articles, and logs",
                          color: "text-blue-600",
                        },
                        {
                          role: "SUPER_ADMIN",
                          label: "Super Admin",
                          desc: "Complete platform command, full authority to manage all roles and super admins",
                          color: "text-purple-600",
                        },
                      ]
                      : []),
                  ].map((r) => {
                    const isSelected = selectedNewRole === r.role;
                    return (
                      <button
                        key={r.role}
                        type="button"
                        onClick={() => setSelectedNewRole(r.role)}
                        className={`w-full p-3 rounded-2xl border text-left transition-all flex items-center justify-between cursor-pointer ${isSelected
                          ? "bg-purple-50/70 dark:bg-purple-950/40 border-purple-300 dark:border-purple-800 shadow-2xs"
                          : "bg-[#FAF9F5] dark:bg-slate-850 border-slate-200 dark:border-slate-800 hover:border-slate-300"
                          }`}
                      >
                        <div className="min-w-0 pr-2">
                          <div className="flex items-center gap-1.5">
                            <span className={`font-black text-xs ${r.color}`}>{r.label}</span>
                            {isSelected && (
                              <span className="px-1.5 py-0.2 rounded text-[9px] font-extrabold bg-purple-200 text-purple-800 dark:bg-purple-800 dark:text-purple-200">
                                Selected
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400 mt-0.5">{r.desc}</p>
                        </div>
                        <div
                          className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${isSelected
                            ? "bg-purple-600 text-white"
                            : "border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                            }`}
                        >
                          {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {selectedNewRole === "TEAM_LEAD" && promoteRoleUser.role === "WRITER" && (
                <div className="p-3 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-900/40 text-[11px] text-emerald-700 dark:text-emerald-300 flex items-start gap-2">
                  <ArrowUpCircle className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                  <p>
                    <strong>Promotion Note:</strong> Promoting to Team Lead will automatically
                    remove their current Team Lead assignment and allow assigning writers directly to
                    them.
                  </p>
                </div>
              )}
            </div>

            <div className="px-6 py-4 bg-[#FAF9F5] dark:bg-slate-850 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5">
              <button
                onClick={() => setPromoteRoleUser(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleExecutePromoteRole}
                disabled={promotingRole || selectedNewRole === promoteRoleUser.role}
                className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white text-xs font-bold shadow-xs transition flex items-center gap-1.5 cursor-pointer"
              >
                <Award className="w-3.5 h-3.5" />
                <span>{promotingRole ? "Updating..." : "Confirm Role Change"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ───────────────────────────────────────────────────────────────── */}
      {/* MODAL 4: FULL ADD / EDIT USER MODAL                               */}
      {/* ───────────────────────────────────────────────────────────────── */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-100 dark:border-slate-800 w-full max-w-2xl sm:max-w-3xl max-h-[92vh] flex flex-col overflow-hidden animate-scaleIn">
            {/* Modal Header */}
            <div className="px-6 sm:px-8 py-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-white dark:bg-slate-900 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#6D8196] to-slate-800 flex items-center justify-center text-white shadow-sm">
                  {editingUserId ? <Users className="w-5 h-5" /> : <UserPlus className="w-5 h-5" />}
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                    {editingUserId ? "Edit User Profile" : "Add New User"}
                  </h2>
                  <p className="text-[11px] text-slate-400 font-semibold">
                    {editingUserId
                      ? "Update user details, permissions, and site assignments"
                      : "Create a new corporate account with custom role and site access"}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowModal(false)}
                className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 sm:p-8 space-y-5 text-xs overflow-y-auto flex-1">
              {error && (
                <div className="p-3.5 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300 text-xs font-bold rounded-xl border border-rose-200 dark:border-rose-800 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* Name & Email in 2-column Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                    {editingUserId ? "Display Name" : "Full Name"} <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={form.name}
                      onKeyDown={handleNameKeyDown}
                      onChange={(e) => {
                        const filtered = filterNameInput(e.target.value);
                        setForm({ ...form, name: filtered });
                        if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: undefined }));
                        if (error) setError("");
                      }}
                      className={`w-full px-3.5 py-2.5 bg-[#FAF9F5] dark:bg-slate-850 border rounded-xl text-xs font-semibold text-slate-800 dark:text-white focus:outline-none transition placeholder:text-slate-400 ${Boolean(fieldErrors.name) || (formSubmitted && !form.name.trim())
                          ? "border-rose-400 dark:border-rose-600 focus:ring-2 focus:ring-rose-400/30"
                          : "border-slate-200 dark:border-slate-800 focus:ring-2 focus:ring-[#6D8196]/40"
                        }`}
                      placeholder="e.g. Sarah Mitchell"
                    />
                    {(Boolean(fieldErrors.name) || (formSubmitted && !form.name.trim())) && (
                      <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                        <AlertCircle className="w-4 h-4 text-rose-500" />
                      </div>
                    )}
                  </div>
                  {Boolean(fieldErrors.name) || (formSubmitted && !form.name.trim()) ? (
                    <p className="text-[11px] text-rose-500 font-semibold flex items-center gap-1 mt-1.5 animate-fadeIn">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{fieldErrors.name || "Please enter a valid user name"}</span>
                    </p>
                  ) : (
                    <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1">
                      Only letters, spaces, hyphens, and apostrophes are allowed (no numbers or symbols). {editingUserId ? "Updates will cascade to notifications and logs." : ""}
                    </p>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                      {editingUserId && <Lock className="w-3.5 h-3.5 text-slate-400" />}
                      <span>{editingUserId ? "Login Email (Read-Only)" : "Email Address"}</span>
                      <span className="text-rose-500">*</span>
                    </label>
                    {!editingUserId && form.email.trim() && !form.email.toLowerCase().endsWith("@fishtailinfosolutions.com") && (
                      <button
                        type="button"
                        onClick={() => {
                          const prefix = form.email.trim().split("@")[0];
                          if (prefix) {
                            setForm({ ...form, email: `${prefix}@fishtailinfosolutions.com` });
                            if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }));
                            if (error) setError("");
                          }
                        }}
                        className="text-[10px] font-bold text-[#6D8196] hover:text-[#5A6D81] bg-[#6D8196]/10 hover:bg-[#6D8196]/20 px-2 py-0.5 rounded-md transition cursor-pointer"
                        title="Auto-append corporate domain"
                      >
                        + @fishtailinfosolutions.com
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      type="email"
                      value={form.email}
                      disabled={!!editingUserId}
                      readOnly={!!editingUserId}
                      onChange={(e) => {
                        if (editingUserId) return;
                        setForm({ ...form, email: e.target.value });
                        if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }));
                        if (error) setError("");
                      }}
                      className={`w-full px-3.5 py-2.5 ${editingUserId ? "bg-[#F5F4EF] dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 cursor-not-allowed select-none" : "bg-[#FAF9F5] dark:bg-slate-850 text-slate-800 dark:text-white"} border rounded-xl text-xs font-semibold focus:outline-none transition pr-9 placeholder:text-slate-400 ${!editingUserId && (
                        ((formSubmitted || fieldErrors.email) && !form.email.trim()) ||
                        fieldErrors.email ||
                        (form.email.trim() && emailValidationError)
                      )
                        ? "border-rose-400 dark:border-rose-600 focus:ring-2 focus:ring-rose-400/30"
                        : !editingUserId && form.email.trim() && !emailValidationError
                          ? "border-emerald-400 dark:border-emerald-600 focus:ring-2 focus:ring-emerald-400/30"
                          : "border-slate-200 dark:border-slate-800 focus:ring-2 focus:ring-[#6D8196]/40"
                        }`}
                      placeholder="name@fishtailinfosolutions.com"
                    />
                    {editingUserId ? (
                      <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                        <Lock className="w-4 h-4 text-slate-400" />
                      </div>
                    ) : (
                      <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                        {((formSubmitted || fieldErrors.email) && !form.email.trim()) ||
                          fieldErrors.email ||
                          (form.email.trim() && emailValidationError) ? (
                          <AlertCircle className="w-4 h-4 text-rose-500" />
                        ) : form.email.trim() && !emailValidationError ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        ) : null}
                      </div>
                    )}
                  </div>
                  {!editingUserId && ((formSubmitted || fieldErrors.email) && !form.email.trim()) && (
                    <p className="text-[11px] text-rose-500 font-semibold flex items-center gap-1 mt-1.5 animate-fadeIn">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{fieldErrors.email || "Please enter an email address"}</span>
                    </p>
                  )}
                  {!editingUserId && form.email.trim() && fieldErrors.email && (
                    <p className="text-[11px] text-rose-500 font-semibold flex items-center gap-1 mt-1.5 animate-fadeIn">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{fieldErrors.email}</span>
                    </p>
                  )}
                  {!editingUserId && form.email.trim() && !fieldErrors.email && emailValidationError && (
                    <p className="text-[11px] text-rose-500 font-semibold flex items-center gap-1 mt-1.5 animate-fadeIn">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{emailValidationError}</span>
                    </p>
                  )}
                  {!editingUserId && form.email.trim() && !fieldErrors.email && !emailValidationError && (
                    <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1 mt-1.5 animate-fadeIn">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Valid corporate email address</span>
                    </p>
                  )}
                  {editingUserId && (
                    <p className="text-[10px] text-slate-400 font-medium mt-1">
                      Login email is managed via company Google OAuth and cannot be changed.
                    </p>
                  )}
                </div>
              </div>

              {/* Role & Assign Team Lead in 2-column Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                    Role <span className="text-rose-500">*</span>
                  </label>
                  <CustomSelect
                    value={form.role}
                    onChange={(val) => {
                      setForm((prev) => {
                        const prevRole = (prev.role || "").toUpperCase();
                        const nextRole = (val || "").toUpperCase();
                        if (nextRole === "ADMIN" || nextRole === "SUPER_ADMIN" || nextRole === "GUEST") {
                          return {
                            ...prev,
                            role: val,
                            teamLeadIds: [],
                            siteIds: [],
                            siteRolesMap: {},
                          };
                        }
                        const nextMap: Record<string, string[]> = {};
                        for (const sId of prev.siteIds) {
                          const existing = prev.siteRolesMap[sId] || [];
                          const updated = existing
                            .map((r) => (r.toUpperCase() === prevRole ? nextRole : r.toUpperCase()))
                            .filter(Boolean);
                          nextMap[sId] = Array.from(new Set(updated.length > 0 ? updated : [nextRole]));
                        }
                        return {
                          ...prev,
                          role: val,
                          teamLeadIds: nextRole === "WRITER" ? prev.teamLeadIds : [],
                          siteRolesMap: nextMap,
                        };
                      });
                    }}
                    placeholder="Select Role..."
                    options={[
                      { value: "WRITER", label: "Writer" },
                      { value: "LINKER", label: "Linker" },
                      { value: "PRODUCT_RESEARCHER", label: "Product Researcher" },
                      { value: "TEAM_LEAD", label: "Team Lead" },
                      { value: "GUEST", label: "Guest / Pending" },
                      ...(isSuperAdmin
                        ? [
                          { value: "ADMIN", label: "Admin" },
                          { value: "SUPER_ADMIN", label: "Super Admin" },
                        ]
                        : []),
                    ]}
                    className="w-full"
                    triggerClassName="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF9F5] dark:bg-slate-850 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-white font-semibold"
                  />
                </div>

                {form.role === "WRITER" ||
                  Object.values(form.siteRolesMap).some((roles) => roles.includes("WRITER")) ? (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                        Assign Team Leads ({form.teamLeadIds.length} Selected)
                      </label>
                      {form.teamLeadIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setForm({ ...form, teamLeadIds: [] })}
                          className="text-[10px] font-bold text-rose-500 hover:underline cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    <div className="max-h-36 overflow-y-auto p-2 rounded-xl bg-[#FAF9F5] dark:bg-slate-850 border border-slate-200 dark:border-slate-800 flex flex-wrap gap-1.5">
                      {teamLeads.filter((tl) => String(tl.id) !== String(editingUserId || "")).length === 0 ? (
                        <span className="text-[11px] text-slate-400 italic px-1.5 py-1">No Team Leads available</span>
                      ) : (
                        teamLeads
                          .filter((tl) => String(tl.id) !== String(editingUserId || ""))
                          .map((tl) => {
                            const tlIdStr = String(tl.id);
                            const isSelected = form.teamLeadIds.includes(tlIdStr);
                            const tlSites =
                              tl.role !== "TEAM_LEAD"
                                ? (tl.siteAccess || [])
                                  .filter((sa) => parseSiteRoles(sa.roles, sa.role).includes("TEAM_LEAD"))
                                  .map((sa) => sa.site?.name)
                                  .filter(Boolean)
                                : [];
                            return (
                              <button
                                key={tl.id}
                                type="button"
                                onClick={() =>
                                  setForm((prev) => ({
                                    ...prev,
                                    teamLeadIds: prev.teamLeadIds.includes(tlIdStr)
                                      ? prev.teamLeadIds.filter((id) => id !== tlIdStr)
                                      : [...prev.teamLeadIds, tlIdStr],
                                  }))
                                }
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${isSelected
                                    ? "bg-emerald-600 text-white border-emerald-600 shadow-2xs"
                                    : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-400"
                                  }`}
                              >
                                <span
                                  className={`w-3.5 h-3.5 rounded flex items-center justify-center border ${isSelected
                                      ? "bg-white/20 border-white/40 text-white"
                                      : "border-slate-300 dark:border-slate-600"
                                    }`}
                                >
                                  {isSelected && <Check className="w-2.5 h-2.5" />}
                                </span>
                                <span>
                                  {tl.name}
                                  {tlSites.length > 0 && (
                                    <span className="ml-1 opacity-75 font-semibold text-[10px]">
                                      (Site TL)
                                    </span>
                                  )}
                                </span>
                              </button>
                            );
                          })
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="hidden sm:block" />
                )}
              </div>

              {/* Assign Websites & Partial Site Roles */}
              {form.role !== "SUPER_ADMIN" && form.role !== "ADMIN" && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                        Assigned Websites & Site-Specific Roles ({form.siteIds.length} Selected)
                      </label>
                      <p className="text-[10px] text-slate-400">
                        Assign specific permissions per site (e.g. Linker to add links/products, Writer to write, Team Lead to approve)
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const nextRolesMap: Record<string, string[]> = {};
                          sites.forEach((s) => {
                            nextRolesMap[s.id] = form.siteRolesMap[s.id] || [form.role || "WRITER"];
                          });
                          setForm({ ...form, siteIds: sites.map((s) => s.id), siteRolesMap: nextRolesMap });
                        }}
                        className="text-[10px] font-bold text-[#6D8196] hover:underline cursor-pointer"
                      >
                        Select All
                      </button>
                      <span className="text-slate-300 dark:text-slate-700">•</span>
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, siteIds: [], siteRolesMap: {} })}
                        className="text-[10px] font-bold text-slate-400 hover:underline cursor-pointer"
                      >
                        Clear All
                      </button>
                    </div>
                  </div>

                  {/* Quick Presets Toolbar */}
                  {form.siteIds.length > 0 && (
                    <div className="mb-2 p-2 bg-slate-100/80 dark:bg-slate-800/60 rounded-xl flex items-center justify-between gap-2 text-[10px]">
                      <span className="font-bold text-slate-500 uppercase tracking-wider">Set All Selected:</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const nextMap: Record<string, string[]> = {};
                            form.siteIds.forEach((id) => (nextMap[id] = ["LINKER"]));
                            setForm({ ...form, siteRolesMap: nextMap });
                            toast.success("Set all selected sites to Linker");
                          }}
                          className="px-2 py-0.5 bg-rose-50 hover:bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 rounded font-bold border border-rose-200 dark:border-rose-800 cursor-pointer"
                        >
                          All Linker
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const nextMap: Record<string, string[]> = {};
                            form.siteIds.forEach((id) => (nextMap[id] = ["WRITER"]));
                            setForm({ ...form, siteRolesMap: nextMap });
                            toast.success("Set all selected sites to Writer");
                          }}
                          className="px-2 py-0.5 bg-amber-50 hover:bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 rounded font-bold border border-amber-200 dark:border-amber-800 cursor-pointer"
                        >
                          All Writer
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const nextMap: Record<string, string[]> = {};
                            form.siteIds.forEach((id) => (nextMap[id] = ["TEAM_LEAD"]));
                            setForm({ ...form, siteRolesMap: nextMap });
                            toast.success("Set all selected sites to Team Lead");
                          }}
                          className="px-2 py-0.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 rounded font-bold border border-emerald-200 dark:border-emerald-800 cursor-pointer"
                        >
                          All Team Lead
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-56 overflow-y-auto p-3 bg-[#FAF9F5] dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-800">
                    {sites.map((site) => {
                      const isSelected = form.siteIds.includes(site.id);
                      const activeRoles = form.siteRolesMap[site.id] || [form.role || "WRITER"];
                      return (
                        <div
                          key={site.id}
                          className={`p-2.5 rounded-xl border transition ${isSelected
                              ? "bg-white dark:bg-slate-900 border-blue-400 dark:border-blue-600 shadow-2xs"
                              : "bg-white/60 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 opacity-80"
                            }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <Toggle
                              checked={isSelected}
                              onChange={(checked) => {
                                if (checked) {
                                  const nextRolesMap = { ...form.siteRolesMap };
                                  if (!nextRolesMap[site.id] || nextRolesMap[site.id].length === 0) {
                                    nextRolesMap[site.id] = [form.role || "WRITER"];
                                  }
                                  setForm({
                                    ...form,
                                    siteIds: [...form.siteIds, site.id],
                                    siteRolesMap: nextRolesMap,
                                  });
                                } else {
                                  const nextRolesMap = { ...form.siteRolesMap };
                                  delete nextRolesMap[site.id];
                                  setForm({
                                    ...form,
                                    siteIds: form.siteIds.filter((id) => id !== site.id),
                                    siteRolesMap: nextRolesMap,
                                  });
                                }
                              }}
                              label={site.name}
                            />
                          </div>

                          {isSelected && (
                            <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center gap-1.5 flex-wrap">
                              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider mr-0.5">
                                Roles:
                              </span>
                              {(["LINKER", "WRITER", "TEAM_LEAD", "PRODUCT_RESEARCHER"] as const).map((r) => {
                                const hasRole = activeRoles.includes(r);
                                return (
                                  <button
                                    key={r}
                                    type="button"
                                    onClick={() => {
                                      let updated: string[];
                                      if (hasRole) {
                                        if (activeRoles.length === 1) {
                                          toast.error("Site must have at least one role assigned");
                                          return;
                                        }
                                        updated = activeRoles.filter((item) => item !== r);
                                      } else {
                                        updated = [...activeRoles, r];
                                      }
                                      setForm({
                                        ...form,
                                        siteRolesMap: { ...form.siteRolesMap, [site.id]: updated },
                                      });
                                    }}
                                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition cursor-pointer ${hasRole
                                        ? r === "LINKER"
                                          ? "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800"
                                          : r === "WRITER"
                                            ? "bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800"
                                            : r === "PRODUCT_RESEARCHER"
                                              ? "bg-yellow-50 text-yellow-700 border-yellow-300 dark:bg-yellow-950/60 dark:text-yellow-300 dark:border-yellow-800"
                                              : "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800"
                                        : "bg-slate-50 dark:bg-slate-800/50 text-slate-400 border-slate-200 dark:border-slate-700 hover:text-slate-600"
                                      }`}
                                  >
                                    {hasRole && <Check className="w-2.5 h-2.5 inline mr-1" />}
                                    {r === "LINKER" ? "Linker" : r === "WRITER" ? "Writer" : r === "PRODUCT_RESEARCHER" ? "Researcher" : "Team Lead"}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Toggles */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div
                  className={`p-4 rounded-2xl border transition ${form.hasLeftCompany
                    ? "bg-slate-100/70 dark:bg-slate-900/60 border-slate-200/50 dark:border-slate-800/50 opacity-60 cursor-not-allowed"
                    : "bg-[#FAF9F5] dark:bg-slate-850 border-slate-200 dark:border-slate-800"
                    }`}
                >
                  <Toggle
                    checked={form.hasLeftCompany ? false : form.approved}
                    disabled={form.hasLeftCompany}
                    onChange={(checked) =>
                      setForm((prev) => ({
                        ...prev,
                        approved: checked,
                        ...(checked ? { hasLeftCompany: false } : {}),
                      }))
                    }
                    label="Approve User Access"
                    subLabel={
                      form.hasLeftCompany
                        ? "Disabled: Former employees cannot log in or have active access."
                        : "Unapproved users cannot log in to the application."
                    }
                  />
                </div>

                <div className="bg-[#FAF9F5] dark:bg-slate-850 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
                  <Toggle
                    checked={form.hasLeftCompany}
                    onChange={(checked) =>
                      setForm((prev) => ({
                        ...prev,
                        hasLeftCompany: checked,
                        ...(checked ? { approved: false, commissionToPartyFund: false } : {}),
                      }))
                    }
                    label="Has Left Company (Former Employee)"
                    subLabel="Employee departed. Historical records are preserved, but login is restricted."
                  />
                </div>

                <div
                  className={`p-4 rounded-2xl border transition ${form.hasLeftCompany
                    ? "bg-slate-100/70 dark:bg-slate-900/60 border-slate-200/50 dark:border-slate-800/50 opacity-60 cursor-not-allowed"
                    : "bg-[#FAF9F5] dark:bg-slate-850 border-slate-200 dark:border-slate-800"
                    }`}
                >
                  <Toggle
                    checked={form.hasLeftCompany ? false : form.commissionToPartyFund}
                    disabled={form.hasLeftCompany}
                    onChange={(checked) =>
                      setForm((prev) => ({
                        ...prev,
                        commissionToPartyFund: checked,
                        ...(checked ? { hasLeftCompany: false } : {}),
                      }))
                    }
                    label="Commission in Party Fund"
                    subLabel={
                      form.hasLeftCompany
                        ? "Disabled: Commissions automatically route to Party Fund for former employees."
                        : "Directly diverts all earned commissions to Office Party Fund while user remains active."
                    }
                  />
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 sm:px-8 py-4 bg-[#FAF9F5] dark:bg-slate-850 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="text-[11px] font-semibold text-slate-400">
                {!editingUserId && !isEmailValid && form.email.trim() ? (
                  <span className="text-rose-500 font-bold flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" />
                    Fix email error to proceed
                  </span>
                ) : (
                  <span>
                    Fields marked with <span className="text-rose-500 font-bold">*</span> are required
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveUser}
                  disabled={saving}
                  className="px-6 py-2.5 bg-[#6D8196] hover:bg-[#5A6D81] disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-xs transition flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                >
                  {saving ? "Saving..." : editingUserId ? "Save Profile" : "Add User"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}


    </div>
  );
}
