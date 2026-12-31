"use client";

import React, { useEffect, useId, useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ArrowUpRight,
  Check,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  Link2,
  Pencil,
  Search,
  Users,
  X,
} from "lucide-react";
import { toast } from "react-hot-toast";
import SiteLogo from "@/components/SiteLogo";
import { slugifySite } from "@/lib/siteUtils";
import {
  SiteData,
  getMemberInitials,
  getValidSiteCategories,
  parseBridgeUrls,
} from "@/lib/sitesBoard";

export interface SiteDetailDrawerProps {
  site: SiteData | null;
  isAdmin: boolean;
  initialSection?: "overview" | "team";
  onClose: () => void;
  onEdit: (site: SiteData, focusField?: "name" | "bridge") => void;
}

export default function SiteDetailDrawer({
  site,
  isAdmin,
  initialSection = "overview",
  onClose,
  onEdit,
}: SiteDetailDrawerProps) {
  const prefersReducedMotion = useReducedMotion();
  const titleId = useId();
  const [teamQuery, setTeamQuery] = useState("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth < 580 : false
  );

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 580);
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  useEffect(() => {
    if (!site) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [site, onClose]);

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      toast.success("Copied to clipboard");
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      toast.error("Could not copy");
    }
  };

  const categories = useMemo(
    () => getValidSiteCategories(site?.categories),
    [site?.categories]
  );
  const bridgeUrls = useMemo(
    () => parseBridgeUrls(site?.bridgeUrl),
    [site?.bridgeUrl]
  );
  const filteredMembers = useMemo(() => {
    const list = site?.teamMembers || [];
    const q = teamQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q)
    );
  }, [site?.teamMembers, teamQuery]);

  return (
    <AnimatePresence>
      {site && (
        <div className="fixed inset-0 z-[9985] flex items-end sm:items-stretch sm:justify-end">
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#0B1120]/50 backdrop-blur-[4px]"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : isMobile
                  ? { y: "100%" }
                  : { x: "100%" }
            }
            animate={{ x: 0, y: 0 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : isMobile
                  ? { y: "100%" }
                  : { x: "100%" }
            }
            transition={{
              duration: prefersReducedMotion ? 0 : 0.28,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="relative z-10 w-full sm:w-[490px] sm:max-w-[92vw] max-h-[92dvh] sm:max-h-none sm:h-full bg-white dark:bg-[#191D2B] border-t sm:border-t-0 sm:border-l border-[#E1E5EE] dark:border-[#30384E] rounded-t-[22px] sm:rounded-none shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-5 py-4 sm:px-6 border-b border-[#E1E5EE] dark:border-[#30384E] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <SiteLogo url={site.url} name={site.name} className="w-11 h-11 shrink-0" />
                <div className="min-w-0">
                  <h2
                    id={titleId}
                    className="text-base sm:text-lg font-bold text-[#171C30] dark:text-[#F1F3FA] break-words"
                  >
                    {site.name}
                  </h2>
                  <p className="text-xs text-[#5D6980] dark:text-[#A8B3C8]">
                    Site details{initialSection === "team" ? " · Team access" : ""}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close site details"
                className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#5D6980] hover:text-[#171C30] dark:text-[#A8B3C8] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6 space-y-6">
              {/* Domains */}
              <div className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5D6980] dark:text-[#A8B3C8]">
                  Domains
                </h3>

                {/* Primary Domain */}
                <div className="p-3.5 rounded-xl bg-[#F6F7FB] dark:bg-[#10131D] border border-[#E1E5EE] dark:border-[#30384E] space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#5D6980] dark:text-[#A8B3C8] inline-flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 text-[#4751D7] dark:text-[#A8AEFF]" />
                      Primary domain
                    </span>
                    {site.url && (
                      <button
                        type="button"
                        onClick={() => handleCopy("primary", site.url!)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#4751D7] dark:text-[#A8AEFF] cursor-pointer"
                      >
                        {copiedKey === "primary" ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        Copy
                      </button>
                    )}
                  </div>
                  {site.url ? (
                    <a
                      href={site.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm font-semibold text-[#171C30] dark:text-[#F1F3FA] hover:text-[#4751D7] dark:hover:text-[#A8AEFF] inline-flex items-center gap-1.5 break-all"
                    >
                      <span>{site.url}</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>
                  ) : (
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-[#5D6980] dark:text-[#A8B3C8]">
                        No primary domain configured
                      </span>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => onEdit(site, "name")}
                          className="text-xs font-semibold text-[#4751D7] dark:text-[#A8AEFF] cursor-pointer"
                        >
                          Add domain
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Bridge Domains */}
                <div className="p-3.5 rounded-xl bg-[#F6F7FB] dark:bg-[#10131D] border border-[#E1E5EE] dark:border-[#30384E] space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#5D6980] dark:text-[#A8B3C8] inline-flex items-center gap-1.5">
                      <Link2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      Bridge domain{bridgeUrls.length > 1 ? "s" : ""}
                    </span>
                    {bridgeUrls.length === 0 && isAdmin && (
                      <button
                        type="button"
                        onClick={() => onEdit(site, "bridge")}
                        className="text-xs font-semibold text-[#4751D7] dark:text-[#A8AEFF] cursor-pointer"
                      >
                        Add bridge
                      </button>
                    )}
                  </div>
                  {bridgeUrls.length === 0 ? (
                    <p className="text-xs text-[#5D6980] dark:text-[#A8B3C8]">No bridge</p>
                  ) : (
                    <div className="space-y-2">
                      {bridgeUrls.map((bUrl, idx) => (
                        <div key={idx} className="flex items-center justify-between gap-2">
                          <a
                            href={bUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs sm:text-sm font-medium text-emerald-700 dark:text-emerald-300 hover:underline inline-flex items-center gap-1.5 break-all"
                          >
                            <span>{bUrl}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                          <button
                            type="button"
                            onClick={() => handleCopy(`bridge-${idx}`, bUrl)}
                            aria-label="Copy bridge URL"
                            className="p-1.5 rounded-lg text-[#5D6980] hover:text-[#171C30] dark:hover:text-white cursor-pointer shrink-0"
                          >
                            {copiedKey === `bridge-${idx}` ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Product Types & Configuration */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5D6980] dark:text-[#A8B3C8]">
                    Product types ({categories.length})
                  </h3>
                  {(site.articlesPerProduct ?? 1) > 1 && (
                    <span className="text-xs font-semibold text-[#4751D7] dark:text-[#A8AEFF]">
                      {site.articlesPerProduct} articles / product
                    </span>
                  )}
                </div>

                {categories.length === 0 ? (
                  <p className="text-xs text-[#5D6980] dark:text-[#A8B3C8]">
                    No product types assigned.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {categories.map((c) => (
                      <span
                        key={c.id}
                        className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#F6F7FB] dark:bg-[#10131D] border border-[#E1E5EE] dark:border-[#30384E] text-[#171C30] dark:text-[#F1F3FA]"
                      >
                        {c.name}
                      </span>
                    ))}
                  </div>
                )}

                {site.countries && site.countries.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-xs text-[#5D6980] dark:text-[#A8B3C8] mr-1">
                      Countries:
                    </span>
                    {site.countries.map((code) => (
                      <span
                        key={code}
                        className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60"
                      >
                        {code}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Team Assignments */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5D6980] dark:text-[#A8B3C8] inline-flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" />
                    <span>Assigned team ({site.teamMembers?.length ?? 0})</span>
                  </h3>
                  {isAdmin && (
                    <Link
                      href={`/users?siteId=${site.id}`}
                      className="text-xs font-semibold text-[#4751D7] dark:text-[#A8AEFF] hover:underline"
                    >
                      Manage in Users
                    </Link>
                  )}
                </div>

                {(site.teamMembers?.length ?? 0) > 3 && (
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#5D6980] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={teamQuery}
                      onChange={(e) => setTeamQuery(e.target.value)}
                      placeholder="Filter team members…"
                      className="w-full h-9 pl-8 pr-3 text-xs rounded-xl bg-[#F6F7FB] dark:bg-[#10131D] border border-[#E1E5EE] dark:border-[#30384E]"
                    />
                  </div>
                )}

                {filteredMembers.length === 0 ? (
                  <p className="text-xs text-[#5D6980] dark:text-[#A8B3C8]">
                    {site.teamHidden
                      ? "Team assignments are restricted for your role."
                      : "No team members assigned to this site."}
                  </p>
                ) : (
                  <div className="divide-y divide-[#E1E5EE] dark:divide-[#30384E] rounded-xl border border-[#E1E5EE] dark:border-[#30384E] overflow-hidden">
                    {filteredMembers.map((m) => (
                      <div
                        key={m.id}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3 bg-[#F6F7FB]/50 dark:bg-[#10131D]/50"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {m.image ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={m.image}
                              alt=""
                              className="w-7 h-7 rounded-full object-cover shrink-0"
                            />
                          ) : (
                            <span className="w-7 h-7 rounded-full bg-indigo-100 dark:bg-indigo-950/70 text-[#4751D7] dark:text-[#A8AEFF] text-[10px] font-bold flex items-center justify-center shrink-0">
                              {getMemberInitials(m.name)}
                            </span>
                          )}
                          <span className="text-xs font-semibold text-[#171C30] dark:text-[#F1F3FA] truncate">
                            {m.name}
                          </span>
                        </div>
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E] text-[#5D6980] dark:text-[#A8B3C8] shrink-0">
                          {m.role.replace(/_/g, " ")}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Totals */}
              <div className="grid grid-cols-2 gap-3">
                <Link
                  href={`/sites/${site.slug || slugifySite(site.name)}`}
                  className="p-3.5 rounded-xl bg-[#F6F7FB] dark:bg-[#10131D] border border-[#E1E5EE] dark:border-[#30384E] hover:border-[#4751D7] transition"
                >
                  <div className="text-lg font-bold text-[#171C30] dark:text-[#F1F3FA]">
                    {site.productsCount ?? 0}
                  </div>
                  <div className="text-xs text-[#5D6980] dark:text-[#A8B3C8] inline-flex items-center gap-1">
                    <FileText className="w-3.5 h-3.5" />
                    <span>
                      {(site.productsCount ?? 0) === 1 ? "Article" : "Articles"}
                    </span>
                  </div>
                </Link>

                <Link
                  href={`/links?search=${encodeURIComponent(site.name)}`}
                  className="p-3.5 rounded-xl bg-[#F6F7FB] dark:bg-[#10131D] border border-[#E1E5EE] dark:border-[#30384E] hover:border-[#4751D7] transition"
                >
                  <div className="text-lg font-bold text-[#171C30] dark:text-[#F1F3FA]">
                    {site.linksCount ?? 0}
                  </div>
                  <div className="text-xs text-[#5D6980] dark:text-[#A8B3C8] inline-flex items-center gap-1">
                    <Link2 className="w-3.5 h-3.5" />
                    <span>{(site.linksCount ?? 0) === 1 ? "Link" : "Links"}</span>
                  </div>
                </Link>
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 py-3.5 sm:px-6 pb-[max(0.875rem,env(safe-area-inset-bottom))] bg-[#F6F7FB] dark:bg-[#10131D] border-t border-[#E1E5EE] dark:border-[#30384E] flex items-center justify-between gap-2.5 shrink-0">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => onEdit(site, "name")}
                  className="min-h-[42px] px-4 rounded-xl border border-[#E1E5EE] dark:border-[#30384E] bg-white dark:bg-[#191D2B] text-xs font-semibold text-[#171C30] dark:text-[#F1F3FA] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit site
                </button>
              )}
              <Link
                href={`/sites/${site.slug || slugifySite(site.name)}`}
                className="min-h-[42px] px-5 rounded-xl bg-[#4751D7] hover:bg-[#3A43BE] text-white text-xs font-semibold inline-flex items-center gap-1.5 ml-auto"
              >
                <span>View articles ({site.productsCount ?? 0})</span>
                <ArrowUpRight className="w-4 h-4" />
              </Link>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
