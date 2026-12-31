"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  ExternalLink,
  Info,
  Megaphone,
  RotateCcw,
  Send,
  Edit3,
  X,
  Users,
} from "lucide-react";
import {
  NoticeItem,
  formatAudienceRecap,
  formatNoticeTime,
  getCategoryMeta,
  getInitials,
  parseNoticeParagraphs,
} from "@/lib/noticeBoard";
import { NoticeMegaphoneIllustration } from "./NoticeMegaphoneArt";

export type NoticeReaderMode = "board" | "popup" | "preview";

export interface NoticeReaderProps {
  isOpen: boolean;
  notice: NoticeItem | null;
  mode: NoticeReaderMode;
  allowDismiss?: boolean;
  queuePosition?: number;
  queueTotal?: number;
  onClose?: () => void;
  onAcknowledge?: () => Promise<boolean>;
  onEditPreview?: () => void;
  onPublishPreview?: () => Promise<void>;
  isPublishing?: boolean;
  publishError?: string | null;
}

function CategoryGlyph({ category, className }: { category?: string | null; className?: string }) {
  const norm = (category || "GENERAL").toUpperCase();
  switch (norm) {
    case "URGENT":
      return <AlertTriangle className={className} />;
    case "IMPORTANT":
      return <Bell className={className} />;
    case "ANNOUNCEMENT":
      return <Megaphone className={className} />;
    case "SUGGESTION":
      return <Megaphone className={className} />;
    default:
      return <Info className={className} />;
  }
}

