"use client";

import React from "react";
import {
  X,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Megaphone,
  Bell,
  FileText,
} from "lucide-react";
import type { HornCategory } from "./CategoryHornIcon";

export interface ArchedNotificationProps {
  id?: number | string;
  category?: HornCategory | string;
  count?: number;
  title?: string;
  message: string;
  authorName?: string;
  createdAt?: string | Date;
  onClose?: () => void;
  onAction?: () => void;
  actionLabel?: string;
  isAcknowledging?: boolean;
  type?: string;
  isModal?: boolean;
  showCloseButton?: boolean;
}

export function getCategoryConfig(category?: string, type?: string) {
  const normCategory = (category || "").toUpperCase();
  const normType = (type || "").toUpperCase();

  if (normCategory === "URGENT" || normType === "LINK_ISSUE") {
    return {
      hornCategory: "URGENT" as HornCategory,
      Icon: AlertTriangle,
      stripeBg: "bg-rose-500",
      iconWrap: "bg-rose-50 text-rose-600 border-rose-200/80 dark:bg-rose-950/60 dark:text-rose-400 dark:border-rose-800/60",
      themeBg: "bg-rose-50/70 dark:bg-rose-950/30",
      themeBorder: "border-rose-200 dark:border-rose-800/60",
      badgeText: "Urgent",
      badgeBg: "bg-rose-100 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300",
      buttonBg: "bg-rose-600 hover:bg-rose-700 text-white",
      subtleBtnBg: "bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200/80 dark:bg-rose-950/60 dark:hover:bg-rose-900/60 dark:text-rose-300 dark:border-rose-800/60",
      accentColor: "#F43F5E",
      defaultTitle: normType === "LINK_ISSUE" ? "Link Issue Alert" : "Urgent Notice",
    };
  }

  if (normCategory === "ANNOUNCEMENT" || normType === "PRODUCT_ADDED") {
    return {
      hornCategory: "ANNOUNCEMENT" as HornCategory,
      Icon: Megaphone,
      stripeBg: "bg-sky-500",
      iconWrap: "bg-sky-50 text-sky-600 border-sky-200/80 dark:bg-sky-950/60 dark:text-sky-400 dark:border-sky-800/60",
      themeBg: "bg-sky-50/70 dark:bg-sky-950/30",
      themeBorder: "border-sky-200 dark:border-sky-800/60",
      badgeText: normType === "PRODUCT_ADDED" ? "Product" : "Announcement",
      badgeBg: "bg-sky-100 text-sky-700 dark:bg-sky-950/80 dark:text-sky-300",
      buttonBg: "bg-[#6D8196] hover:bg-[#5A6D81] text-white",
      subtleBtnBg: "bg-[#6D8196]/10 hover:bg-[#6D8196]/20 text-[#4A5B6E] border-[#6D8196]/25 dark:bg-sky-950/60 dark:hover:bg-sky-900/60 dark:text-sky-300 dark:border-sky-800/60",
      accentColor: "#0EA5E9",
      defaultTitle: normType === "PRODUCT_ADDED" ? "New Product Added" : "Announcement",
    };
  }

  if (normCategory === "SUGGESTION" || normType === "ARTICLE_SUGGESTION") {
    return {
      hornCategory: "SUGGESTION" as HornCategory,
      Icon: FileText,
      stripeBg: "bg-[#6D8196]",
      iconWrap: "bg-slate-100 text-[#6D8196] border-slate-200/80 dark:bg-zinc-800 dark:text-sky-300 dark:border-zinc-700",
      themeBg: "bg-slate-50/80 dark:bg-zinc-800/60",
      themeBorder: "border-slate-200 dark:border-zinc-700",
      badgeText: "Article Update",
      badgeBg: "bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300",
      buttonBg: "bg-[#6D8196] hover:bg-[#5A6D81] text-white",
      subtleBtnBg: "bg-[#6D8196] hover:bg-[#5A6D81] text-white border-transparent",
      accentColor: "#6D8196",
      defaultTitle: normType === "ARTICLE_SUGGESTION" ? "Article Update" : "Team Suggestion",
    };
  }

  if (normCategory === "IMPORTANT" || normType === "APPROVAL_GRANTED") {
    return {
      hornCategory: "IMPORTANT" as HornCategory,
      Icon: CheckCircle2,
      stripeBg: "bg-amber-500",
      iconWrap: "bg-amber-50 text-amber-600 border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-400 dark:border-amber-800/60",
      themeBg: "bg-amber-50/70 dark:bg-amber-950/30",
      themeBorder: "border-amber-200 dark:border-amber-800/60",
      badgeText: normType === "APPROVAL_GRANTED" ? "Approved" : "Important",
      badgeBg: "bg-amber-100 text-amber-700 dark:bg-amber-950/80 dark:text-amber-300",
      buttonBg: "bg-amber-600 hover:bg-amber-700 text-white",
      subtleBtnBg: "bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200/80 dark:bg-amber-950/60 dark:hover:bg-amber-900/60 dark:text-amber-300 dark:border-amber-800/60",
      accentColor: "#F59E0B",
      defaultTitle: normType === "APPROVAL_GRANTED" ? "Approval Granted" : "Important Notice",
    };
  }

  // Default: GENERAL
  return {
    hornCategory: "GENERAL" as HornCategory,
    Icon: Bell,
    stripeBg: "bg-emerald-500",
    iconWrap: "bg-emerald-50 text-emerald-600 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-400 dark:border-emerald-800/60",
    themeBg: "bg-emerald-50/70 dark:bg-emerald-950/30",
    themeBorder: "border-emerald-200 dark:border-emerald-800/60",
    badgeText: "General",
    badgeBg: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300",
    buttonBg: "bg-emerald-600 hover:bg-emerald-700 text-white",
    subtleBtnBg: "bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 dark:text-emerald-300 dark:border-emerald-800/60",
    accentColor: "#10B981",
    defaultTitle: "Notification",
  };
}

