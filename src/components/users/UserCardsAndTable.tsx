"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  Award,
  Calendar as CalendarIcon,
  Check,
  ChevronDown,
  Clock,
  Coins,
  Globe,
  MoreHorizontal,
  Pencil,
  UserX,
} from "lucide-react";
import { parseSiteRoles } from "@/lib/permissions-utils";
import {
  canViewerManageTargetUser,
  getInitials,
  getSitePreviewSummary,
  getSiteRoleLabel,
  getUserTeamLeads,
  ROLE_LABELS,
  type ManagedUser,
} from "@/lib/users-page-helpers";

export interface UserActionsProps {
  users: ManagedUser[];
  currentUserRole: string;
  isSuperAdmin: boolean;
  isAdminOrSuperAdmin: boolean;
  onOpenRole: (u: ManagedUser) => void;
  onOpenTl: (u: ManagedUser) => void;
  onOpenSites: (u: ManagedUser, readOnly?: boolean) => void;
  onToggleApproval: (u: ManagedUser) => void;
  onToggleLeftCompany: (u: ManagedUser) => void;
  onTogglePartyFund: (u: ManagedUser) => void;
  onOpenEdit: (u: ManagedUser) => void;
}

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

/* ─── Shared: More Actions Menu ────────────────────────────────────────────── */
function UserMoreMenu({
  user,
  canManage,
  onToggleLeftCompany,
  onTogglePartyFund,
  onOpenSites,
}: {
  user: ManagedUser;
  canManage: boolean;
  onToggleLeftCompany: (u: ManagedUser) => void;
  onTogglePartyFund: (u: ManagedUser) => void;
  onOpenSites: (u: ManagedUser, readOnly?: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [open]);

  if (!canManage) return null;

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`More actions for ${user.name}`}
        onClick={() => setOpen((prev) => !prev)}
        className="min-w-[36px] min-h-[36px] sm:min-w-[32px] sm:min-h-[32px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-700 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
      >
        <MoreHorizontal className="w-4 h-4" />
      </button>

      {open && (
        <div
          role="menu"
          aria-label={`Actions for ${user.name}`}
          className="absolute right-0 mt-1.5 w-52 z-40 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl py-1.5 text-xs"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onOpenSites(user, false);
            }}
            className="w-full px-3.5 py-2 text-left flex items-center gap-2 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-indigo-500" />
            <span>Manage site access</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onTogglePartyFund(user);
            }}
            className="w-full px-3.5 py-2 text-left flex items-center gap-2 text-violet-700 dark:text-violet-300 hover:bg-violet-50 dark:hover:bg-violet-950/40 font-medium cursor-pointer"
          >
            <Coins className="w-3.5 h-3.5" />
            <span>
              {user.commissionToPartyFund
                ? "Restore personal payout"
                : "Route to Party Fund"}
            </span>
          </button>

          <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onToggleLeftCompany(user);
            }}
            className={`w-full px-3.5 py-2 text-left flex items-center gap-2 font-semibold cursor-pointer ${
              user.hasLeftCompany
                ? "text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                : "text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
            }`}
          >
            <UserX className="w-3.5 h-3.5" />
            <span>
              {user.hasLeftCompany ? "Restore active employee" : "Mark as Departed"}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}

/* ─── Shared: Status Badges ────────────────────────────────────────────────── */
function UserStatusBadges({
  user,
  canManage,
  onToggleApproval,
  onTogglePartyFund,
}: {
  user: ManagedUser;
  canManage: boolean;
  onToggleApproval: (u: ManagedUser) => void;
  onTogglePartyFund: (u: ManagedUser) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {user.hasLeftCompany ? (
        <>
          <span
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/70"
            title="Former employee"
          >
            <UserX className="w-3 h-3" />
            Left company
          </span>
          <span
            className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700"
            title="Former employee: Login access revoked"
          >
            No access
          </span>
        </>
      ) : canManage ? (
        <button
          type="button"
          onClick={() => onToggleApproval(user)}
          title="Click to toggle approval"
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
            user.approved
              ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70 hover:bg-emerald-100"
              : "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/70 hover:bg-amber-100"
          }`}
        >
          {user.approved ? (
            <>
              <Check className="w-3 h-3" /> Approved
            </>
          ) : (
            <>
              <Clock className="w-3 h-3" /> Pending
            </>
          )}
        </button>
      ) : (
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
            user.approved
              ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70"
              : "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/70"
          }`}
        >
          {user.approved ? "Approved" : "Pending"}
        </span>
      )}

      {user.commissionToPartyFund &&
        (canManage ? (
          <button
            type="button"
            onClick={() => onTogglePartyFund(user)}
            title="Commissions route directly to Party Fund. Click to restore personal payout."
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800/70 hover:bg-violet-100 transition cursor-pointer"
          >
            <Coins className="w-3 h-3" /> Party Fund
          </button>
        ) : (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800/70">
            <Coins className="w-3 h-3" /> Party Fund
          </span>
        ))}
    </div>
  );
}

