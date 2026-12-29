"use client";

import React from "react";
import { getSiteShortName } from "@/lib/utils";

interface SiteShortBadgeProps {
  siteName?: string | null;
  className?: string;
}

/**
 * Displays an uppercase short code for a site name (e.g. "Supplement Vibes" -> "SV")
 * and reveals the full site name on hover or keyboard focus.
 */
export default function SiteShortBadge({
  siteName,
  className = "",
}: SiteShortBadgeProps) {
  const fullName = (siteName || "").trim();
  const shortName = getSiteShortName(fullName);

  if (!fullName) {
    return (
      <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">
        -
      </span>
    );
  }

  return (
    <span className={`relative inline-flex items-center group/site ${className}`}>
      <span
        tabIndex={0}
        title={fullName}
        aria-label={fullName}
        className="inline-flex items-center justify-center px-2 py-0.5 rounded-full text-[11px] font-extrabold tracking-wide uppercase bg-[#6D8196]/15 dark:bg-[#6D8196]/30 text-[#3D4F61] dark:text-sky-200 border border-[#6D8196]/30 dark:border-[#6D8196]/50 cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 select-none"
      >
        {shortName}
      </span>

      <span
        role="tooltip"
        className="pointer-events-none opacity-0 group-hover/site:opacity-100 group-focus-within/site:opacity-100 transition-opacity duration-150 absolute left-1/2 -translate-x-1/2 bottom-full mb-1.5 z-50 px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-[11px] font-semibold whitespace-nowrap shadow-lg border border-slate-700/80"
      >
        {fullName}
      </span>
    </span>
  );
}
