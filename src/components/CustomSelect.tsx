/* eslint-disable react-hooks/set-state-in-effect */
"use client";

import { useState, useRef, useEffect, useMemo, ReactNode, useCallback } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Search, X, Check, Plus, Loader2 } from "lucide-react";
import { twMerge } from "tailwind-merge";
import { fuzzyFilter } from "@/lib/fuzzy";

export interface CustomSelectOption {
  value: string;
  label: string | ReactNode;
  isAction?: boolean;
  disabled?: boolean;
  searchKeywords?: string;
  keepWhenSearching?: boolean;
}

export interface CustomSelectProps {
  value: string;
  onChange: (val: string) => void;
  options: CustomSelectOption[];
  placeholder?: string;
  className?: string;
  triggerClassName?: string;
  popupClassName?: string;
  disabled?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  allowCustom?: boolean;
  portal?: boolean;
  minWidth?: number;
  highlightActive?: boolean;
  onSearchChange?: (query: string) => void;
  searchLoading?: boolean;
  maxVisibleOptions?: number;
}

export default function CustomSelect({
  value,
  onChange,
  options,
  placeholder = "Select...",
  className = "w-full",
  triggerClassName = "w-full h-9 px-3 bg-slate-50/90 dark:bg-slate-800/80 border border-slate-200/90 dark:border-slate-700/80 hover:border-[#6D8196] dark:hover:border-[#6D8196] rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-100 shadow-2xs",
  popupClassName = "",
  disabled = false,
  searchable,
  searchPlaceholder = "Search...",
  allowCustom = false,
  portal = true,
  minWidth,
  highlightActive = true,
  onSearchChange,
  searchLoading = false,
  maxVisibleOptions,
}: CustomSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [mounted, setMounted] = useState(false);
  const [dropdownStyle, setDropdownStyle] = useState<React.CSSProperties>({});

  const onSearchChangeRef = useRef(onSearchChange);
  onSearchChangeRef.current = onSearchChange;

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Enable search if explicitly set, or auto-enable if > 6 options
  const isSearchable = searchable ?? options.length > 6;

  useEffect(() => {
    setMounted(true);
  }, []);

  // Update popup position when using portal
  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;

    // Content height estimate: items * 36px + padding (8px) + search box (44px) if searchable
    const estimatedHeight = Math.min(280, (options.length + (isSearchable ? 1 : 0)) * 36 + 16);

    // Show above if there isn't enough room below for the estimated height AND there is more space above
    const showAbove = spaceBelow < Math.max(140, estimatedHeight) && spaceAbove > spaceBelow;

    // Ensure dropdown popup has a comfortable minimum readable width while never exceeding mobile viewport
    const effectiveMinWidth = minWidth || 160;
    const maxViewportWidth = Math.max(180, window.innerWidth - 24);
    const targetWidth = Math.min(Math.max(rect.width, effectiveMinWidth), maxViewportWidth);

    // Prevent horizontal overflow
    let left = rect.left;
    if (left + targetWidth > window.innerWidth - 12) {
      left = Math.max(12, window.innerWidth - targetWidth - 12);
    }
    left = Math.max(12, left);

    // Clamp maxHeight strictly to available viewport space (leaving padding from window edge)
    const availableSpace = showAbove ? (spaceAbove - 16) : (spaceBelow - 16);
    const maxH = Math.min(280, Math.max(80, Math.floor(availableSpace)));

    setDropdownStyle({
      position: "fixed",
      top: showAbove ? undefined : `${Math.floor(rect.bottom + 4)}px`,
      bottom: showAbove ? `${Math.floor(window.innerHeight - rect.top + 4)}px` : undefined,
      left: `${Math.floor(left)}px`,
      width: `${Math.floor(targetWidth)}px`,
      maxHeight: `${maxH}px`,
      zIndex: 99999,
    });
  }, [options.length, isSearchable, minWidth]);

  // Handle position on open, scroll, resize
  useEffect(() => {
    if (!isOpen) {
      setSearch("");
      onSearchChangeRef.current?.("");
      return;
    }

    updatePosition();

    // Auto focus search input when opened
    const timer = setTimeout(() => {
      if (searchInputRef.current) {
        searchInputRef.current.focus();
      }
    }, 50);

    const handleScroll = (e: Event) => {
      // Don't close if scrolling inside the dropdown itself
      if (dropdownRef.current && dropdownRef.current.contains(e.target as Node)) {
        return;
      }
      updatePosition();
    };

    window.addEventListener("scroll", handleScroll, true);
    window.addEventListener("resize", updatePosition);

    return () => {
      clearTimeout(timer);
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("resize", updatePosition);
    };
  }, [isOpen, updatePosition]);

  // Close when clicking outside
  useEffect(() => {
    if (!isOpen) return;
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        dropdownRef.current &&
        !dropdownRef.current.contains(target)
      ) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  const selectedOption = options.find((o) => o.value === value);

  const handleSelect = (val: string) => {
    if (disabled) return;
    onChange(val);
    setIsOpen(false);
  };

  const handleSearchInputChange = (nextQuery: string) => {
    setSearch(nextQuery);
    onSearchChangeRef.current?.(nextQuery);
  };

  // Filter & rank options by search query using Fuse.js + prefix + acronym + Double Metaphone phonic matching
  const filteredOptions = useMemo(() => {
    const q = search.trim();
    if (!q) return options;

    const actionOptions = options.filter((opt) => opt.isAction);
    const regularOptions = options.filter((opt) => !opt.isAction);
    const ranked = fuzzyFilter(
      regularOptions,
      q,
      (opt) => [
        typeof opt.label === "string" ? opt.label : "",
        opt.value,
        opt.searchKeywords,
      ],
      35
    );
    const rankedSet = new Set(ranked.map((opt) => opt.value));
    const serverPreserved = regularOptions.filter(
      (opt) => opt.keepWhenSearching && !rankedSet.has(opt.value)
    );
    return [...ranked, ...serverPreserved, ...actionOptions];
  }, [options, search]);

  const visibleOptions = useMemo(() => {
    if (!maxVisibleOptions || filteredOptions.length <= maxVisibleOptions) {
      return filteredOptions;
    }
    return filteredOptions.slice(0, maxVisibleOptions);
  }, [filteredOptions, maxVisibleOptions]);

  const truncatedCount = filteredOptions.length - visibleOptions.length;

  const exactMatchExists = options.some(
    (o) =>
      o.value.toLowerCase() === search.trim().toLowerCase() ||
      (typeof o.label === "string" && o.label.toLowerCase() === search.trim().toLowerCase())
  );

  const renderDropdownContent = () => (
    <div
      ref={dropdownRef}
      style={portal ? dropdownStyle : undefined}
      className={`${
        portal
          ? "bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-[#CBCBCB] dark:border-slate-700 flex flex-col animate-in fade-in zoom-in-95 duration-150 overflow-hidden text-slate-800 dark:text-slate-100"
          : `absolute z-50 mt-1.5 left-0 shadow-xl border border-[#CBCBCB] dark:border-slate-700 bg-white dark:bg-slate-900 py-1 max-h-64 overflow-y-auto animate-in fade-in slide-in-from-top-1 duration-150 text-slate-800 dark:text-slate-100 ${popupClassName}`
      }`}
    >
      {/* Search Input Box */}
      {isSearchable && (
        <div className="p-2 border-b border-[#CBCBCB]/60 dark:border-slate-800 bg-[#FAF9F5] dark:bg-slate-950 shrink-0 sticky top-0 z-10">
          <div className="relative flex items-center">
            <Search className="w-3.5 h-3.5 text-[#6D8196] absolute left-2.5 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={search}
              onChange={(e) => handleSearchInputChange(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full pl-8 pr-12 py-1.5 text-xs font-semibold bg-white dark:bg-slate-900 border border-[#CBCBCB] dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-[#6D8196] focus:ring-1 focus:ring-[#6D8196]"
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setIsOpen(false);
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  if (filteredOptions.length > 0) {
                    const firstEnabled = filteredOptions.find((o) => !o.disabled);
                    if (firstEnabled) {
                      handleSelect(firstEnabled.value);
                    }
                  } else if (allowCustom && search.trim()) {
                    handleSelect(search.trim());
                  }
                }
              }}
            />
            <div className="absolute right-2 flex items-center gap-1">
              {searchLoading && (
                <Loader2 className="w-3.5 h-3.5 text-[#6D8196] animate-spin pointer-events-none" />
              )}
              {search && (
                <button
                  type="button"
                  onClick={() => handleSearchInputChange("")}
                  className="p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Options Scroll List */}
      <div className="overflow-y-auto flex-1 min-h-0 py-1 divide-y divide-slate-50 dark:divide-slate-800/60">
        {/* Filtered Options */}
        {visibleOptions.length > 0 ? (
          <>
            {visibleOptions.map((opt, idx) => {
              const isSelected = opt.value === value;
              if (opt.isAction) {
                return (
                  <div
                    key={opt.value || idx}
                    onClick={() => handleSelect(opt.value)}
                    className="mx-1 my-0.5 px-3 py-2 text-xs font-bold text-[#6D8196] dark:text-sky-400 hover:bg-[#6D8196]/10 dark:hover:bg-[#6D8196]/20 rounded-lg cursor-pointer border-t border-[#CBCBCB]/40 dark:border-slate-800 transition-colors flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{opt.label}</span>
                  </div>
                );
              }
              if (opt.disabled) {
                return (
                  <div
                    key={opt.value || idx}
                    className="mx-1 my-0.5 px-3 py-2 text-xs font-semibold rounded-lg text-slate-400 dark:text-slate-500 bg-slate-50/50 dark:bg-slate-800/40 cursor-not-allowed flex items-center justify-between opacity-60 select-none"
                    title="Disabled"
                  >
                    <div className="truncate flex-1 min-w-0">{opt.label}</div>
                  </div>
                );
              }
              return (
                <div
                  key={opt.value || idx}
                  onClick={() => handleSelect(opt.value)}
                  className={`mx-1 my-0.5 px-3 py-2 text-xs font-semibold rounded-lg cursor-pointer transition-all flex items-center justify-between group ${
                    isSelected
                      ? "bg-[#6D8196]/15 dark:bg-[#6D8196]/30 text-[#3D4F61] dark:text-sky-200 font-bold"
                      : "text-[#4A4A4A] dark:text-slate-200 hover:bg-[#FAF9F5] dark:hover:bg-slate-800/80 hover:text-[#1F2937] dark:hover:text-white"
                  }`}
                >
                  <div className="truncate flex-1 min-w-0">{opt.label}</div>
                  {isSelected && <Check className="w-3.5 h-3.5 text-[#6D8196] dark:text-sky-400 shrink-0 ml-2" />}
                </div>
              );
            })}
            {truncatedCount > 0 && (
              <div className="px-3 py-2 text-[11px] font-medium text-slate-400 dark:text-slate-500 text-center bg-slate-50/60 dark:bg-slate-900/60">
                Showing {visibleOptions.length} of {filteredOptions.length} products — type to search all
              </div>
            )}
          </>
        ) : (
          <div className="px-3 py-4 text-center text-xs text-slate-400 dark:text-slate-500 italic">
            {searchLoading ? "Searching products..." : "No matching options found"}
          </div>
        )}

        {/* Allow Custom Option */}
        {allowCustom && search.trim() && !exactMatchExists && (
          <div
            onClick={() => handleSelect(search.trim())}
            className="px-3 py-2 text-xs font-bold text-[#6D8196] dark:text-sky-400 bg-[#6D8196]/5 dark:bg-[#6D8196]/20 hover:bg-[#6D8196]/15 dark:hover:bg-[#6D8196]/30 cursor-pointer border-t border-[#CBCBCB]/40 dark:border-slate-800 transition-colors flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Use &ldquo;{search.trim()}&rdquo;</span>
          </div>
        )}
      </div>
    </div>
  );

  const firstOption = options[0];
  const firstLabelStr = typeof firstOption?.label === "string" ? firstOption.label.trim().toLowerCase() : "";
  const isFilterActive = Boolean(
    highlightActive &&
      value &&
      value !== "ALL" &&
      value !== "all" &&
      firstOption &&
      (firstOption.value === "" || firstOption.value === "ALL" || firstOption.value === "all") &&
      firstLabelStr.startsWith("all") &&
      value !== firstOption.value
  );

  return (
    <div className={`relative ${className}`} ref={containerRef}>
      {/* Selector Trigger Button */}
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          if (!isOpen) {
            updatePosition();
            setIsOpen(true);
          } else {
            setIsOpen(false);
          }
        }}
        className={twMerge(
          "w-full flex items-center justify-between transition-all cursor-pointer select-none text-left disabled:opacity-50 disabled:cursor-not-allowed",
          triggerClassName,
          isFilterActive &&
            "border-[#6D8196]/75 dark:border-sky-500/50 bg-[#6D8196]/[0.07] dark:bg-sky-950/35 text-[#2E3F50] dark:text-sky-200",
          isOpen && "ring-2 ring-[#6D8196]/25 border-[#6D8196]"
        )}
      >
        <span className="truncate flex-1 min-w-0 pr-1">
          {selectedOption ? (
            selectedOption.label
          ) : value ? (
            value
          ) : (
            <span className="text-[#737373] dark:text-slate-400 font-medium">{placeholder}</span>
          )}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#737373] dark:text-slate-400 shrink-0 ml-1.5 transition-transform duration-200 ${
            isOpen ? "rotate-180 text-[#6D8196] dark:text-sky-400" : ""
          }`}
        />
      </button>

      {/* Styled Popup List Dropdown */}
      {isOpen && (portal && mounted ? createPortal(renderDropdownContent(), document.body) : renderDropdownContent())}
    </div>
  );
}
