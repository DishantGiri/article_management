"use client";

import React, { useEffect, useState } from "react";
import { Search, X } from "lucide-react";
import { twMerge } from "tailwind-merge";
import { SearchShortcutBadge } from "@/components/SearchShortcutBadge";

export interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  onClear?: () => void;
  onSubmit?: (value: string) => void;
  debounceMs?: number;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
  iconClassName?: string;
  clearButtonClassName?: string;
  autoFocus?: boolean;
  disabled?: boolean;
  showShortcutBadge?: boolean;
  name?: string;
  ariaLabel?: string;
}

export default function SearchInput({
  value,
  onChange,
  onClear,
  onSubmit,
  debounceMs = 0,
  placeholder = "Search...",
  className = "relative group",
  inputClassName = "w-full h-9 pl-9 pr-8 text-xs font-medium bg-slate-50/90 dark:bg-slate-800/80 border border-slate-200/90 dark:border-slate-700/80 hover:border-slate-300 dark:hover:border-slate-600 focus:bg-white dark:focus:bg-slate-900 rounded-xl text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#6D8196]/25 focus:border-[#6D8196] transition shadow-2xs",
  iconClassName = "w-4 h-4 text-slate-400 group-focus-within:text-[#6D8196] dark:group-focus-within:text-sky-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none transition-colors",
  clearButtonClassName = "absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700/80 rounded-full p-1 transition cursor-pointer",
  autoFocus = false,
  disabled = false,
  showShortcutBadge = true,
  name,
  ariaLabel,
}: SearchInputProps) {
  const [localValue, setLocalValue] = useState(value);

  useEffect(() => {
    setLocalValue(value);
  }, [value]);

  useEffect(() => {
    if (debounceMs <= 0) return;
    if (localValue === value) return;
    const timer = setTimeout(() => {
      onChange(localValue);
    }, debounceMs);
    return () => clearTimeout(timer);
  }, [localValue, debounceMs, onChange, value]);

  const displayedValue = debounceMs > 0 ? localValue : value;

  const handleChange = (next: string) => {
    if (debounceMs > 0) {
      setLocalValue(next);
    } else {
      onChange(next);
    }
  };

  const handleClearClick = () => {
    if (debounceMs > 0) {
      setLocalValue("");
    }
    onChange("");
    onClear?.();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && onSubmit) {
      e.preventDefault();
      if (debounceMs > 0 && localValue !== value) {
        onChange(localValue);
      }
      onSubmit(displayedValue);
    } else if (e.key === "Escape" && displayedValue) {
      e.stopPropagation();
      handleClearClick();
    }
  };

  const showBadge = showShortcutBadge && !displayedValue && !disabled;
  const hasQuery = Boolean(displayedValue && displayedValue.trim());

  return (
    <div className={twMerge("relative group", className)}>
      <span
        title="Smart Search: Elasticsearch · Fuzzy · Phonetic (Ctrl+K)"
        className="pointer-events-none"
      >
        <Search className={iconClassName} />
      </span>
      <input
        type="text"
        name={name}
        data-search-input="true"
        aria-label={ariaLabel || placeholder}
        aria-keyshortcuts="Control+K Meta+K"
        autoFocus={autoFocus}
        disabled={disabled}
        value={displayedValue}
        onChange={(e) => handleChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        className={twMerge(
          inputClassName,
          hasQuery && "border-[#6D8196]/70 dark:border-sky-500/50 bg-white dark:bg-slate-900",
          showBadge && "sm:pr-16"
        )}
      />
      {showBadge && (
        <SearchShortcutBadge className="absolute right-2.5 top-1/2 -translate-y-1/2" />
      )}
      {displayedValue && !disabled && (
        <button
          type="button"
          onClick={handleClearClick}
          aria-label="Clear search"
          className={clearButtonClassName}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
