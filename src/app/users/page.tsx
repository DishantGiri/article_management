"use client";

import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { parseSiteRoles } from "@/lib/permissions-utils";
import { validateUserName, filterNameInput, handleNameKeyDown } from "@/lib/user-validation";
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

export default function UsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // View Mode: Cards (default requested by user) vs Table
  const [viewMode, setViewMode] = useState<"CARD" | "TABLE">("CARD");

  // Filter States
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [siteFilter, setSiteFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [tlFilter, setTlFilter] = useState("ALL");

  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = viewMode === "CARD" ? 12 : 10;

  // Session & Access info
  const { data: session, status, update: updateSession } = useSession();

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
  const [currentUserRole, setCurrentUserRole] = useState("");
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  const isSuperAdmin = currentUserRole === "SUPER_ADMIN";
  const isAdminOrSuperAdmin = currentUserRole === "ADMIN" || currentUserRole === "SUPER_ADMIN";

  // Quick Action Modal States
  // 1. Migrate Team Lead Modal
  const [migrateTlUser, setMigrateTlUser] = useState<User | null>(null);
  const [selectedNewTlIds, setSelectedNewTlIds] = useState<string[]>([]);
  const [migratingTl, setMigratingTl] = useState(false);

  // 2. Migrate / Manage Sites Modal
  const [migrateSitesUser, setMigrateSitesUser] = useState<User | null>(null);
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
      const [usersRes, sitesRes] = await Promise.all([
        fetch("/api/users", { cache: "no-store" }),
        fetch("/api/sites", { cache: "no-store" }),
      ]);
      const usersData = usersRes.ok ? await usersRes.json() : [];
      const sitesData = sitesRes.ok ? await sitesRes.json() : [];

      setUsers(Array.isArray(usersData) ? usersData : []);
      setSites(Array.isArray(sitesData) ? sitesData : []);
    } catch (e) {
      console.error(e);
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
  const handleOpenMigrateSites = (u: User) => {
    setMigrateSitesUser(u);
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
  const filtered = useMemo(() => {
    return users.filter((u) => {
      const userTls = getUserTeamLeads(u);

      // Permission filter
      if (currentUserRole === "ADMIN" && u.role === "SUPER_ADMIN") return false;
      if (currentUserRole === "TEAM_LEAD" && !userTls.some((tl) => tl.id === currentUserId)) return false;

      // Role filter
      if (roleFilter !== "ALL" && u.role !== roleFilter) return false;

      // Site filter
      if (siteFilter !== "ALL") {
        const hasSite = u.siteAccess?.some((sa) => String(sa.site.id) === siteFilter);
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

      // Fuzzy Search
      if (search.trim()) {
        const siteNames = u.siteAccess?.map((sa) => sa.site.name) || [];
        const roleName = u.role ? ROLE_LABELS[u.role] || u.role : "";
        const tlNames = userTls.map((tl) => tl.name);
        const isMatch = fuzzyMatchAny([u.name, u.email, roleName, ...tlNames, ...siteNames], search);
        if (!isMatch) return false;
      }

      return true;
    });
  }, [users, currentUserRole, currentUserId, roleFilter, siteFilter, tlFilter, statusFilter, search]);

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
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto min-h-screen bg-[#FAF9F5] dark:bg-slate-950 text-[#4A4A4A] dark:text-slate-200 transition-colors">
      {/* ───────────────────────────────────────────────────────────────── */}
      {/* HEADER ROW */}
      {/* ───────────────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#15191F] border border-slate-200/80 dark:border-[#2A313B] flex items-center justify-center text-[#6D8196] dark:text-[#8EAAC4] shadow-2xs shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-bold text-[#4A4A4A] dark:text-[#F3F5F7] tracking-tight">
                {currentUserRole === "TEAM_LEAD" ? "Your Team Members" : "User Management"}
              </h1>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-[#1C222B] text-slate-600 dark:text-[#A3ACB8] border border-slate-200/80 dark:border-[#2A313B]">
                {filtered.length} active
              </span>
            </div>
            <p className="text-[#737373] dark:text-[#77818E] text-xs font-medium mt-0.5">
              Manage roles, site access, approvals, and Team Lead assignments
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* View Mode Toggle: Cards vs Table */}
          <div className="inline-flex items-center bg-white dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] p-1 rounded-xl shadow-2xs">
            <button
              onClick={() => setViewMode("CARD")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B7CFF]/60 ${viewMode === "CARD"
                  ? "bg-[#6D8196] dark:bg-[#1C222B] text-white dark:text-[#F3F5F7] shadow-2xs"
                  : "text-slate-500 dark:text-[#A3ACB8] hover:text-slate-800 dark:hover:text-[#F3F5F7]"
                }`}
              title="Card View (Default)"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Cards</span>
            </button>
            <button
              onClick={() => setViewMode("TABLE")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B7CFF]/60 ${viewMode === "TABLE"
                  ? "bg-[#6D8196] dark:bg-[#1C222B] text-white dark:text-[#F3F5F7] shadow-2xs"
                  : "text-slate-500 dark:text-[#A3ACB8] hover:text-slate-800 dark:hover:text-[#F3F5F7]"
                }`}
              title="Table View"
            >
              <TableIcon className="w-3.5 h-3.5" />
              <span>Table</span>
            </button>
          </div>

          <Link
            href="/calendar"
            className="px-3.5 py-2 bg-white dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] text-slate-700 dark:text-[#F3F5F7] rounded-xl text-xs font-semibold hover:bg-slate-50 dark:hover:bg-[#1C222B] shadow-2xs transition flex items-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B7CFF]/60"
          >
            <CalendarIcon className="w-3.5 h-3.5 text-[#6D8196] dark:text-[#8EAAC4]" />
            <span>Work Calendar</span>
          </Link>

          {isAdminOrSuperAdmin && (
            <button
              onClick={openAddModal}
              className="px-4 py-2 bg-[#6D8196] hover:bg-[#5A6D81] dark:bg-[#8EAAC4] dark:hover:bg-[#A7BED3] text-white dark:text-[#0B0D10] rounded-xl text-xs font-semibold shadow-2xs transition flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B7CFF]/60"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add User</span>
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
        {/* Fuzzy Search Input */}
        <SearchInput
          value={search}
          onChange={(val) => {
            setSearch(val);
            setCurrentPage(1);
          }}
          placeholder="Search name, email, role, site, TL..."
          className="w-full lg:flex-1 lg:max-w-md"
        />

        {/* Quick Filters */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Role Filter */}
          <CustomSelect
            value={roleFilter}
            onChange={(val) => {
              setRoleFilter(val);
              setCurrentPage(1);
            }}
            options={[
              { value: "ALL", label: "All Roles" },
              ...(isSuperAdmin ? [{ value: "SUPER_ADMIN", label: "Super Admin" }] : []),
              { value: "ADMIN", label: "Admin" },
              { value: "TEAM_LEAD", label: "Team Lead" },
              { value: "WRITER", label: "Writer" },
              { value: "LINKER", label: "Linker" },
              { value: "PRODUCT_RESEARCHER", label: "Product Researcher" },
              { value: "GUEST", label: "Guest / Pending" },
            ]}
            className="w-full min-[420px]:w-40 shrink-0"
          />

          {/* Site Filter */}
          <CustomSelect
            value={siteFilter}
            onChange={(val) => {
              setSiteFilter(val);
              setCurrentPage(1);
            }}
            options={[
              { value: "ALL", label: "All Sites" },
              ...sites.map((s) => ({ value: String(s.id), label: s.name })),
            ]}
            searchable={sites.length > 5}
            searchPlaceholder="Search site..."
            className="w-full min-[420px]:w-38 shrink-0"
          />

          {/* Team Lead Filter */}
          <CustomSelect
            value={tlFilter}
            onChange={(val) => {
              setTlFilter(val);
              setCurrentPage(1);
            }}
            options={[
              { value: "ALL", label: "All Team Leads" },
              { value: "NONE", label: "No TL Assigned" },
              ...teamLeads.map((tl) => ({ value: String(tl.id), label: tl.name })),
            ]}
            className="w-full min-[420px]:w-40 shrink-0"
          />

          {/* Status Filter */}
          <CustomSelect
            value={statusFilter}
            onChange={(val) => {
              setStatusFilter(val);
              setCurrentPage(1);
            }}
            options={[
              { value: "ALL", label: "All Status" },
              { value: "ACTIVE", label: "Active Employees" },
              { value: "LEFT", label: "Left Company" },
              { value: "APPROVED", label: "Approved Only" },
              { value: "PENDING", label: "Pending Only" },
            ]}
            className="w-full min-[420px]:w-38 shrink-0"
          />

          {(search ||
            roleFilter !== "ALL" ||
            siteFilter !== "ALL" ||
            tlFilter !== "ALL" ||
            statusFilter !== "ALL") && (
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

      {/* ───────────────────────────────────────────────────────────────── */}
      {/* MAIN CONTENT AREA */}
      {/* ───────────────────────────────────────────────────────────────── */}
      {loading && users.length === 0 ? (
        <div className="py-16 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800">
          <LoadingScreen
            message="Loading team members..."
            subtext="Fetching user profiles, permissions, sites, and Team Lead linkages"
            size="md"
          />
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-16 text-center bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-2xs">
          <Users className="w-12 h-12 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-700 dark:text-slate-300">No users found</h3>
          <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
            Try adjusting your search query, role filter, site filter, or Team Lead selection.
          </p>
        </div>
      ) : viewMode === "CARD" ? (
        /* ───────────────────────────────────────────────────────────── */
        /* CARD VIEW (DEFAULT AS REQUESTED)                              */
        /* ───────────────────────────────────────────────────────────── */
        <div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {paginated.map((u) => {
              const roleKey = u.role || "WRITER";
              const roleMeta = ROLE_STYLES[roleKey] || ROLE_STYLES.WRITER;
              const isWriter = u.role === "WRITER";
              const isLead = u.role === "TEAM_LEAD";
              const isUserSuperAdmin = u.role === "SUPER_ADMIN";
              const isUserAdmin = u.role === "ADMIN";
              const canManageUser = isSuperAdmin || (!isUserSuperAdmin && !isUserAdmin);

              return (
                <div
                  key={u.id}
                  className="bg-white dark:bg-[#15191F] rounded-2xl border border-slate-200/80 dark:border-[#2A313B] hover:border-slate-300 dark:hover:border-[#3B4452] hover:shadow-md transition-all duration-150 flex flex-col overflow-hidden group shadow-2xs"
                >
                  {/* ── Card Header ── */}
                  <div className="px-5 pt-5 pb-4">
                    <div className="flex items-start gap-3.5">
                      {/* Avatar – crisp surface with status dot */}
                      <div className="relative shrink-0">
                        <div
                          className={`w-12 h-12 rounded-xl bg-gradient-to-br ${roleMeta.avatar} flex items-center justify-center text-sm font-bold shadow-2xs`}
                        >
                          {getInitials(u.name)}
                        </div>
                        {/* Online dot style indicator for approval */}
                        <span
                          className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full border-2 border-white dark:border-slate-900 flex items-center justify-center ${
                            u.hasLeftCompany
                              ? "bg-slate-300 dark:bg-slate-600"
                              : u.approved
                              ? "bg-emerald-400"
                              : "bg-amber-400"
                          }`}
                          title={u.hasLeftCompany ? "Left company" : u.approved ? "Approved" : "Pending"}
                        />
                      </div>

                      {/* Name / Email / badges */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white truncate leading-tight">
                              {u.name}
                            </h3>
                            <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate flex items-center gap-1 mt-0.5">
                              <Mail className="w-3 h-3 shrink-0" />
                              <span className="truncate">{u.email}</span>
                            </p>
                          </div>
                          {/* Top-right badges stacked */}
                          <div className="flex flex-col items-end gap-1 shrink-0">
                            {u.hasLeftCompany && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300 border border-rose-200 dark:border-rose-800 flex items-center gap-1 whitespace-nowrap">
                                <UserX className="w-2.5 h-2.5" /> Left Co.
                              </span>
                            )}
                            {u.commissionToPartyFund && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-50 dark:bg-violet-950/60 text-violet-600 dark:text-violet-300 border border-violet-200 dark:border-violet-800 flex items-center gap-1 whitespace-nowrap">
                                <Coins className="w-2.5 h-2.5" /> Party Fund
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Role pill + approval toggle on same row */}
                        <div className="flex items-center gap-2 mt-2.5">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black border ${roleMeta.badge}`}>
                            {ROLE_LABELS[roleKey] || roleKey}
                          </span>
                          {u.hasLeftCompany ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-400 border border-slate-200 dark:border-slate-700 cursor-not-allowed whitespace-nowrap">
                              No Access
                            </span>
                          ) : isAdminOrSuperAdmin && canManageUser ? (
                            <button
                              onClick={() => handleQuickToggleApproval(u)}
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border transition cursor-pointer whitespace-nowrap ${
                                u.approved
                                  ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60 hover:bg-emerald-100"
                                  : "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60 hover:bg-amber-100"
                              }`}
                              title="Click to toggle approval"
                            >
                              {u.approved
                                ? <span className="inline-flex items-center gap-1"><Check className="w-2.5 h-2.5" /> Approved</span>
                                : <span className="inline-flex items-center gap-1"><Clock className="w-2.5 h-2.5" /> Pending</span>}
                            </button>
                          ) : (
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${u.approved ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-amber-50 text-amber-700 border-amber-200"}`}>
                              {u.approved ? "Approved" : "Pending"}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* ── Divider ── */}
                  <div className="mx-5 border-t border-slate-100 dark:border-slate-800" />

                  {/* ── Body: Sites + TL ── */}
                  <div className="px-5 py-4 space-y-4 flex-1">
                    {/* Working Sites */}
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                          <Globe className="w-3 h-3 text-slate-400" />
                          Sites
                          <span className="px-1.5 py-0 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-extrabold text-[9px]">
                            {u.siteAccess?.length || 0}
                          </span>
                        </span>
                        {isAdminOrSuperAdmin && canManageUser && (
                          <button
                            onClick={() => handleOpenMigrateSites(u)}
                            className="text-[10px] font-bold text-indigo-500 hover:text-indigo-700 transition cursor-pointer"
                          >
                            Manage
                          </button>
                        )}
                      </div>
                      {u.siteAccess && u.siteAccess.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5 max-h-[88px] overflow-y-auto pr-0.5">
                          {u.siteAccess.map((sa) => {
                            const roles = parseSiteRoles(sa.roles, sa.role);
                            return (
                              <span
                                key={sa.site.id}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-[10px] font-semibold whitespace-nowrap"
                              >
                                {sa.site.name}
                                {roles.map((r) => {
                                  const badge = getSiteRoleBadgeMeta(r);
                                  return (
                                    <span
                                      key={r}
                                      title={badge.title}
                                      className={`px-1 rounded text-[8px] font-extrabold ${badge.className}`}
                                    >
                                      {badge.shortLabel}
                                    </span>
                                  );
                                })}
                              </span>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-400 italic">No sites assigned</p>
                      )}
                    </div>

                    {/* Team Lead */}
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                          <Award className="w-3 h-3 text-slate-400" />
                          Team Lead
                        </span>
                        {isAdminOrSuperAdmin && isWriter && (
                          <button
                            onClick={() => handleOpenMigrateTl(u)}
                            className="text-[10px] font-bold text-indigo-500 hover:text-indigo-700 transition cursor-pointer"
                          >
                            Change
                          </button>
                        )}
                      </div>
                      {isWriter ? (
                        (() => {
                          const writerTls = getUserTeamLeads(u);
                          return writerTls.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5">
                              {writerTls.map((tl) => (
                                <div
                                  key={tl.id}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/40 max-w-full"
                                >
                                  <div className="w-5 h-5 rounded-md bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center font-bold text-[8px] shrink-0">
                                    {getInitials(tl.name)}
                                  </div>
                                  <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200 truncate">
                                    {tl.name}
                                  </span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="px-3 py-2 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-800/40 text-[11px] text-amber-700 dark:text-amber-300 font-semibold flex items-center justify-between">
                              <span>No TL Assigned</span>
                              {isAdminOrSuperAdmin && (
                                <button onClick={() => handleOpenMigrateTl(u)} className="underline text-[10px] font-bold cursor-pointer">
                                  Assign
                                </button>
                              )}
                            </div>
                          );
                        })()
                      ) : isLead ? (
                        <div className="px-3 py-2 rounded-xl bg-teal-50/60 dark:bg-teal-950/20 border border-teal-100 dark:border-teal-900/40 text-[11px] text-teal-700 dark:text-teal-300 font-semibold flex items-center justify-between">
                          <span>Team Leader</span>
                          <span className="px-2 py-0.5 rounded-full bg-teal-100 dark:bg-teal-800/50 text-[10px] font-extrabold">
                            {u.teamMembers?.length || 0} writers
                          </span>
                        </div>
                      ) : (
                        <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 text-[11px] text-slate-400 font-medium">
                          {isUserSuperAdmin || isUserAdmin ? "Direct Organization Oversight" : "Independent Role"}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* ── Footer Actions ── */}
                  <div className="px-5 py-3 bg-slate-50/80 dark:bg-slate-800/40 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {isAdminOrSuperAdmin && canManageUser && (
                        <button
                          onClick={() => handleOpenPromoteRole(u)}
                          className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-purple-300 hover:text-purple-600 text-[11px] font-semibold transition flex items-center gap-1.5 cursor-pointer shadow-sm"
                          title="Change role"
                        >
                          <Award className="w-3 h-3 text-purple-500" />
                          Role
                        </button>
                      )}
                      {isAdminOrSuperAdmin && isWriter && (
                        <button
                          onClick={() => handleOpenMigrateTl(u)}
                          className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-300 hover:text-emerald-600 text-[11px] font-semibold transition flex items-center gap-1.5 cursor-pointer shadow-sm"
                          title="Change team lead"
                        >
                          <ArrowRightLeft className="w-3 h-3 text-emerald-500" />
                          TL
                        </button>
                      )}
                      {isAdminOrSuperAdmin && canManageUser && (
                        <button
                          onClick={() => handleOpenMigrateSites(u)}
                          className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-blue-300 hover:text-blue-600 text-[11px] font-semibold transition flex items-center gap-1.5 cursor-pointer shadow-sm"
                          title="Manage sites"
                        >
                          <Globe className="w-3 h-3 text-blue-500" />
                          Sites
                        </button>
                      )}
                      {isAdminOrSuperAdmin && canManageUser && (
                        <button
                          onClick={() => handleQuickToggleLeftCompany(u)}
                          className={`px-3 py-1.5 rounded-xl border text-[11px] font-semibold transition flex items-center gap-1.5 cursor-pointer shadow-sm ${
                            u.hasLeftCompany
                              ? "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-100"
                              : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-rose-300 hover:text-rose-600"
                          }`}
                          title={u.hasLeftCompany ? "Reactivate user" : "Mark as departed"}
                        >
                          <UserX className={`w-3 h-3 ${u.hasLeftCompany ? "text-rose-500" : "text-slate-400"}`} />
                          {u.hasLeftCompany ? "Left Co." : "Depart"}
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <Link
                        href={`/calendar?userId=${u.id}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-500 hover:bg-white dark:hover:bg-slate-800 transition"
                        title={`View ${u.name}'s calendar`}
                      >
                        <CalendarIcon className="w-3.5 h-3.5" />
                      </Link>
                      {isAdminOrSuperAdmin && canManageUser && (
                        <button
                          onClick={() => openEditModal(u)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-white dark:hover:bg-slate-800 transition cursor-pointer"
                          title="Edit user"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {renderPagination()}
        </div>
      ) : (
        /* ───────────────────────────────────────────────────────────── */
        /* TABLE VIEW                                                    */
        /* ───────────────────────────────────────────────────────────── */
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto scroll-smooth p-4">
            <table className="w-full text-left text-xs min-w-[850px]">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  <th className="px-4 py-3.5">User</th>
                  <th className="px-4 py-3.5">Role</th>
                  <th className="px-4 py-3.5">Assigned Sites</th>
                  <th className="px-4 py-3.5">Team Lead</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {paginated.map((u) => {
                  const roleKey = u.role || "WRITER";
                  const roleMeta = ROLE_STYLES[roleKey] || ROLE_STYLES.WRITER;
                  const isWriter = u.role === "WRITER";
                  const isUserSuperAdmin = u.role === "SUPER_ADMIN";
                  const isUserAdmin = u.role === "ADMIN";
                  const canManageUser = isSuperAdmin || (!isUserSuperAdmin && !isUserAdmin);

                  const SITES_PREVIEW = 3;
                  const sitesSlice = u.siteAccess?.slice(0, SITES_PREVIEW) ?? [];
                  const extraSites = (u.siteAccess?.length ?? 0) - SITES_PREVIEW;

                  return (
                    <tr
                      key={u.id}
                      className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition group align-middle"
                    >
                      {/* User Info */}
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-8 h-8 rounded-xl bg-gradient-to-br ${roleMeta.avatar} flex items-center justify-center text-xs font-black shrink-0`}
                          >
                            {getInitials(u.name)}
                          </div>
                          <div className="min-w-0">
                            <span className="font-bold text-slate-800 dark:text-white block truncate max-w-[160px]">
                              {u.name}
                            </span>
                            <span className="text-[11px] text-slate-400 block truncate max-w-[160px]">{u.email}</span>
                          </div>
                        </div>
                      </td>

                      {/* Role */}
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-black border ${roleMeta.badge}`}
                        >
                          {ROLE_LABELS[roleKey] || roleKey}
                        </span>
                      </td>

                      {/* Working Sites — capped at 3 + overflow badge */}
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {u.siteAccess && u.siteAccess.length > 0 ? (
                            <>
                              {sitesSlice.map((sa) => {
                                const roles = parseSiteRoles(sa.roles, sa.role);
                                return (
                                  <span
                                    key={sa.site.id}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-[10px] font-semibold whitespace-nowrap"
                                  >
                                    <span>{sa.site.name}</span>
                                    <span className="flex items-center gap-0.5 ml-0.5">
                                      {roles.map((r) => {
                                        const badge = getSiteRoleBadgeMeta(r);
                                        return (
                                          <span
                                            key={r}
                                            title={badge.title}
                                            className={`px-1 rounded text-[8px] font-extrabold ${badge.className}`}
                                          >
                                            {badge.shortLabel}
                                          </span>
                                        );
                                      })}
                                    </span>
                                  </span>
                                );
                              })}
                              {extraSites > 0 && (
                                <button
                                  onClick={() => handleOpenMigrateSites(u)}
                                  className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[10px] font-bold border border-slate-200 dark:border-slate-700 hover:bg-indigo-50 hover:text-indigo-600 hover:border-indigo-200 transition cursor-pointer whitespace-nowrap"
                                  title={`View all ${u.siteAccess?.length} sites`}
                                >
                                  +{extraSites} more
                                </button>
                              )}
                            </>
                          ) : (
                            <span className="text-[11px] text-slate-400 italic">None</span>
                          )}
                          {isAdminOrSuperAdmin && canManageUser && (
                            <button
                              onClick={() => handleOpenMigrateSites(u)}
                              className="text-[10px] font-bold text-indigo-400 hover:text-indigo-600 hover:underline cursor-pointer whitespace-nowrap"
                            >
                              Edit
                            </button>
                          )}
                        </div>
                      </td>

                      {/* Team Lead */}
                      <td className="px-4 py-3.5">
                        {isWriter ? (
                          (() => {
                            const writerTls = getUserTeamLeads(u);
                            return writerTls.length > 0 ? (
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {writerTls.map((tl) => (
                                  <span
                                    key={tl.id}
                                    className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/50 font-bold text-[11px] text-emerald-700 dark:text-emerald-300 whitespace-nowrap"
                                  >
                                    {tl.name}
                                  </span>
                                ))}
                                {isAdminOrSuperAdmin && (
                                  <button
                                    onClick={() => handleOpenMigrateTl(u)}
                                    className="text-[10px] font-bold text-[#6D8196] hover:underline cursor-pointer whitespace-nowrap"
                                  >
                                    (Edit)
                                  </button>
                                )}
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5 whitespace-nowrap">
                                <span className="text-amber-600 dark:text-amber-400 font-semibold">
                                  No TL
                                </span>
                                {isAdminOrSuperAdmin && (
                                  <button
                                    onClick={() => handleOpenMigrateTl(u)}
                                    className="text-[10px] font-bold text-[#6D8196] hover:underline cursor-pointer"
                                  >
                                    (Assign)
                                  </button>
                                )}
                              </div>
                            );
                          })()
                        ) : u.role === "TEAM_LEAD" ? (
                          <span className="text-teal-600 dark:text-teal-400 font-bold">
                            Lead ({u.teamMembers?.length || 0} writers)
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>

                      {/* Approval Status */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          {isAdminOrSuperAdmin && canManageUser ? (
                            <button
                              onClick={() => handleQuickToggleLeftCompany(u)}
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border transition cursor-pointer flex items-center gap-1 ${u.hasLeftCompany
                                  ? "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800 hover:bg-rose-100"
                                  : "bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:border-rose-300 hover:text-rose-600"
                                }`}
                              title={
                                u.hasLeftCompany
                                  ? "Marked as Left Company (Commissions divert to Party Fund). Click to reactivate."
                                  : "Click to mark as Left Company (commissions route to Party Fund)"
                              }
                            >
                              <UserX className="w-2.5 h-2.5" />
                              {u.hasLeftCompany ? "Left Co." : "Active"}
                            </button>
                          ) : u.hasLeftCompany ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold border bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800 flex items-center gap-1">
                              <UserX className="w-2.5 h-2.5" />
                              Left Co.
                            </span>
                          ) : null}

                          {isAdminOrSuperAdmin && canManageUser ? (
                            <button
                              onClick={() => handleQuickTogglePartyFund(u)}
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border transition cursor-pointer flex items-center gap-1 ${u.commissionToPartyFund
                                  ? "bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800 hover:bg-purple-100"
                                  : "bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:border-purple-300 hover:text-purple-600"
                                }`}
                              title={
                                u.commissionToPartyFund
                                  ? "Commissions route directly to Party Fund. Click to restore personal payout."
                                  : "Click to route this user's commissions directly to Party Fund"
                              }
                            >
                              <Coins className="w-2.5 h-2.5 text-purple-600 dark:text-purple-400" />
                              {u.commissionToPartyFund ? "Party Fund" : "Personal"}
                            </button>
                          ) : u.commissionToPartyFund ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold border bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800 flex items-center gap-1">
                              <Coins className="w-2.5 h-2.5 text-purple-600 dark:text-purple-400" />
                              Party Fund
                            </span>
                          ) : null}

                          {u.hasLeftCompany ? (
                            <span
                              className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border bg-slate-100 dark:bg-slate-850 text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-800 cursor-not-allowed"
                              title="Former employee: Login access revoked"
                            >
                              No Access
                            </span>
                          ) : isAdminOrSuperAdmin && canManageUser ? (
                            <button
                              onClick={() => handleQuickToggleApproval(u)}
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border transition cursor-pointer ${u.approved
                                  ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                                  : "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                                }`}
                              title="Click to toggle approval status"
                            >
                              {u.approved ? (
                                <span className="inline-flex items-center gap-1"><Check className="w-2.5 h-2.5" /> Approved</span>
                              ) : (
                                <span className="inline-flex items-center gap-1"><Clock className="w-2.5 h-2.5" /> Pending</span>
                              )}
                            </button>
                          ) : (
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${u.approved
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : "bg-amber-50 text-amber-700 border-amber-200"
                                }`}
                            >
                              {u.approved ? "Approved" : "Pending"}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          {isAdminOrSuperAdmin && canManageUser && (
                            <button
                              onClick={() => handleOpenPromoteRole(u)}
                              className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-purple-600 text-[11px] font-bold transition cursor-pointer"
                              title="Promote / Change Role"
                            >
                              Role
                            </button>
                          )}
                          <Link
                            href={`/calendar?userId=${u.id}`}
                            className="p-1 text-slate-400 hover:text-[#6D8196] hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition"
                            title={`View ${u.name}'s calendar`}
                          >
                            <CalendarIcon className="w-4 h-4" />
                          </Link>
                          {isAdminOrSuperAdmin && canManageUser && (
                            <button
                              onClick={() => openEditModal(u)}
                              className="p-1 text-slate-400 hover:text-indigo-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition cursor-pointer"
                              title="Edit User"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {renderPagination()}
          </div>
        </div>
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
                          className={`w-full px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 transition cursor-pointer ${
                            isChecked
                              ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200"
                              : "bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300"
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition ${
                                isChecked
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
      {/* MODAL 2: MIGRATE / MANAGE SITES                                   */}
      {/* ───────────────────────────────────────────────────────────────── */}
      {migrateSitesUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-100 dark:border-slate-800 w-full max-w-lg overflow-hidden animate-scaleIn max-h-[90vh] overflow-y-auto">
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 flex items-center justify-center font-bold">
                  <Globe className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    Migrate & Manage Websites
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Assign which websites {migrateSitesUser.name} can cover
                  </p>
                </div>
              </div>
              <button
                onClick={() => setMigrateSitesUser(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-6 space-y-4 text-xs">
              {/* Quick helper buttons */}
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Available Websites ({selectedSiteIds.length} Selected)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedSiteIds(sites.map((s) => s.id))}
                    className="text-[10px] font-bold text-[#6D8196] hover:underline cursor-pointer"
                  >
                    Select All
                  </button>
                  <span className="text-slate-300">•</span>
                  <button
                    type="button"
                    onClick={() => setSelectedSiteIds([])}
                    className="text-[10px] font-bold text-rose-500 hover:underline cursor-pointer"
                  >
                    Clear All
                  </button>
                </div>
              </div>

              {/* Site Pills Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto p-1">
                {sites.map((site) => {
                  const isSelected = selectedSiteIds.includes(site.id);
                  const activeRoles = selectedSiteRolesMap[site.id] || [migrateSitesUser?.role || "WRITER"];
                  return (
                    <div
                      key={site.id}
                      className={`p-3 rounded-2xl border text-left transition-all ${
                        isSelected
                          ? "bg-blue-50/70 dark:bg-blue-950/40 border-blue-300 dark:border-blue-800 text-blue-900 dark:text-blue-200 shadow-2xs"
                          : "bg-[#FAF9F5] dark:bg-slate-850 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      <div
                        onClick={() => handleToggleSiteSelection(site.id)}
                        className="flex items-center justify-between cursor-pointer"
                      >
                        <div className="min-w-0 pr-2">
                          <span className="font-bold text-xs block truncate">{site.name}</span>
                          <span className="text-[10px] text-slate-400 block mt-0.5">
                            {isSelected ? "Active Coverage" : "No Access"}
                          </span>
                        </div>
                        <div
                          className={`w-5 h-5 rounded-lg flex items-center justify-center shrink-0 ${
                            isSelected
                              ? "bg-blue-600 text-white"
                              : "border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                          }`}
                        >
                          {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                        </div>
                      </div>

                      {isSelected && (
                        <div className="mt-2 pt-2 border-t border-blue-200/60 dark:border-blue-800/60 flex items-center gap-1.5 flex-wrap">
                          <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">
                            Role:
                          </span>
                          {(["LINKER", "WRITER", "TEAM_LEAD", "PRODUCT_RESEARCHER"] as const).map((r) => {
                            const hasRole = activeRoles.includes(r);
                            return (
                              <button
                                key={r}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleToggleMigrateSiteRole(site.id, r);
                                }}
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition cursor-pointer ${
                                  hasRole
                                    ? r === "LINKER"
                                      ? "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800"
                                      : r === "WRITER"
                                      ? "bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800"
                                      : r === "PRODUCT_RESEARCHER"
                                      ? "bg-yellow-50 text-yellow-700 border-yellow-300 dark:bg-yellow-950/50 dark:text-yellow-300 dark:border-yellow-800"
                                      : "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800"
                                    : "bg-white/80 dark:bg-slate-800/60 text-slate-400 border-slate-200 dark:border-slate-700 hover:text-slate-700"
                                }`}
                              >
                                {hasRole && <Check className="w-2.5 h-2.5 inline mr-1" />}
                                {r === "LINKER" ? "Linker" : r === "WRITER" ? "Writer" : r === "PRODUCT_RESEARCHER" ? "Researcher" : "TL"}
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

            <div className="px-6 py-4 bg-[#FAF9F5] dark:bg-slate-850 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5">
              <button
                onClick={() => setMigrateSitesUser(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleExecuteMigrateSites}
                disabled={migratingSites}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold shadow-xs transition flex items-center gap-1.5 cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>{migratingSites ? "Saving..." : "Save Website Access"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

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
                      className={`w-full px-3.5 py-2.5 bg-[#FAF9F5] dark:bg-slate-850 border rounded-xl text-xs font-semibold text-slate-800 dark:text-white focus:outline-none transition placeholder:text-slate-400 ${
                        Boolean(fieldErrors.name) || (formSubmitted && !form.name.trim())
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
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                                isSelected
                                  ? "bg-emerald-600 text-white border-emerald-600 shadow-2xs"
                                  : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-400"
                              }`}
                            >
                              <span
                                className={`w-3.5 h-3.5 rounded flex items-center justify-center border ${
                                  isSelected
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
                          className={`p-2.5 rounded-xl border transition ${
                            isSelected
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
                                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition cursor-pointer ${
                                      hasRole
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
