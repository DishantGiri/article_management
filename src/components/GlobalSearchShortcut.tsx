"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  Search,
  X,
  Package,
  FileText,
  Link2,
  Megaphone,
  ArrowRight,
} from "lucide-react";
import { matchesSearchShortcut, useSearchShortcutLabel } from "@/components/SearchShortcutBadge";

function isInputVisibleAndInteractive(el: HTMLInputElement): boolean {
  if (el.disabled || el.readOnly) return false;
  if (typeof el.checkVisibility === "function") {
    if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) {
      return false;
    }
  }
  const style = window.getComputedStyle(el);
  if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function getZIndex(el: Element): number {
  const z = parseInt(window.getComputedStyle(el).zIndex || "0", 10);
  return Number.isNaN(z) ? 0 : z;
}

function focusAndSelectInput(target: HTMLInputElement) {
  const rect = target.getBoundingClientRect();
  const inViewport = rect.top >= 0 && rect.bottom <= window.innerHeight;
  if (!inViewport) {
    target.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  target.focus({ preventScroll: true });
  try {
    target.select();
  } catch {
    // Ignore selection errors on non-selectable input types
  }
}

/**
 * Listens globally for Ctrl+K / Meta(Win/Cmd)+K across the application:
 * - Focuses the search bar inside the active top-most modal if one has a search input.
 * - Focuses (or cycles through) visible page search inputs when no blocking modal is open.
 * - Falls back to a quick Direct Search modal on pages that have no inline search input.
 */
export default function GlobalSearchShortcut() {
  const router = useRouter();
  const pathname = usePathname();
  const { data: session } = useSession();
  const shortcutLabel = useSearchShortcutLabel();

  const [openPathname, setOpenPathname] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const modalInputRef = useRef<HTMLInputElement>(null);

  const isOpen = openPathname === pathname;
  const userRole = (session?.user?.role || "").toUpperCase();

  useEffect(() => {
    if (isOpen) {
      const id = requestAnimationFrame(() => {
        modalInputRef.current?.focus();
      });
      return () => cancelAnimationFrame(id);
    }
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        e.preventDefault();
        setOpenPathname(null);
        return;
      }

      if (!matchesSearchShortcut(e)) return;

      e.preventDefault();

      if (isOpen) {
        if (modalInputRef.current) {
          focusAndSelectInput(modalInputRef.current);
        }
        return;
      }

      const allSearchInputs = Array.from(
        document.querySelectorAll<HTMLInputElement>('input[data-search-input="true"]')
      ).filter(isInputVisibleAndInteractive);

      // Detect visible blocking modal overlays (e.g., dialogs with backdrop + content)
      const visibleOverlays = Array.from(
        document.querySelectorAll<HTMLElement>('[role="dialog"], .fixed.inset-0')
      ).filter((el) => {
        if (el.dataset.directSearchModal === "true") return false;
        if (el.childElementCount === 0) return false;
        const style = window.getComputedStyle(el);
        if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") {
          return false;
        }
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      });

      // If any visible modal contains search inputs, restrict targeting to the top-most one
      const overlaysWithSearch = visibleOverlays.filter((overlay) =>
        allSearchInputs.some((input) => overlay.contains(input))
      );

      let candidates: HTMLInputElement[] = [];

      if (overlaysWithSearch.length > 0) {
        overlaysWithSearch.sort((a, b) => getZIndex(a) - getZIndex(b));
        const topModal = overlaysWithSearch[overlaysWithSearch.length - 1];
        candidates = allSearchInputs.filter((input) => topModal.contains(input));
      } else if (visibleOverlays.length > 0) {
        // Blocking modal without a search box is open — don't focus obscured page inputs behind backdrop
        return;
      } else {
        candidates = allSearchInputs;
      }

      if (candidates.length > 0) {
        const activeEl = document.activeElement as HTMLInputElement | null;
        const activeIdx = activeEl ? candidates.indexOf(activeEl) : -1;

        if (activeIdx !== -1 && candidates.length > 1) {
          focusAndSelectInput(candidates[(activeIdx + 1) % candidates.length]);
          return;
        }

        if (activeIdx !== -1) {
          focusAndSelectInput(candidates[activeIdx]);
          return;
        }

        const inViewportCandidate = candidates.find((el) => {
          const rect = el.getBoundingClientRect();
          return rect.top >= 0 && rect.bottom <= window.innerHeight;
        });

        focusAndSelectInput(inViewportCandidate || candidates[0]);
        return;
      }

      // Fallback when current page has no search bar (e.g. /sites, /reports, /calendar, /notifications)
      setQuery("");
      setOpenPathname(pathname);
    };

    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [isOpen, pathname]);

  if (!isOpen) return null;

  const trimmed = query.trim();
  const isProductDefault =
    userRole === "PRODUCT_RESEARCHER" ||
    userRole === "LINKER" ||
    userRole === "ADMIN" ||
    userRole === "SUPER_ADMIN";

  const navigateTo = (url: string) => {
    setOpenPathname(null);
    setQuery("");
    router.push(url);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmed) {
      navigateTo(isProductDefault ? "/products" : "/articles");
      return;
    }
    const targetBase = isProductDefault ? "/products" : "/articles";
    navigateTo(`${targetBase}?search=${encodeURIComponent(trimmed)}`);
  };

  const quickTargets = [
    {
      label: trimmed ? `Search Products for "${trimmed}"` : "Browse & Search Products",
      href: trimmed ? `/products?search=${encodeURIComponent(trimmed)}` : "/products",
      icon: Package,
    },
    {
      label: trimmed ? `Search Articles for "${trimmed}"` : "Browse & Search Articles",
      href: trimmed ? `/articles?search=${encodeURIComponent(trimmed)}` : "/articles",
      icon: FileText,
    },
    {
      label: trimmed ? `Search Link Logs for "${trimmed}"` : "Browse & Search Link Logs",
      href: trimmed ? `/links?search=${encodeURIComponent(trimmed)}` : "/links",
      icon: Link2,
    },
    {
      label: trimmed ? `Search Notices for "${trimmed}"` : "Browse & Search Notices",
      href: trimmed ? `/notices?search=${encodeURIComponent(trimmed)}` : "/notices",
      icon: Megaphone,
    },
  ];

  return (
    <div
      data-direct-search-modal="true"
      className="fixed inset-0 z-[9999] bg-black/50 backdrop-blur-xs flex items-start justify-center pt-16 sm:pt-24 px-4 animate-fadeIn"
      onClick={() => setOpenPathname(null)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Direct Search"
        className="w-full max-w-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden animate-scaleIn"
        onClick={(e) => e.stopPropagation()}
      >
        <form onSubmit={handleSubmit} className="relative flex items-center border-b border-zinc-100 dark:border-zinc-800 px-4">
          <Search className="w-4 h-4 text-zinc-400 shrink-0" />
          <input
            ref={modalInputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Direct search products, articles, links, notices..."
            className="w-full px-3 py-3.5 text-sm bg-transparent text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <kbd className="hidden sm:inline-flex ml-2 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-zinc-400 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-md">
            Esc
          </kbd>
        </form>

        <div className="p-2 space-y-1">
          {quickTargets.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.href}
                type="button"
                onClick={() => navigateTo(item.href)}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition cursor-pointer group"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 text-zinc-400 group-hover:text-zinc-700 dark:group-hover:text-zinc-200 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-zinc-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
              </button>
            );
          })}
        </div>

        <div className="px-4 py-2.5 bg-zinc-50 dark:bg-zinc-900/60 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between text-[11px] text-zinc-400">
          <span>Press Enter for quick search</span>
          <span className="font-mono">{shortcutLabel}</span>
        </div>
      </div>
    </div>
  );
}
