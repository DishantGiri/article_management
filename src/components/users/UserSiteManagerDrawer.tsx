"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, Globe, Search, X } from "lucide-react";
import { getSiteRoleLabel, type ManagedUser } from "@/lib/users-page-helpers";

interface Site {
  id: string;
  name: string;
}

interface UserSiteManagerDrawerProps {
  user: ManagedUser | null;
  sites: Site[];
  selectedSiteIds: string[];
  selectedSiteRolesMap: Record<string, string[]>;
  saving: boolean;
  readOnly?: boolean;
  isSuperAdmin?: boolean;
  onClose: () => void;
  onToggleSite: (siteId: string) => void;
  onToggleSiteRole: (siteId: string, role: string) => void;
  onSelectAllSites: () => void;
  onClearAllSites: () => void;
  onSave: () => void;
}

const ALL_SITE_ROLES = [
  "SUPER_ADMIN",
  "ADMIN",
  "TEAM_LEAD",
  "WRITER",
  "LINKER",
  "PRODUCT_RESEARCHER",
] as const;

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

export default function UserSiteManagerDrawer({
  user,
  sites,
  selectedSiteIds,
  selectedSiteRolesMap,
  saving,
  readOnly = false,
  isSuperAdmin = false,
  onClose,
  onToggleSite,
  onToggleSiteRole,
  onSelectAllSites,
  onClearAllSites,
  onSave,
}: UserSiteManagerDrawerProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [siteQuery, setSiteQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  const handleClose = () => {
    setSiteQuery("");
    onClose();
  };

  useEffect(() => {
    if (!user) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setSiteQuery("");
        onClose();
      }
    };
    document.addEventListener("keydown", handleEsc);
    const t = setTimeout(() => searchRef.current?.focus(), 60);
    return () => {
      document.removeEventListener("keydown", handleEsc);
      clearTimeout(t);
    };
  }, [user, onClose]);

  const filteredSites = useMemo(() => {
    const q = siteQuery.trim().toLowerCase();
    if (!q) return sites;
    return sites.filter((s) => s.name.toLowerCase().includes(q));
  }, [sites, siteQuery]);

  const availableRoles = useMemo(
    () =>
      ALL_SITE_ROLES.filter((r) => isSuperAdmin || r !== "SUPER_ADMIN"),
    [isSuperAdmin]
  );

  return (
    <AnimatePresence>
      {user && (
        <div className="fixed inset-0 z-[110] flex justify-end">
          {/* Backdrop */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
            onClick={handleClose}
            className="fixed inset-0 bg-slate-950/50"
          />

          {/* Drawer (Right-side on md+, Full-screen sheet on mobile) */}
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label={`Manage site access for ${user.name}`}
            initial={prefersReducedMotion ? false : { x: "100%" }}
            animate={{ x: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { x: "100%" }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.24, ease: EASE_OUT }}
            className="relative z-10 w-full md:max-w-xl h-[100dvh] bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col"
          >
            {/* Header */}
            <div className="px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 shrink-0">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200/70 dark:border-indigo-800/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <Globe className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                    {readOnly ? "Site Access Overview" : "Manage Site Access"}
                  </h3>
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 truncate">
                    {user.name}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {user.email}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleClose}
                aria-label="Close site access drawer"
                className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Search & Bulk Controls */}
            <div className="px-4 sm:px-6 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 space-y-2.5 shrink-0">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchRef}
                  type="text"
                  value={siteQuery}
                  onChange={(e) => setSiteQuery(e.target.value)}
                  placeholder="Search websites..."
                  aria-label="Search websites"
                  className="w-full h-11 sm:h-9 pl-9 pr-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[16px] sm:text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                {siteQuery && (
                  <button
                    type="button"
                    onClick={() => setSiteQuery("")}
                    aria-label="Clear site search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  {selectedSiteIds.length} of {sites.length} sites selected
                </span>
                {!readOnly && (
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={onSelectAllSites}
                      className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      Select all
                    </button>
                    <span className="text-slate-300 dark:text-slate-700">·</span>
                    <button
                      type="button"
                      onClick={onClearAllSites}
                      className="font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                    >
                      Clear all
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Site List */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-2.5">
              {filteredSites.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                  No websites match &ldquo;{siteQuery}&rdquo;
                </div>
              ) : (
                filteredSites.map((site) => {
                  const isSelected = selectedSiteIds.includes(site.id);
                  const activeRoles =
                    selectedSiteRolesMap[site.id] || [user.role || "WRITER"];

                  return (
                    <div
                      key={site.id}
                      className={`p-3.5 rounded-xl border transition-colors ${
                        isSelected
                          ? "bg-indigo-50/50 dark:bg-indigo-950/25 border-indigo-200 dark:border-indigo-800/70"
                          : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
                      }`}
                    >
                      <button
                        type="button"
                        disabled={readOnly}
                        onClick={() => onToggleSite(site.id)}
                        className="w-full flex items-center justify-between gap-3 text-left cursor-pointer disabled:cursor-default"
                      >
                        <div className="min-w-0">
                          <span className="text-sm font-semibold text-slate-900 dark:text-white block truncate">
                            {site.name}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            {isSelected
                              ? `${activeRoles.length} ${activeRoles.length === 1 ? "role" : "roles"} assigned`
                              : "No site access"}
                          </span>
                        </div>
                        <span
                          className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border transition ${
                            isSelected
                              ? "bg-indigo-600 border-indigo-600 text-white"
                              : "bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600"
                          }`}
                        >
                          {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                        </span>
                      </button>

                      {isSelected && (
                        <div className="mt-3 pt-2.5 border-t border-indigo-200/60 dark:border-indigo-800/50 flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                            Roles:
                          </span>
                          {availableRoles.map((r) => {
                            const hasRole = activeRoles.includes(r);
                            return (
                              <button
                                key={r}
                                type="button"
                                disabled={readOnly}
                                onClick={() => onToggleSiteRole(site.id, r)}
                                className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer disabled:cursor-default ${
                                  hasRole
                                    ? "bg-indigo-600 text-white border-indigo-600"
                                    : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400"
                                }`}
                              >
                                {hasRole && (
                                  <Check className="w-3 h-3 inline mr-1" />
                                )}
                                {getSiteRoleLabel(r)}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="px-4 sm:px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center justify-end gap-2.5 shrink-0 pb-[calc(0.875rem+env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={handleClose}
                className="min-h-[44px] sm:min-h-[38px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer"
              >
                {readOnly ? "Close" : "Cancel"}
              </button>
              {!readOnly && (
                <button
                  type="button"
                  onClick={onSave}
                  disabled={saving}
                  className="min-h-[44px] sm:min-h-[38px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold shadow-xs transition inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>{saving ? "Saving..." : "Save Site Access"}</span>
                </button>
              )}
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
