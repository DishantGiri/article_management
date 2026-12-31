"use client";

import React, { useEffect, useId, useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ExternalLink, Globe, Package, Search, User, X } from "lucide-react";
import {
  ProductItem,
  formatAuditDate,
  getLastModifiedDisplay,
} from "@/lib/affiliatesBoard";

export interface AffiliateProductDrawerProps {
  isOpen: boolean;
  title: string;
  subtitle: string;
  products: ProductItem[];
  onClose: () => void;
}

export default function AffiliateProductDrawer({
  isOpen,
  title,
  subtitle,
  products,
  onClose,
}: AffiliateProductDrawerProps) {
  const prefersReducedMotion = useReducedMotion();
  const titleId = useId();
  const [query, setQuery] = useState("");
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth < 580 : false
  );

  const [prevOpen, setPrevOpen] = useState(isOpen);
  if (prevOpen !== isOpen) {
    setPrevOpen(isOpen);
    if (isOpen) setQuery("");
  }

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 580);
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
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
  }, [isOpen, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.siteName.toLowerCase().includes(q) ||
        p.addedByName.toLowerCase().includes(q) ||
        (p.updatedByName || "").toLowerCase().includes(q)
    );
  }, [products, query]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[9985] flex items-end sm:items-stretch sm:justify-end">
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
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
              duration: prefersReducedMotion ? 0 : 0.24,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="relative z-10 w-full sm:w-[520px] sm:max-w-[92vw] max-h-[92dvh] sm:max-h-none sm:h-full bg-white dark:bg-[#191D2B] border-t sm:border-t-0 sm:border-l border-[#E1E5EE] dark:border-[#30384E] rounded-t-[22px] sm:rounded-none shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-5 py-4 sm:px-6 border-b border-[#E1E5EE] dark:border-[#30384E] flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2
                  id={titleId}
                  className="text-base sm:text-lg font-bold text-[#171C30] dark:text-[#F1F3FA] truncate"
                >
                  {title}
                </h2>
                <p className="text-xs text-[#5D6980] dark:text-[#A8B3C8] mt-0.5">
                  {subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close product list"
                className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#5D6980] hover:text-[#171C30] dark:text-[#A8B3C8] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Search */}
            {products.length > 3 && (
              <div className="px-5 py-3 sm:px-6 border-b border-[#E1E5EE] dark:border-[#30384E] shrink-0">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#5D6980] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Filter products by name, site, or user…"
                    className="w-full h-10 pl-9 pr-3 text-xs sm:text-sm rounded-xl bg-[#F6F7FB] dark:bg-[#10131D] border border-[#E1E5EE] dark:border-[#30384E] focus:outline-none focus:border-[#4751D7]"
                  />
                </div>
              </div>
            )}

            {/* List */}
            <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6 space-y-3">
              {filtered.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <Package className="w-8 h-8 text-[#5D6980] mx-auto" />
                  <p className="text-sm font-semibold text-[#171C30] dark:text-[#F1F3FA]">
                    No products found
                  </p>
                  <p className="text-xs text-[#5D6980] dark:text-[#A8B3C8]">
                    {query ? "Try clearing your filter query." : "No matching records in this period."}
                  </p>
                </div>
              ) : (
                filtered.map((p) => {
                  const mod = getLastModifiedDisplay(p);
                  return (
                    <div
                      key={p.id}
                      className="p-3.5 rounded-xl bg-[#F6F7FB] dark:bg-[#10131D] border border-[#E1E5EE] dark:border-[#30384E] space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={`/products?search=${encodeURIComponent(p.name)}`}
                          className="text-sm font-semibold text-[#171C30] dark:text-[#F1F3FA] hover:text-[#4751D7] dark:hover:text-[#A8AEFF] hover:underline break-words"
                        >
                          {p.name}
                        </Link>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E] text-[#5D6980] dark:text-[#A8B3C8] shrink-0">
                          <Globe className="w-3 h-3 text-[#4751D7] dark:text-[#A8AEFF]" />
                          {p.siteName}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#5D6980] dark:text-[#A8B3C8]">
                        <div>
                          <span className="block text-[10px] uppercase tracking-wider">
                            Added by
                          </span>
                          <span className="font-medium text-[#171C30] dark:text-[#F1F3FA] inline-flex items-center gap-1">
                            <User className="w-3 h-3" />
                            {p.addedByName}
                          </span>
                          <span className="block text-[11px]">
                            {formatAuditDate(p.addedAt)}
                          </span>
                        </div>

                        <div>
                          <span className="block text-[10px] uppercase tracking-wider">
                            Last modified by
                          </span>
                          {mod.status === "edited" ? (
                            <>
                              <span className="font-medium text-[#171C30] dark:text-[#F1F3FA]">
                                {mod.actor}
                              </span>
                              <span className="block text-[11px]">{mod.dateLabel}</span>
                            </>
                          ) : mod.status === "no_edits" ? (
                            <span className="italic">No edits yet</span>
                          ) : (
                            <span className="italic">Unavailable</span>
                          )}
                        </div>
                      </div>

                      {(p.previewLink || p.trendLink) && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {p.previewLink && (
                            <a
                              href={p.previewLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] font-semibold text-[#4751D7] dark:text-[#A8AEFF] hover:underline inline-flex items-center gap-1"
                            >
                              Preview <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                          {p.trendLink && (
                            <a
                              href={p.trendLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] font-semibold text-[#4751D7] dark:text-[#A8AEFF] hover:underline inline-flex items-center gap-1"
                            >
                              Trend <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div className="px-5 py-3.5 sm:px-6 pb-[max(0.875rem,env(safe-area-inset-bottom))] bg-[#F6F7FB] dark:bg-[#10131D] border-t border-[#E1E5EE] dark:border-[#30384E] flex items-center justify-between gap-3 shrink-0">
              <span className="text-xs text-[#5D6980] dark:text-[#A8B3C8] tabular-nums">
                Showing {filtered.length} of {products.length}
              </span>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-4 rounded-xl bg-[#4751D7] text-white text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
