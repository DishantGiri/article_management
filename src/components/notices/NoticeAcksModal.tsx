"use client";

import React, { useEffect, useId } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Users, X } from "lucide-react";
import { NoticeDetail, formatNoticeTime, getInitials } from "@/lib/noticeBoard";

export default function NoticeAcksModal({
  notice,
  onClose,
}: {
  notice: NoticeDetail | null;
  onClose: () => void;
}) {
  const prefersReducedMotion = useReducedMotion();
  const titleId = useId();

  useEffect(() => {
    if (!notice) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [notice, onClose]);

  return (
    <AnimatePresence>
      {notice && (
        <div
          className="fixed inset-0 z-[9992] flex items-end sm:items-center justify-center sm:p-5 overflow-hidden"
          role="presentation"
        >
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#0B1120]/55 backdrop-blur-[4px]"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.99 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 w-full sm:max-w-[500px] max-h-[85dvh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-[22px] sm:rounded-[22px] shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2
                  id={titleId}
                  className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2"
                >
                  <Users className="w-4 h-4 text-[#4655DB]" />
                  <span>Acknowledgments ({notice.acknowledgments?.length || 0})</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  {notice.title}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close acknowledgments"
                className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-2">
              {!notice.acknowledgments || notice.acknowledgments.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
                  No users have acknowledged this notice yet.
                </p>
              ) : (
                notice.acknowledgments.map((ack) => (
                  <div
                    key={ack.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-8 h-8 rounded-full bg-indigo-100 dark:bg-indigo-950/70 text-[#4655DB] dark:text-indigo-300 font-bold text-xs flex items-center justify-center shrink-0">
                        {getInitials(ack.user.name)}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {ack.user.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {ack.user.role}
                        </div>
                      </div>
                    </div>
                    <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 shrink-0">
                      {formatNoticeTime(ack.readAt)}
                    </span>
                  </div>
                ))
              )}
            </div>

            <div className="px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] bg-slate-50 dark:bg-slate-900/95 border-t border-slate-200/80 dark:border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs sm:text-sm font-semibold transition cursor-pointer"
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