export default function NoticeReader({
  isOpen,
  notice,
  mode,
  allowDismiss = true,
  queuePosition,
  queueTotal,
  onClose,
  onAcknowledge,
  onEditPreview,
  onPublishPreview,
  isPublishing = false,
  publishError = null,
}: NoticeReaderProps) {
  const prefersReducedMotion = useReducedMotion();
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth < 580 : false
  );
  const [ackState, setAckState] = useState<"idle" | "submitting" | "confirmed" | "error">("idle");
  const [ackError, setAckError] = useState<string | null>(null);
  const [prevResetKey, setPrevResetKey] = useState(`${notice?.id ?? ""}:${isOpen}`);

  const resetKey = `${notice?.id ?? ""}:${isOpen}`;
  if (prevResetKey !== resetKey) {
    setPrevResetKey(resetKey);
    setAckState("idle");
    setAckError(null);
  }

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 580);
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  // Body scroll lock & focus management
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusTimer = requestAnimationFrame(() => {
      const container = panelRef.current;
      if (!container) return;
      const focusable = container.querySelector<HTMLElement>(
        'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      if (focusable) {
        focusable.focus({ preventScroll: true });
      } else {
        container.focus({ preventScroll: true });
      }
    });

    return () => {
      cancelAnimationFrame(focusTimer);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, notice?.id]);

  // Keyboard handling: Escape (only when allowDismiss) and Tab focus trap
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (allowDismiss && onClose && ackState !== "submitting") {
          e.preventDefault();
          e.stopPropagation();
          onClose();
        } else {
          // Mandatory popup: prevent Escape from closing or triggering anything else
          e.preventDefault();
        }
        return;
      }

      if (e.key === "Tab" && panelRef.current) {
        const focusables = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);

        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === first || !panelRef.current.contains(document.activeElement)) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (document.activeElement === last || !panelRef.current.contains(document.activeElement)) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown, true);
    return () => document.removeEventListener("keydown", handleKeyDown, true);
  }, [isOpen, allowDismiss, onClose, ackState]);

  const handleAckClick = async () => {
    if (!onAcknowledge || ackState === "submitting" || ackState === "confirmed") return;
    setAckState("submitting");
    setAckError(null);
    try {
      const ok = await onAcknowledge();
      if (ok) {
        setAckState("confirmed");
      } else {
        setAckState("error");
        setAckError("Could not record your acknowledgment. Please try again.");
      }
    } catch {
      setAckState("error");
      setAckError("Network error while confirming. Please retry.");
    }
  };

  const catMeta = getCategoryMeta(notice?.category);
  const audienceRecap = formatAudienceRecap(notice?.targetRoles);
  const paragraphs = parseNoticeParagraphs(notice?.content || "");
  const timeLabel = formatNoticeTime(notice?.createdAt);
  const ackTimeLabel = notice?.readAt ? formatNoticeTime(notice.readAt) : null;

  return (
    <AnimatePresence>
      {isOpen && notice && (
        <div
          className="fixed inset-0 z-[9995] flex items-end sm:items-center justify-center sm:p-5 overflow-hidden"
          role="presentation"
        >
          {/* Backdrop */}
          <motion.div
            key="notice-reader-backdrop"
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
            onClick={() => {
              if (allowDismiss && onClose && ackState !== "submitting") {
                onClose();
              }
            }}
            className="fixed inset-0 bg-[#0B1120]/55 backdrop-blur-[4px]"
          />

          {/* Dialog Panel / Mobile Bottom Sheet */}
          <motion.div
            key={`notice-reader-panel-${notice.id}`}
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : isMobile
                  ? { opacity: 0, y: "100%" }
                  : { opacity: 0, y: 18, scale: 0.97 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : isMobile
                  ? { opacity: 0, y: "100%" }
                  : { opacity: 0, y: 10, scale: 0.99 }
            }
            transition={{
              duration: prefersReducedMotion ? 0 : isMobile ? 0.3 : 0.29,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="relative z-10 w-full sm:max-w-[556px] max-h-[92dvh] bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-t-[22px] sm:rounded-[22px] shadow-2xl flex flex-col overflow-hidden outline-none"
          >
            {/* Category-Tinted Header with Fine Dot Pattern & Animated Megaphone */}
            <div
              className={`relative px-5 pt-5 pb-4 sm:px-6 sm:pt-6 border-b shrink-0 ${catMeta.headerTintClass}`}
              style={{
                backgroundImage: `radial-gradient(${catMeta.dotColor} 1.25px, transparent 1.25px)`,
                backgroundSize: "14px 14px",
              }}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${catMeta.badgeClass}`}
                    >
                      <CategoryGlyph category={notice.category} className="w-3.5 h-3.5 shrink-0" />
                      <span>{catMeta.label}</span>
                    </span>

                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-white/80 dark:bg-slate-900/70 text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700/80">
                      <Users className="w-3 h-3 text-slate-500 dark:text-slate-400 shrink-0" />
                      <span className="truncate max-w-[190px]">{audienceRecap}</span>
                    </span>

                    {mode === "preview" && (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-300/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-700/60">
                        Preview
                      </span>
                    )}

                    {mode === "popup" && queueTotal && queueTotal > 1 && queuePosition && (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-900 text-white dark:bg-white dark:text-slate-900">
                        {queuePosition} of {queueTotal}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-start gap-2 shrink-0">
                  <NoticeMegaphoneIllustration
                    accentHex={catMeta.accentHex}
                    className="w-[68px] h-[56px] sm:w-[78px] sm:h-[64px] -mt-1 -mr-1 select-none pointer-events-none"
                  />
                  {allowDismiss && onClose && (
                    <button
                      type="button"
                      onClick={onClose}
                      aria-label="Close notice"
                      className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] -mr-2 -mt-1 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-slate-800/80 transition cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Scrollable Message Body */}
            <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6 sm:py-6 space-y-4">
              <h2
                id={titleId}
                className="text-[22px] sm:text-[26px] font-bold tracking-tight text-slate-900 dark:text-white leading-[1.25] break-words"
              >
                {notice.title}
              </h2>

              {/* Author & Timestamp */}
              <div className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                {notice.createdBy?.image ? (
                  <img
                    src={notice.createdBy.image}
                    alt=""
                    className="w-7 h-7 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                ) : (
                  <span className="w-7 h-7 rounded-full bg-indigo-100 dark:bg-indigo-950/70 text-[#4655DB] dark:text-indigo-300 font-bold text-[11px] flex items-center justify-center shrink-0">
                    {getInitials(notice.createdBy?.name)}
                  </span>
                )}
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                  <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                    {notice.createdBy?.name || "Team Admin"}
                  </span>
                  {timeLabel && (
                    <>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                        •
                      </span>
                      <span>{timeLabel}</span>
                    </>
                  )}
                </div>
              </div>

              {/* Message Content */}
              <div className="pt-1 space-y-3.5 text-[15px] sm:text-[16px] leading-[1.6] text-slate-700 dark:text-slate-200 break-words">
                {paragraphs.map((segments, pIdx) => (
                  <p key={pIdx} className="whitespace-pre-wrap break-words">
                    {segments.map((seg, sIdx) =>
                      seg.type === "link" ? (
                        <a
                          key={sIdx}
                          href={seg.value}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#4655DB] dark:text-indigo-400 underline underline-offset-2 hover:text-[#3744B8] dark:hover:text-indigo-300 break-all"
                        >
                          <span>{seg.value}</span>
                          <ExternalLink className="w-3.5 h-3.5 shrink-0 inline" />
                        </a>
                      ) : (
                        <React.Fragment key={sIdx}>{seg.value}</React.Fragment>
                      )
                    )}
                  </p>
                ))}
              </div>

              {/* Inline Errors */}
              {(ackError || publishError) && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 text-xs sm:text-sm text-red-700 dark:text-red-300 flex items-center justify-between gap-3"
                >
                  <span>{ackError || publishError}</span>
                  {ackError && (
                    <button
                      type="button"
                      onClick={handleAckClick}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold shrink-0 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Retry
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Sticky Action Footer */}
            <div className="shrink-0 px-5 py-3.5 sm:px-6 sm:py-4 pb-[max(0.875rem,env(safe-area-inset-bottom))] bg-slate-50/90 dark:bg-slate-900/95 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              {mode === "preview" ? (
                <>
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Preview mode - no receipts will be recorded
                  </span>
                  <div className="flex items-center gap-2.5 ml-auto">
                    <button
                      type="button"
                      onClick={onEditPreview}
                      disabled={isPublishing}
                      className="min-h-[44px] sm:min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 text-sm font-semibold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                    >
                      <Edit3 className="w-4 h-4" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={onPublishPreview}
                      disabled={isPublishing}
                      className="min-h-[44px] sm:min-h-[40px] px-5 rounded-xl bg-[#4655DB] hover:bg-[#3A48C7] text-white text-sm font-semibold inline-flex items-center gap-2 shadow-xs transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      <Send className="w-4 h-4" />
                      {isPublishing ? "Publishing…" : "Publish notice"}
                    </button>
                  </div>
                </>
              ) : notice.isRead && ackState !== "confirmed" ? (
                <>
                  <div className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      Acknowledged{ackTimeLabel ? ` on ${ackTimeLabel}` : ""}
                    </span>
                  </div>
                  {onClose && (
                    <button
                      type="button"
                      onClick={onClose}
                      className="min-h-[44px] sm:min-h-[40px] px-5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-sm font-semibold transition cursor-pointer ml-auto"
                    >
                      Close
                    </button>
                  )}
                </>
              ) : (
                <>
                  {mode === "popup" ? (
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Please confirm you have read this notice
                    </span>
                  ) : (
                    allowDismiss &&
                    onClose && (
                      <button
                        type="button"
                        onClick={onClose}
                        disabled={ackState === "submitting"}
                        className="min-h-[44px] sm:min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 text-sm font-semibold transition cursor-pointer disabled:opacity-50"
                      >
                        Close
                      </button>
                    )
                  )}

                  <button
                    type="button"
                    onClick={handleAckClick}
                    disabled={ackState === "submitting" || ackState === "confirmed"}
                    className={`min-h-[44px] sm:min-h-[42px] px-5 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-xs transition cursor-pointer ml-auto disabled:cursor-not-allowed ${
                      ackState === "confirmed"
                        ? "bg-emerald-600 text-white"
                        : "bg-[#4655DB] hover:bg-[#3A48C7] text-white disabled:opacity-65"
                    }`}
                  >
                    {ackState === "confirmed" ? (
                      <motion.span
                        initial={prefersReducedMotion ? false : { scale: 0.6, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ duration: 0.25 }}
                        className="inline-flex items-center gap-2"
                      >
                        <Check className="w-4 h-4 stroke-[2.75]" />
                        <span>Acknowledged</span>
                      </motion.span>
                    ) : ackState === "submitting" ? (
                      <span>Confirming…</span>
                    ) : (
                      <>
                        <Check className="w-4 h-4" />
                        <span>I’ve read this</span>
                      </>
                    )}
                  </button>
                </>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
