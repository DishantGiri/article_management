"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  AlertTriangle,
  Bell,
  Check,
  Eye,
  FileText,
  Globe,
  Info,
  Link as LinkIcon,
  Megaphone,
  RotateCcw,
  Send,
  Shield,
  Users,
  X,
} from "lucide-react";
import {
  AUDIENCE_OPTIONS,
  NOTICE_CATEGORIES,
  NOTICE_CATEGORY_ORDER,
  NoticeCategoryType,
  NoticeItem,
  TargetRoleType,
  formatAudienceRecap,
  parseTargetRolesList,
  toggleAudienceRole,
} from "@/lib/noticeBoard";
import NoticeReader from "./NoticeReader";

export interface NoticeDraft {
  title: string;
  content: string;
  category: NoticeCategoryType;
  roles: string[];
}

export interface NoticeComposerModalProps {
  isOpen: boolean;
  editingNotice: NoticeItem | null;
  currentUser: { id?: string; name?: string | null; role?: string | null; image?: string | null };
  onClose: () => void;
  onSuccess: (notice: NoticeItem, isEdit: boolean) => void;
}

function AudienceGlyph({ role, className }: { role: TargetRoleType; className?: string }) {
  switch (role) {
    case "ALL":
      return <Globe className={className} />;
    case "WRITER":
      return <FileText className={className} />;
    case "LINKER":
      return <LinkIcon className={className} />;
    case "TEAM_LEAD":
      return <Users className={className} />;
    case "ADMIN":
      return <Shield className={className} />;
  }
}

