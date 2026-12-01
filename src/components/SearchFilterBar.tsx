"use client";

import React from "react";
import { RotateCcw } from "lucide-react";

/**
 * Shared control tokens ensuring uniform height, surface, border, and focus style
 * across SearchInput, CustomSelect, DateRangePicker, and filter actions site-wide.
 */
export const FILTER_BAR_CONTAINER_CLASS =
  "bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-3 sm:p-3.5 shadow-xs space-y-3 transition-colors";

export const FILTER_SEARCH_INPUT_CLASS =
  "w-full h-9 pl-9 pr-8 text-xs font-medium bg-slate-50/90 dark:bg-slate-800/80 border border-slate-200/90 dark:border-slate-700/80 hover:border-slate-300 dark:hover:border-slate-600 focus:bg-white dark:focus:bg-slate-900 rounded-xl text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#6D8196]/25 focus:border-[#6D8196] transition shadow-2xs";

export const FILTER_SELECT_TRIGGER_CLASS =
  "w-full h-9 px-3 bg-slate-50/90 dark:bg-slate-800/80 border border-slate-200/90 dark:border-slate-700/80 hover:border-[#6D8196] dark:hover:border-[#6D8196] rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-100 shadow-2xs";

interface SearchFilterBarProps {
  children: React.ReactNode;
  secondaryRow?: React.ReactNode;
  className?: string;
}

/**
 * Standardized outer toolbar container for Search + Filter bars across all pages.
 */
export default function SearchFilterBar({
  children,
  secondaryRow,
  className = "",
}: SearchFilterBarProps) {
  return (
    <div className={`${FILTER_BAR_CONTAINER_CLASS} ${className}`} suppressHydrationWarning>
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-3">
        {children}
      </div>
      {secondaryRow && (
        <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/90 flex flex-wrap items-center justify-between gap-2.5">
          {secondaryRow}
        </div>
      )}
    </div>
  );
}

interface FilterResetButtonProps {
  onClick: () => void;
  activeCount?: number;
  label?: string;
  className?: string;
}

/**
 * Consistent compact Reset Filters button with optional active filter count badge.
 */
export function FilterResetButton({
  onClick,
  activeCount,
  label = "Reset",
  className = "",
}: FilterResetButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`h-9 px-3 rounded-xl border border-rose-200/80 dark:border-rose-800/70 bg-rose-50/90 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-950/70 text-rose-700 dark:text-rose-300 text-xs font-semibold inline-flex items-center gap-1.5 transition shadow-2xs cursor-pointer shrink-0 ${className}`}
    >
      <RotateCcw className="w-3.5 h-3.5 shrink-0" />
      <span>
        {label}
        {activeCount && activeCount > 0 ? ` (${activeCount})` : ""}
      </span>
    </button>
  );
}

interface FilterSegmentedOption {
  key: string;
  label: string;
  count?: number;
}

interface FilterSegmentedTabsProps {
  value: string;
  onChange: (key: string) => void;
  options: FilterSegmentedOption[];
  className?: string;
}

/**
 * Uniform h-9 segmented pill group matching SearchInput and CustomSelect height.
 */
export function FilterSegmentedTabs({
  value,
  onChange,
  options,
  className = "",
}: FilterSegmentedTabsProps) {
  return (
    <div
      className={`h-9 inline-flex items-center bg-slate-100/90 dark:bg-slate-800/90 border border-slate-200/70 dark:border-slate-700/70 p-1 rounded-xl gap-0.5 overflow-x-auto max-w-full no-scrollbar ${className}`}
    >
      {options.map((opt) => {
        const isActive = value === opt.key;
        return (
          <button
            type="button"
            key={opt.key}
            onClick={() => onChange(opt.key)}
            className={`h-7 px-2.5 rounded-lg text-[11px] font-bold transition whitespace-nowrap cursor-pointer inline-flex items-center gap-1 ${
              isActive
                ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <span>{opt.label}</span>
            {opt.count !== undefined && (
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                  isActive
                    ? "bg-slate-100 dark:bg-slate-600 text-slate-700 dark:text-slate-100"
                    : "bg-slate-200/70 dark:bg-slate-700/70 text-slate-500 dark:text-slate-400"
                }`}
              >
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