/* ─── Shared: Team Lead Block ──────────────────────────────────────────────── */
function UserTeamLeadBlock({
  user,
  isAdminOrSuperAdmin,
  onOpenTl,
}: {
  user: ManagedUser;
  isAdminOrSuperAdmin: boolean;
  onOpenTl: (u: ManagedUser) => void;
}) {
  const isWriter = user.role === "WRITER";
  const isLead = user.role === "TEAM_LEAD";
  const isOrgOversight = user.role === "SUPER_ADMIN" || user.role === "ADMIN";
  const writerTls = getUserTeamLeads(user);

  if (isWriter) {
    if (writerTls.length > 0) {
      return (
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            {writerTls.map((tl) => (
              <span
                key={tl.id}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/60 text-xs font-semibold text-emerald-800 dark:text-emerald-200"
              >
                <span className="w-4 h-4 rounded bg-emerald-600 text-white text-[9px] font-bold flex items-center justify-center shrink-0">
                  {getInitials(tl.name)}
                </span>
                <span className="truncate">{tl.name}</span>
              </span>
            ))}
          </div>
          {isAdminOrSuperAdmin && (
            <button
              type="button"
              onClick={() => onOpenTl(user)}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline shrink-0 cursor-pointer"
            >
              Change
            </button>
          )}
        </div>
      );
    }

    return (
      <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/70 dark:border-amber-800/50 text-xs">
        <span className="font-semibold text-amber-800 dark:text-amber-300">
          Unassigned
        </span>
        {isAdminOrSuperAdmin && (
          <button
            type="button"
            onClick={() => onOpenTl(user)}
            className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
          >
            Assign
          </button>
        )}
      </div>
    );
  }

  if (isLead) {
    return (
      <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-teal-50/60 dark:bg-teal-950/25 border border-teal-200/60 dark:border-teal-800/50 text-xs">
        <span className="font-semibold text-teal-800 dark:text-teal-300">
          Team Leader
        </span>
        <span className="font-bold text-teal-700 dark:text-teal-200">
          {user.teamMembers?.length || 0} writers
        </span>
      </div>
    );
  }

  return (
    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
      {isOrgOversight ? "Direct organization oversight" : "Independent role"}
    </p>
  );
}