function formatBannerDate(createdAt?: string | Date): string {
  if (!createdAt) return "";
  const d = typeof createdAt === "string" ? new Date(createdAt) : createdAt;
  if (isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function ArchedNotificationCard({
  category,
  count = 1,
  title,
  message,
  authorName,
  createdAt,
  onClose,
  onAction,
  actionLabel = "View Details",
  isAcknowledging = false,
  type,
  isModal = false,
  showCloseButton = true,
}: ArchedNotificationProps) {
  const config = getCategoryConfig(category, type);
  const Icon = config.Icon;
  const displayTitle = title || config.defaultTitle;
  const dateLabel = formatBannerDate(createdAt);

  if (isModal) {
    return (
      <div className="relative w-full max-w-[440px] mx-auto select-none">
        <div className="relative bg-white dark:bg-zinc-900 rounded-2xl border border-slate-200/90 dark:border-zinc-800 shadow-2xl overflow-hidden">
          <div className={`h-1 w-full ${config.stripeBg}`} />

          <div className="p-5 sm:p-6 space-y-4">
            {/* Header Row */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`relative w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${config.iconWrap}`}
                >
                  <Icon className="w-5 h-5" />
                  {count > 1 && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center shadow-xs">
                      {count > 99 ? "99+" : count}
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  <span
                    className={`inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md ${config.badgeBg}`}
                  >
                    {config.badgeText}
                  </span>
                  <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight leading-snug mt-1 break-words">
                    {displayTitle}
                  </h2>
                </div>
              </div>

              {showCloseButton && onClose && (
                <button
                  onClick={onClose}
                  className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 flex items-center justify-center transition cursor-pointer shrink-0"
                  title="Dismiss"
                  aria-label="Dismiss notification"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Notice Body */}
            <div
              className={`rounded-xl border ${config.themeBorder} ${config.themeBg} p-3.5 max-h-[240px] overflow-y-auto`}
            >
              <p className="text-xs sm:text-sm text-slate-700 dark:text-zinc-200 leading-relaxed break-words whitespace-pre-wrap">
                {message}
              </p>
            </div>

            {/* Meta + Confirm */}
            {(authorName || dateLabel) && (
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-400 dark:text-zinc-500">
                <span>
                  {authorName ? (
                    <>
                      Posted by <strong className="text-slate-600 dark:text-zinc-300">{authorName}</strong>
                    </>
                  ) : null}
                </span>
                {dateLabel && <span>{dateLabel}</span>}
              </div>
            )}

            {onAction && (
              <button
                onClick={onAction}
                disabled={isAcknowledging}
                className={`w-full py-2.5 px-4 rounded-xl font-bold text-xs sm:text-sm ${config.buttonBg} flex items-center justify-center gap-2 shadow-xs transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed`}
              >
                {isAcknowledging ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 animate-spin" />
                    <span>Processing...</span>
                  </>
                ) : (
                  <>
                    <span>{actionLabel}</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Compact Floating Toast Notification Banner
  return (
    <div className="w-full max-w-[380px] select-none">
      <div className="relative flex bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md rounded-2xl border border-slate-200/90 dark:border-zinc-800 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.16)] dark:shadow-[0_16px_36px_-8px_rgba(0,0,0,0.6)] overflow-hidden">
        {/* Left Accent Strip */}
        <div className={`w-1 shrink-0 ${config.stripeBg}`} />

        <div className="flex-1 min-w-0 p-3.5 space-y-2.5">
          {/* Header Row */}
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`relative w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${config.iconWrap}`}
              >
                <Icon className="w-4 h-4" />
                {count > 1 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-600 text-white text-[9px] font-bold flex items-center justify-center shadow-2xs">
                    {count > 99 ? "99+" : count}
                  </span>
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h3 className="text-xs sm:text-[13px] font-bold text-slate-900 dark:text-zinc-100 leading-tight truncate">
                    {displayTitle}
                  </h3>
                  <span
                    className={`text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md ${config.badgeBg}`}
                  >
                    {config.badgeText}
                  </span>
                </div>
                {dateLabel && (
                  <p className="text-[10px] font-medium text-slate-400 dark:text-zinc-500 mt-0.5">
                    {dateLabel}
                  </p>
                )}
              </div>
            </div>

            {showCloseButton && onClose && (
              <button
                onClick={onClose}
                className="w-6 h-6 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 flex items-center justify-center transition cursor-pointer shrink-0"
                title="Dismiss"
                aria-label="Dismiss notification"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Message */}
          <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed break-words line-clamp-3">
            {message}
          </p>

          {/* Footer Action */}
          {onAction && (
            <div className="pt-2 border-t border-slate-100 dark:border-zinc-800/80 flex items-center justify-end gap-2">
              {showCloseButton && onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-slate-500 hover:text-slate-700 dark:text-zinc-400 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                >
                  Dismiss
                </button>
              )}
              <button
                type="button"
                onClick={onAction}
                disabled={isAcknowledging}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11px] font-bold transition cursor-pointer disabled:opacity-50 ${config.subtleBtnBg}`}
              >
                <span>{isAcknowledging ? "Opening..." : actionLabel}</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