function CategoryGlyph({ cat, className }: { cat: NoticeCategoryType; className?: string }) {
  switch (cat) {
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

const DEFAULT_DRAFT: NoticeDraft = {
  title: "",
  content: "",
  category: "GENERAL",
  roles: ["ALL"],
};

export default function NoticeComposerModal({
  isOpen,
  editingNotice,
  currentUser,
  onClose,
  onSuccess,
}: NoticeComposerModalProps) {
  const prefersReducedMotion = useReducedMotion();
  const dialogTitleId = useId();
  const titleInputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // Retain unfinished new-notice draft in memory keyed by userId; cleared on publish, logout, identity change, or explicit discard
  const [retainedDraft, setRetainedDraft] = useState<{
    userId: string | undefined;
    draft: NoticeDraft;
  } | null>(null);

  const [draft, setDraft] = useState<NoticeDraft>(DEFAULT_DRAFT);
  const [hasRetainedDraft, setHasRetainedDraft] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [validationErrors, setValidationErrors] = useState<{
    title?: string;
    content?: string;
    roles?: string;
  }>({});
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth < 580 : false
  );

  // Clear retained draft if identity changes or logs out
  if (retainedDraft && retainedDraft.userId !== currentUser?.id) {
    setRetainedDraft(null);
    setHasRetainedDraft(false);
  }

  // Initialize form state when modal opens or switches target
  const openKey = isOpen ? (editingNotice?.id ?? "__new__") : null;
  const [prevOpenKey, setPrevOpenKey] = useState<string | null>(null);
  if (prevOpenKey !== openKey) {
    setPrevOpenKey(openKey);
    if (openKey !== null) {
      setSubmitError(null);
      setValidationErrors({});
      setIsPreviewOpen(false);
      if (editingNotice) {
        const cat = (editingNotice.category || "GENERAL").toUpperCase() as NoticeCategoryType;
        setDraft({
          title: editingNotice.title,
          content: editingNotice.content,
          category: NOTICE_CATEGORIES[cat] ? cat : "GENERAL",
          roles: parseTargetRolesList(editingNotice.targetRoles),
        });
        setHasRetainedDraft(false);
      } else if (retainedDraft && retainedDraft.userId === currentUser?.id) {
        setDraft(retainedDraft.draft);
        setHasRetainedDraft(
          Boolean(retainedDraft.draft.title.trim() || retainedDraft.draft.content.trim())
        );
      } else {
        setDraft(DEFAULT_DRAFT);
        setHasRetainedDraft(false);
      }
    }
  }

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 580);
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  // Notify global NoticePopupModal when composer is active so drafts are never interrupted
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("notice-composer-state", { detail: { open: isOpen } })
    );
    return () => {
      window.dispatchEvent(
        new CustomEvent("notice-composer-state", { detail: { open: false } })
      );
    };
  }, [isOpen]);

  // Body scroll lock & initial focus when opened
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const raf = requestAnimationFrame(() => {
      titleInputRef.current?.focus({ preventScroll: true });
    });

    return () => {
      cancelAnimationFrame(raf);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  const updateDraft = useCallback(
    (updater: (prev: NoticeDraft) => NoticeDraft) => {
      setDraft((prev) => {
        const next = updater(prev);
        if (!editingNotice) {
          if (
            next.title.trim() ||
            next.content.trim() ||
            next.category !== "GENERAL" ||
            next.roles.join(",") !== "ALL"
          ) {
            setRetainedDraft({ userId: currentUser?.id, draft: next });
          } else {
            setRetainedDraft(null);
          }
        }
        return next;
      });
    },
    [editingNotice, currentUser?.id]
  );

  // Escape handling
  useEffect(() => {
    if (!isOpen || isPreviewOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) {
        e.preventDefault();
        onClose();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isOpen, isPreviewOpen, submitting, onClose]);

  const validate = (): boolean => {
    const errs: { title?: string; content?: string; roles?: string } = {};
    if (!draft.title.trim()) {
      errs.title = "Please enter a notice title.";
    }
    if (!draft.content.trim()) {
      errs.content = "Please enter the notice message.";
    }
    if (draft.roles.length === 0) {
      errs.roles = "Select Everyone or at least one target role.";
    }
    setValidationErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleDiscardDraft = () => {
    setRetainedDraft(null);
    setDraft(DEFAULT_DRAFT);
    setHasRetainedDraft(false);
    setValidationErrors({});
    setSubmitError(null);
    titleInputRef.current?.focus();
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (submitting) return;
    if (!validate()) return;

    setSubmitting(true);
    setSubmitError(null);

    try {
      const targetRolesPayload = draft.roles.includes("ALL") ? "ALL" : draft.roles.join(",");
      const url = editingNotice ? `/api/notices/${editingNotice.id}` : "/api/notices";
      const method = editingNotice ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: draft.title.trim(),
          content: draft.content.trim(),
          category: draft.category,
          targetRoles: targetRolesPayload,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setSubmitError(data.error || "Failed to publish notice. Please try again.");
        setSubmitting(false);
        return;
      }

      if (!editingNotice) {
        setRetainedDraft(null);
        setHasRetainedDraft(false);
        setDraft(DEFAULT_DRAFT);
      }

      setIsPreviewOpen(false);
      onSuccess(data as NoticeItem, Boolean(editingNotice));
    } catch {
      setSubmitError("Network error while saving notice. Your draft is preserved.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenPreview = () => {
    if (!validate()) return;
    setIsPreviewOpen(true);
  };

  const previewNotice: NoticeItem = {
    id: editingNotice?.id || "preview-draft",
    title: draft.title.trim() || "Untitled notice",
    content: draft.content.trim(),
    category: draft.category,
    targetRoles: draft.roles.includes("ALL") ? "ALL" : draft.roles.join(","),
    createdAt: editingNotice?.createdAt || new Date().toISOString(),
    createdBy: {
      id: currentUser?.id || "preview-user",
      name: currentUser?.name || "You",
      role: currentUser?.role || "ADMIN",
      image: currentUser?.image,
    },
    isRead: false,
  };

  const isEveryoneSelected = draft.roles.includes("ALL");
  const audienceRecap = formatAudienceRecap(draft.roles);

  return (
    <>
      <AnimatePresence>
        {isOpen && !isPreviewOpen && (
          <div
            className="fixed inset-0 z-[9990] flex items-end sm:items-center justify-center sm:p-5 overflow-hidden"
            role="presentation"
          >
            {/* Backdrop */}
            <motion.div
              key="composer-backdrop"
              aria-hidden="true"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
              onClick={() => {
                if (!submitting) onClose();
              }}
              className="fixed inset-0 bg-[#0B1120]/55 backdrop-blur-[4px]"
            />

            {/* Dialog */}
            <motion.div
              key="composer-panel"
              ref={panelRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby={dialogTitleId}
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
                duration: prefersReducedMotion ? 0 : isMobile ? 0.3 : 0.28,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="relative z-10 w-full sm:max-w-[650px] max-h-[92dvh] bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-t-[22px] sm:rounded-[22px] shadow-2xl flex flex-col overflow-hidden"
            >
              {/* Fixed Header */}
              <div className="shrink-0 px-5 py-4 sm:px-6 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-[#4655DB] dark:text-indigo-300 flex items-center justify-center shrink-0">
                    <Megaphone className="w-4.5 h-4.5" />
                  </div>
                  <div className="min-w-0">
                    <h2
                      id={dialogTitleId}
                      className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate"
                    >
                      {editingNotice ? "Edit notice" : "Publish notice"}
                    </h2>
                    {hasRetainedDraft && !editingNotice && (
                      <p className="text-[11px] text-[#4655DB] dark:text-indigo-400 font-medium">
                        Draft restored from earlier
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  {hasRetainedDraft && !editingNotice && (
                    <button
                      type="button"
                      onClick={handleDiscardDraft}
                      disabled={submitting}
                      className="min-h-[36px] px-2.5 rounded-lg text-xs font-semibold text-slate-500 hover:text-red-600 hover:bg-red-50 dark:text-slate-400 dark:hover:text-red-400 dark:hover:bg-red-950/40 transition cursor-pointer"
                    >
                      Discard draft
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    disabled={submitting}
                    aria-label="Close composer"
                    className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] -mr-2 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer disabled:opacity-50"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Scrollable Form Body */}
              <form
                id="notice-composer-form"
                onSubmit={handleSubmit}
                className="flex-1 overflow-y-auto px-5 py-5 sm:px-6 space-y-5"
                noValidate
              >
                {/* Notice Title */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="notice-title-input"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Notice title <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="notice-title-input"
                    ref={titleInputRef}
                    type="text"
                    value={draft.title}
                    onChange={(e) => {
                      updateDraft((d) => ({ ...d, title: e.target.value }));
                      if (validationErrors.title) {
                        setValidationErrors((v) => ({ ...v, title: undefined }));
                      }
                    }}
                    placeholder="e.g., Updated editorial checklist for Q1 reviews"
                    className={`w-full min-h-[44px] px-3.5 py-2.5 text-sm rounded-xl border bg-slate-50/70 dark:bg-slate-800/80 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 transition ${
                      validationErrors.title
                        ? "border-red-400 focus:ring-red-500/25"
                        : "border-slate-200 dark:border-slate-700 focus:border-[#4655DB] focus:ring-[#4655DB]/20"
                    }`}
                  />
                  {validationErrors.title && (
                    <p className="text-xs font-medium text-red-600 dark:text-red-400">
                      {validationErrors.title}
                    </p>
                  )}
                </div>

                {/* Message */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="notice-message-input"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Message <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    id="notice-message-input"
                    rows={5}
                    value={draft.content}
                    onChange={(e) => {
                      updateDraft((d) => ({ ...d, content: e.target.value }));
                      if (validationErrors.content) {
                        setValidationErrors((v) => ({ ...v, content: undefined }));
                      }
                    }}
                    placeholder="Write the full announcement. Links (https://...) and paragraph breaks are preserved."
                    className={`w-full px-3.5 py-2.5 text-sm rounded-xl border bg-slate-50/70 dark:bg-slate-800/80 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 leading-relaxed transition ${
                      validationErrors.content
                        ? "border-red-400 focus:ring-red-500/25"
                        : "border-slate-200 dark:border-slate-700 focus:border-[#4655DB] focus:ring-[#4655DB]/20"
                    }`}
                  />
                  {validationErrors.content && (
                    <p className="text-xs font-medium text-red-600 dark:text-red-400">
                      {validationErrors.content}
                    </p>
                  )}
                </div>

                {/* Audience */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Audience <span className="text-red-500">*</span>
                    </span>
                    <span className="text-xs font-medium text-[#4655DB] dark:text-indigo-400">
                      {audienceRecap}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2" role="group" aria-label="Target audience">
                    {AUDIENCE_OPTIONS.map((opt) => {
                      const selected = draft.roles.includes(opt.value);
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => {
                            const next = toggleAudienceRole(draft.roles, opt.value);
                            updateDraft((d) => ({ ...d, roles: next }));
                            if (next.length > 0 && validationErrors.roles) {
                              setValidationErrors((v) => ({ ...v, roles: undefined }));
                            }
                          }}
                          className={`min-h-[44px] sm:min-h-[38px] px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition cursor-pointer ${
                            selected
                              ? "border-[#4655DB] bg-indigo-50/90 text-[#2E3AB8] ring-2 ring-[#4655DB]/20 dark:bg-indigo-950/50 dark:text-indigo-200 dark:border-indigo-500"
                              : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/60"
                          }`}
                        >
                          <AudienceGlyph role={opt.value} className="w-3.5 h-3.5 shrink-0" />
                          <span>{opt.label}</span>
                          {selected && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                        </button>
                      );
                    })}
                  </div>

                  {validationErrors.roles ? (
                    <p className="text-xs font-medium text-red-600 dark:text-red-400">
                      {validationErrors.roles}
                    </p>
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {isEveryoneSelected
                        ? "Broadcast to Everyone - all active team members will receive this notice and be asked to acknowledge."
                        : `Targeted to ${audienceRecap}. Recipients will be asked to acknowledge.`}
                    </p>
                  )}
                </div>

                {/* Category */}
                <div className="space-y-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                    Category
                  </span>
                  <div
                    className="grid grid-cols-2 sm:grid-cols-3 gap-2"
                    role="radiogroup"
                    aria-label="Notice category"
                  >
                    {NOTICE_CATEGORY_ORDER.map((catKey) => {
                      const meta = NOTICE_CATEGORIES[catKey];
                      const selected = draft.category === catKey;
                      return (
                        <button
                          key={catKey}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => updateDraft((d) => ({ ...d, category: catKey }))}
                          className={`min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 transition cursor-pointer ${
                            selected
                              ? meta.selectedCardClass
                              : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/60"
                          }`}
                        >
                          <span className="inline-flex items-center gap-2 truncate">
                            <CategoryGlyph cat={catKey} className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{meta.label}</span>
                          </span>
                          <span
                            aria-hidden="true"
                            className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                              selected
                                ? "bg-current border-transparent"
                                : "border-slate-300 dark:border-slate-600"
                            }`}
                          >
                            {selected && <Check className="w-2.5 h-2.5 text-white dark:text-slate-900 stroke-[3]" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Inline Submit Error */}
                {submitError && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 text-xs sm:text-sm text-red-700 dark:text-red-300 flex items-center justify-between gap-3"
                  >
                    <span>{submitError}</span>
                    <button
                      type="button"
                      onClick={() => handleSubmit()}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold shrink-0 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Retry
                    </button>
                  </div>
                )}
              </form>

              {/* Fixed Footer */}
              <div className="shrink-0 px-5 py-3.5 sm:px-6 sm:py-4 pb-[max(0.875rem,env(safe-area-inset-bottom))] bg-slate-50/90 dark:bg-slate-900/95 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={submitting}
                  className="min-h-[44px] sm:min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 text-sm font-semibold transition cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleOpenPreview}
                  disabled={submitting}
                  className="min-h-[44px] sm:min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 text-sm font-semibold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                >
                  <Eye className="w-4 h-4" />
                  Preview
                </button>
                <button
                  type="submit"
                  form="notice-composer-form"
                  disabled={submitting}
                  className="min-h-[44px] sm:min-h-[40px] px-5 rounded-xl bg-[#4655DB] hover:bg-[#3A48C7] text-white text-sm font-semibold inline-flex items-center gap-2 shadow-xs transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <Send className="w-4 h-4" />
                  {submitting
                    ? "Publishing…"
                    : editingNotice
                      ? "Update notice"
                      : "Publish notice"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Preview Mode via Shared NoticeReader */}
      <NoticeReader
        isOpen={isOpen && isPreviewOpen}
        notice={previewNotice}
        mode="preview"
        allowDismiss={true}
        onClose={() => setIsPreviewOpen(false)}
        onEditPreview={() => setIsPreviewOpen(false)}
        onPublishPreview={() => handleSubmit()}
        isPublishing={submitting}
        publishError={submitError}
      />
    </>
  );
}