/* ─── Cards View ───────────────────────────────────────────────────────────── */
export function UserCardGrid({
  users,
  currentUserRole,
  onOpenRole,
  onOpenTl,
  onOpenSites,
  onToggleApproval,
  onToggleLeftCompany,
  onTogglePartyFund,
  onOpenEdit,
}: UserActionsProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [expandedSiteRoleIds, setExpandedSiteRoleIds] = useState<
    Record<string, boolean>
  >({});

  const toggleSiteRolesDisclosure = (key: string) => {
    setExpandedSiteRoleIds((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {users.map((u) => {
        const canManage = canViewerManageTargetUser(currentUserRole, u.role);
        const roleLabel = ROLE_LABELS[u.role || "WRITER"] || u.role || "Writer";
        const { previewSites, totalSites, remainingCount } =
          getSitePreviewSummary(u.siteAccess, 2);

        return (
          <article
            key={u.id}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-4 sm:p-5 flex flex-col justify-between gap-4 shadow-2xs hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
          >
            {/* 1. Identity */}
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="relative shrink-0">
                    <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-100 flex items-center justify-center text-sm font-bold">
                      {getInitials(u.name)}
                    </div>
                    <span
                      title={
                        u.hasLeftCompany
                          ? "Left company"
                          : u.approved
                            ? "Approved"
                            : "Pending approval"
                      }
                      className={`absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full border-2 border-white dark:border-slate-900 ${
                        u.hasLeftCompany
                          ? "bg-slate-400"
                          : u.approved
                            ? "bg-emerald-500"
                            : "bg-amber-400"
                      }`}
                    />
                  </div>

                  <div className="min-w-0">
                    <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white leading-snug break-words">
                      {u.name}
                    </h3>
                    <p
                      title={u.email}
                      className="text-xs text-slate-500 dark:text-slate-400 break-all mt-0.5"
                    >
                      {u.email}
                    </p>
                  </div>
                </div>

                <UserMoreMenu
                  user={u}
                  canManage={canManage}
                  onToggleLeftCompany={onToggleLeftCompany}
                  onTogglePartyFund={onTogglePartyFund}
                  onOpenSites={onOpenSites}
                />
              </div>

              {/* 2. Role & Status Badges */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  {roleLabel}
                </span>
                <UserStatusBadges
                  user={u}
                  canManage={canManage}
                  onToggleApproval={onToggleApproval}
                  onTogglePartyFund={onTogglePartyFund}
                />
              </div>
            </div>

            {/* 3. Site Access (First 2 previews, no internal scrollbars) */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <Globe className="w-3.5 h-3.5 text-slate-400" />
                  <span>
                    {totalSites} {totalSites === 1 ? "site" : "sites"}
                  </span>
                </span>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => onOpenSites(u, false)}
                    className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    Manage
                  </button>
                )}
              </div>

              {totalSites === 0 ? (
                <p className="text-xs text-slate-400 dark:text-slate-500 italic">
                  No sites assigned
                </p>
              ) : (
                <div className="space-y-1.5">
                  {previewSites.map((ps) => {
                    const rowKey = `${u.id}:${ps.siteId}`;
                    const isRolesExpanded = Boolean(expandedSiteRoleIds[rowKey]);
                    const hasMultipleRoles = ps.roles.length > 1;
                    const singleRoleText =
                      ps.roles.length === 1
                        ? getSiteRoleLabel(ps.roles[0])
                        : "Member";

                    return (
                      <div
                        key={ps.siteId}
                        className="rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 px-2.5 py-1.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-slate-800 dark:text-slate-100 truncate">
                            {ps.siteName}
                          </span>
                          {hasMultipleRoles ? (
                            <button
                              type="button"
                              aria-expanded={isRolesExpanded}
                              onClick={() => toggleSiteRolesDisclosure(rowKey)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline shrink-0 cursor-pointer"
                            >
                              <span>{ps.roles.length} roles</span>
                              <ChevronDown
                                className={`w-3 h-3 transition-transform duration-150 ${
                                  isRolesExpanded ? "rotate-180" : ""
                                }`}
                              />
                            </button>
                          ) : (
                            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
                              {singleRoleText}
                            </span>
                          )}
                        </div>

                        <AnimatePresence initial={false}>
                          {hasMultipleRoles && isRolesExpanded && (
                            <motion.div
                              initial={
                                prefersReducedMotion
                                  ? false
                                  : { opacity: 0, height: 0 }
                              }
                              animate={{ opacity: 1, height: "auto" }}
                              exit={
                                prefersReducedMotion
                                  ? { opacity: 0 }
                                  : { opacity: 0, height: 0 }
                              }
                              transition={{
                                duration: prefersReducedMotion ? 0 : 0.18,
                                ease: EASE_OUT,
                              }}
                              className="overflow-hidden"
                            >
                              <div className="flex flex-wrap gap-1 pt-1.5 mt-1.5 border-t border-slate-200/70 dark:border-slate-700">
                                {ps.roles.map((r) => (
                                  <span
                                    key={r}
                                    className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold text-slate-700 dark:text-slate-200"
                                  >
                                    {getSiteRoleLabel(r)}
                                  </span>
                                ))}
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    );
                  })}

                  {remainingCount > 0 && (
                    <button
                      type="button"
                      onClick={() => onOpenSites(u, !canManage)}
                      className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      +{remainingCount} more
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* 4. Team Lead */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
                Team lead
              </span>
              <UserTeamLeadBlock
                user={u}
                isAdminOrSuperAdmin={canManage}
                onOpenTl={onOpenTl}
              />
            </div>

            {/* 5. Footer Actions (Role, Calendar, Edit) */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {canManage && (
                  <button
                    type="button"
                    onClick={() => onOpenRole(u)}
                    className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Award className="w-3.5 h-3.5 text-indigo-500" />
                    Role
                  </button>
                )}

                <Link
                  href={`/calendar?userId=${u.id}`}
                  aria-label={`View ${u.name}'s individual calendar`}
                  className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition"
                >
                  <CalendarIcon className="w-3.5 h-3.5 text-slate-500" />
                  Calendar
                </Link>
              </div>

              {canManage && (
                <button
                  type="button"
                  onClick={() => onOpenEdit(u)}
                  className="min-h-[36px] px-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-600 text-indigo-700 dark:text-indigo-300 hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit user
                </button>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}

/* ─── Table View (6 Columns + Expandable Site Row + Mobile Condensed Rows) ──── */
export function UserTableView({
  users,
  currentUserRole,
  onOpenRole,
  onOpenTl,
  onOpenSites,
  onToggleApproval,
  onToggleLeftCompany,
  onTogglePartyFund,
  onOpenEdit,
}: UserActionsProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [expandedUserIds, setExpandedUserIds] = useState<Record<string, boolean>>(
    {}
  );

  const toggleExpandedRow = (userId: string) => {
    setExpandedUserIds((prev) => ({ ...prev, [userId]: !prev[userId] }));
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-2xs overflow-hidden">
      {/* Desktop & Tablet Semantic 6-Column Table (md+) */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-slate-800/90 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <tr>
              <th scope="col" className="py-3 pl-5 pr-3">
                User
              </th>
              <th scope="col" className="py-3 px-3">
                Role
              </th>
              <th scope="col" className="py-3 px-3">
                Site access
              </th>
              <th scope="col" className="py-3 px-3">
                Team lead
              </th>
              <th scope="col" className="py-3 px-3">
                Status
              </th>
              <th scope="col" className="py-3 pl-3 pr-5 text-right">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {users.map((u) => {
              const canManage = canViewerManageTargetUser(
                currentUserRole,
                u.role
              );
              const roleLabel =
                ROLE_LABELS[u.role || "WRITER"] || u.role || "Writer";
              const totalSites = u.siteAccess?.length || 0;
              const isExpanded = Boolean(expandedUserIds[u.id]);
              const detailRowId = `user-sites-detail-${u.id}`;

              return (
                <React.Fragment key={u.id}>
                  <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors align-middle">
                    {/* User */}
                    <td className="py-3.5 pl-5 pr-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="relative shrink-0">
                          <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-100 flex items-center justify-center text-xs font-bold">
                            {getInitials(u.name)}
                          </div>
                          <span
                            title={
                              u.hasLeftCompany
                                ? "Left company"
                                : u.approved
                                  ? "Approved"
                                  : "Pending approval"
                            }
                            className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white dark:border-slate-900 ${
                              u.hasLeftCompany
                                ? "bg-slate-400"
                                : u.approved
                                  ? "bg-emerald-500"
                                  : "bg-amber-400"
                            }`}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-white break-words">
                            {u.name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 break-all">
                            {u.email}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Role */}
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      {canManage ? (
                        <button
                          type="button"
                          onClick={() => onOpenRole(u)}
                          className="font-semibold text-slate-800 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 transition cursor-pointer"
                          title="Change role"
                        >
                          {roleLabel}
                        </button>
                      ) : (
                        <span className="font-semibold text-slate-800 dark:text-slate-100">
                          {roleLabel}
                        </span>
                      )}
                    </td>

                    {/* Site access (disclosure expanding user's detail row) */}
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        aria-controls={detailRowId}
                        onClick={() => toggleExpandedRow(u.id)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 text-slate-700 dark:text-slate-200 hover:text-indigo-700 dark:hover:text-indigo-300 font-semibold transition cursor-pointer"
                      >
                        <Globe className="w-3.5 h-3.5 opacity-70" />
                        <span>
                          {totalSites} {totalSites === 1 ? "site" : "sites"}
                        </span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 transition-transform duration-150 ${
                            isExpanded ? "rotate-180" : ""
                          }`}
                        />
                      </button>
                    </td>

                    {/* Team lead */}
                    <td className="py-3.5 px-3">
                      <UserTeamLeadBlock
                        user={u}
                        isAdminOrSuperAdmin={canManage}
                        onOpenTl={onOpenTl}
                      />
                    </td>

                    {/* Status */}
                    <td className="py-3.5 px-3">
                      <UserStatusBadges
                        user={u}
                        canManage={canManage}
                        onToggleApproval={onToggleApproval}
                        onTogglePartyFund={onTogglePartyFund}
                      />
                    </td>

                    {/* Actions (inside right edge, no hover strip) */}
                    <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <Link
                          href={`/calendar?userId=${u.id}`}
                          aria-label={`View ${u.name}'s individual calendar`}
                          title={`View ${u.name}'s calendar`}
                          className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-indigo-600 transition"
                        >
                          <CalendarIcon className="w-3.5 h-3.5" />
                        </Link>
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => onOpenEdit(u)}
                            className="h-8 px-2.5 inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-indigo-300 hover:text-indigo-600 font-semibold transition cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                        )}
                        <UserMoreMenu
                          user={u}
                          canManage={canManage}
                          onToggleLeftCompany={onToggleLeftCompany}
                          onTogglePartyFund={onTogglePartyFund}
                          onOpenSites={onOpenSites}
                        />
                      </div>
                    </td>
                  </tr>

                  {/* Expandable Site Access Detail Row */}
                  {isExpanded && (
                    <tr
                      id={detailRowId}
                      className="bg-slate-50/80 dark:bg-slate-800/30"
                    >
                      <td colSpan={6} className="px-5 py-3.5">
                        <motion.div
                          initial={
                            prefersReducedMotion ? false : { opacity: 0, y: -4 }
                          }
                          animate={{ opacity: 1, y: 0 }}
                          transition={{
                            duration: prefersReducedMotion ? 0 : 0.18,
                            ease: EASE_OUT,
                          }}
                          className="space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              All site memberships ({totalSites})
                            </span>
                            {canManage && (
                              <button
                                type="button"
                                onClick={() => onOpenSites(u, false)}
                                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                              >
                                Manage site access
                              </button>
                            )}
                          </div>

                          {totalSites === 0 ? (
                            <p className="text-xs text-slate-400 italic">
                              No sites assigned
                            </p>
                          ) : (
                            <div className="flex flex-wrap gap-2">
                              {u.siteAccess.map((sa) => {
                                const roles = parseSiteRoles(sa.roles, sa.role);
                                return (
                                  <div
                                    key={sa.site.id}
                                    className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                                  >
                                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                                      {sa.site.name}
                                    </span>
                                    <div className="flex items-center gap-1">
                                      {roles.map((r) => (
                                        <span
                                          key={r}
                                          className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300"
                                        >
                                          {getSiteRoleLabel(r)}
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </motion.div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Condensed List Rows (< 768px) */}
      <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
        {users.map((u) => {
          const canManage = canViewerManageTargetUser(currentUserRole, u.role);
          const roleLabel =
            ROLE_LABELS[u.role || "WRITER"] || u.role || "Writer";
          const totalSites = u.siteAccess?.length || 0;
          const isExpanded = Boolean(expandedUserIds[u.id]);

          return (
            <div key={u.id} className="p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white break-words">
                    {u.name}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {roleLabel}
                  </div>
                </div>
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => toggleExpandedRow(u.id)}
                  className="min-h-[36px] px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <span>
                    {totalSites} {totalSites === 1 ? "site" : "sites"}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-150 ${
                      isExpanded ? "rotate-180" : ""
                    }`}
                  />
                </button>
              </div>

              <UserStatusBadges
                user={u}
                canManage={canManage}
                onToggleApproval={onToggleApproval}
                onTogglePartyFund={onTogglePartyFund}
              />

              {isExpanded && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
                  <p className="text-slate-500 dark:text-slate-400 break-all">
                    {u.email}
                  </p>
                  <UserTeamLeadBlock
                    user={u}
                    isAdminOrSuperAdmin={canManage}
                    onOpenTl={onOpenTl}
                  />
                  {totalSites > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {u.siteAccess.map((sa) => {
                        const roles = parseSiteRoles(sa.roles, sa.role);
                        return (
                          <span
                            key={sa.site.id}
                            className="px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-medium"
                          >
                            {sa.site.name} ({roles.map(getSiteRoleLabel).join(", ")})
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2">
                  <Link
                    href={`/calendar?userId=${u.id}`}
                    className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <CalendarIcon className="w-3.5 h-3.5" />
                    Calendar
                  </Link>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => onOpenEdit(u)}
                      className="min-h-[40px] px-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Edit
                    </button>
                  )}
                </div>
                <UserMoreMenu
                  user={u}
                  canManage={canManage}
                  onToggleLeftCompany={onToggleLeftCompany}
                  onTogglePartyFund={onTogglePartyFund}
                  onOpenSites={onOpenSites}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
