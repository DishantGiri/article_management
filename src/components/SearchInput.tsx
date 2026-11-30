"use client";

import React, { useEffect, useState } from "react";
import { Search, X } from "lucide-react";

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
  className = "relative",
  inputClassName = "w-full pl-9 pr-8 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#6D8196]/25 focus:border-[#6D8196] transition",
  iconClassName = "w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none",
  clearButtonClassName = "absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 cursor-pointer",
  autoFocus = false,
  disabled = false,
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

  return (
    <div className={className}>
      <Search className={iconClassName} />
      <input
        type="text"
        name={name}
        aria-label={ariaLabel || placeholder}
        autoFocus={autoFocus}
        disabled={disabled}
        value={displayedValue}
        onChange={(e) => handleChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        className={inputClassName}
      />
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
