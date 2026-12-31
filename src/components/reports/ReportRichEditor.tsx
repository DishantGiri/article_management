"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useReducedMotion } from "motion/react";
import {
  AlertCircle,
  Bold,
  FastForward,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  MoreHorizontal,
  PenLine,
  Pilcrow,
  Quote,
  Redo2,
  RefreshCw,
  Underline,
  Unlink,
  X,
  Undo2,
} from "lucide-react";
import {
  htmlToPlainTextWithLinks,
  sanitizeReportHtml,
  sanitizeSafeUrl,
  segmentGraphemes,
  type CanonicalReportDocument,
} from "@/lib/work-report-builder";

export type ReportEditorStatus =
  | "ready"
  | "fetching"
  | "revealing"
  | "editable"
  | "edited"
  | "empty"
  | "error";

interface ReportRichEditorProps {
  status: ReportEditorStatus;
  scopeKey: string;
  periodLabel: string;
  targetName: string;
  targetRoleLabel: string;
  canonicalDoc: CanonicalReportDocument | null;
  editorHtml: string;
  errorMessage?: string;
  onFinishReveal: () => void;
  onCancelFetch: () => void;
  onGenerate: () => void;
  onHtmlChange: (nextHtml: string) => void;
}

interface RevealUnit {
  blockIndex: number;
  type: "h1" | "h2" | "p" | "li";
  graphemes: string[];
  url?: string | null;
}

export default function ReportRichEditor({
  status,
  scopeKey,
  periodLabel,
  targetName,
  targetRoleLabel,
  canonicalDoc,
  editorHtml,
  errorMessage,
  onFinishReveal,
  onCancelFetch,
  onGenerate,
  onHtmlChange,
}: ReportRichEditorProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const editorRef = useRef<HTMLDivElement>(null);
  const lastMountedScopeRef = useRef<string>("");
  const lastMountedHtmlRef = useRef<string>("");

  const [linkPopoverOpen, setLinkPopoverOpen] = useState(false);
  const [linkUrlInput, setLinkUrlInput] = useState("");
  const [moreOpen, setMoreOpen] = useState(false);
  const [revealedCharCount, setRevealedCharCount] = useState(0);

  // Flatten canonical blocks into grapheme-safe reveal units
  const revealUnits = useMemo<RevealUnit[]>(() => {
    if (!canonicalDoc) return [];
    const units: RevealUnit[] = [];
    canonicalDoc.blocks.forEach((b, idx) => {
      if (b.type === "ul" && b.items) {
        b.items.forEach((item) => {
          const line = item.url ? `${item.text} - ${item.url}` : item.text;
          units.push({
            blockIndex: idx,
            type: "li",
            graphemes: segmentGraphemes(line),
            url: item.url,
          });
        });
      } else if (b.text) {
        units.push({
          blockIndex: idx,
          type: b.type === "h1" || b.type === "h2" ? b.type : "p",
          graphemes: segmentGraphemes(b.text),
        });
      }
    });
    return units;
  }, [canonicalDoc]);

  const totalGraphemes = useMemo(
    () => revealUnits.reduce((sum, u) => sum + u.graphemes.length, 0),
    [revealUnits]
  );

  // Typewriter rAF loop (2.2s - 3.6s total, batches large reports automatically)
  useEffect(() => {
    if (status !== "revealing") return;

    if (prefersReducedMotion || totalGraphemes === 0) {
      onFinishReveal();
      return;
    }

    let rafId = 0;
    let startTs = 0;
    const durationMs = Math.min(3600, Math.max(1800, totalGraphemes * 14));

    const tick = (ts: number) => {
      if (document.hidden) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }
      if (!startTs) startTs = ts;
      const elapsed = ts - startTs;
      const progress = Math.min(1, elapsed / durationMs);
      const nextCount = Math.floor(progress * totalGraphemes);
      setRevealedCharCount(nextCount);

      if (progress >= 1) {
        onFinishReveal();
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [status, prefersReducedMotion, totalGraphemes, onFinishReveal]);

  // Mount sanitized HTML into contentEditable ONLY when entering editable/edited for a new document
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (status !== "editable" && status !== "edited") return;

    const clean = sanitizeReportHtml(editorHtml);
    const shouldSyncDom =
      lastMountedScopeRef.current !== scopeKey ||
      (status === "editable" && lastMountedHtmlRef.current !== clean);

    if (shouldSyncDom && el.innerHTML !== clean) {
      el.innerHTML = clean;
    }
    lastMountedScopeRef.current = scopeKey;
    lastMountedHtmlRef.current = clean;
  }, [status, scopeKey, editorHtml]);

  const isEditingEnabled = status === "editable" || status === "edited";

  const wordCount = useMemo(() => {
    const plain = htmlToPlainTextWithLinks(editorHtml);
    if (!plain) return 0;
    return plain.split(/\s+/).filter(Boolean).length;
  }, [editorHtml]);

  const execFormat = useCallback(
    (command: string, value?: string) => {
      if (!isEditingEnabled) return;
      editorRef.current?.focus();
      document.execCommand(command, false, value);
      if (editorRef.current) {
        const clean = sanitizeReportHtml(editorRef.current.innerHTML);
        lastMountedHtmlRef.current = clean;
        onHtmlChange(clean);
      }
    },
    [isEditingEnabled, onHtmlChange]
  );

  const handleApplyLink = () => {
    const safe = sanitizeSafeUrl(linkUrlInput);
    if (!safe) {
      return;
    }
    execFormat("createLink", safe);
    setLinkUrlInput("");
    setLinkPopoverOpen(false);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    if (!isEditingEnabled) {
      e.preventDefault();
      return;
    }
    const html = e.clipboardData.getData("text/html");
    if (html) {
      e.preventDefault();
      const safe = sanitizeReportHtml(html);
      document.execCommand("insertHTML", false, safe);
      if (editorRef.current) {
        const clean = sanitizeReportHtml(editorRef.current.innerHTML);
        lastMountedHtmlRef.current = clean;
        onHtmlChange(clean);
      }
    }
  };

  const statusBadge = (() => {
    switch (status) {
      case "fetching":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
            <RefreshCw className="w-3 h-3 animate-spin" />
            Generating...
          </span>
        );
      case "revealing":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
            <PenLine className="w-3 h-3" />
            Writing...
          </span>
        );
      case "edited":
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60">
            Edited
          </span>
        );
      case "editable":
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60">
            Ready to edit
          </span>
        );
      case "empty":
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
            No entries
          </span>
        );
      case "error":
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300">
            Error
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
            Ready
          </span>
        );
    }
  })();

  // Screen-reader polite announcement
  const srAnnouncement =
    status === "fetching" || status === "revealing"
      ? "Generating report"
      : status === "editable"
        ? "Report ready to edit"
        : "";

  return (
    <section
      aria-label="Work report editor"
      className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-2xs overflow-hidden"
    >
      <div className="sr-only" aria-live="polite">
        {srAnnouncement}
      </div>

      {/* Editor Header Bar */}
      <div className="px-4 sm:px-6 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
            {targetName} ({targetRoleLabel})
          </span>
          <span className="text-slate-300 dark:text-slate-700">·</span>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {periodLabel}
          </span>
          {statusBadge}
        </div>

        <div className="flex items-center gap-2">
          {status === "revealing" && (
            <button
              type="button"
              onClick={onFinishReveal}
              className="min-h-[36px] px-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FastForward className="w-3.5 h-3.5" />
              Skip animation
            </button>
          )}
          {status === "fetching" && (
            <button
              type="button"
              onClick={onCancelFetch}
              className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Cancel
            </button>
          )}
          {isEditingEnabled && (
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
              {wordCount} {wordCount === 1 ? "word" : "words"}
            </span>
          )}
        </div>
      </div>

      {/* CMS Formatting Toolbar (Stable footprint) */}
      <div
        role="toolbar"
        aria-label="Report formatting controls"
        className="px-3 sm:px-6 py-2 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-1 bg-white dark:bg-slate-900"
      >
        <button
          type="button"
          disabled={!isEditingEnabled}
          onClick={() => execFormat("formatBlock", "p")}
          title="Paragraph"
          aria-label="Paragraph"
          className="min-w-[40px] min-h-[40px] sm:min-w-[32px] sm:min-h-[32px] rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-default"
        >
          <Pilcrow className="w-4 h-4" />
        </button>

        <button
          type="button"
          disabled={!isEditingEnabled}
          onClick={() => execFormat("bold")}
          title="Bold"
          aria-label="Bold"
          className="min-w-[40px] min-h-[40px] sm:min-w-[32px] sm:min-h-[32px] rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-default"
        >
          <Bold className="w-4 h-4" />
        </button>

        <button
          type="button"
          disabled={!isEditingEnabled}
          onClick={() => execFormat("italic")}
          title="Italic"
          aria-label="Italic"
          className="min-w-[40px] min-h-[40px] sm:min-w-[32px] sm:min-h-[32px] rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-default"
        >
          <Italic className="w-4 h-4" />
        </button>

        <button
          type="button"
          disabled={!isEditingEnabled}
          onClick={() => execFormat("underline")}
          title="Underline"
          aria-label="Underline"
          className="min-w-[40px] min-h-[40px] sm:min-w-[32px] sm:min-h-[32px] rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-default"
        >
          <Underline className="w-4 h-4" />
        </button>

        <span className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-1" />

        <button
          type="button"
          disabled={!isEditingEnabled}
          onClick={() => execFormat("insertUnorderedList")}
          title="Bullet list"
          aria-label="Bullet list"
          className="min-w-[40px] min-h-[40px] sm:min-w-[32px] sm:min-h-[32px] rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-default"
        >
          <List className="w-4 h-4" />
        </button>

        <button
          type="button"
          disabled={!isEditingEnabled}
          onClick={() => execFormat("insertOrderedList")}
          title="Numbered list"
          aria-label="Numbered list"
          className="min-w-[40px] min-h-[40px] sm:min-w-[32px] sm:min-h-[32px] rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-default"
        >
          <ListOrdered className="w-4 h-4" />
        </button>

        {/* Secondary commands visible on sm+ */}
        <div className="hidden sm:flex items-center gap-1">
          <button
            type="button"
            disabled={!isEditingEnabled}
            onClick={() => execFormat("formatBlock", "h2")}
            title="Heading 2"
            aria-label="Heading 2"
            className="min-w-[32px] min-h-[32px] rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-default"
          >
            <Heading2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={!isEditingEnabled}
            onClick={() => execFormat("formatBlock", "h3")}
            title="Heading 3"
            aria-label="Heading 3"
            className="min-w-[32px] min-h-[32px] rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-default"
          >
            <Heading3 className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={!isEditingEnabled}
            onClick={() => execFormat("formatBlock", "blockquote")}
            title="Quote"
            aria-label="Quote"
            className="min-w-[32px] min-h-[32px] rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-default"
          >
            <Quote className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={!isEditingEnabled}
            onClick={() => setLinkPopoverOpen((v) => !v)}
            title="Add or edit link"
            aria-label="Add or edit link"
            className="min-w-[32px] min-h-[32px] rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-default"
          >
            <Link2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={!isEditingEnabled}
            onClick={() => execFormat("unlink")}
            title="Remove link"
            aria-label="Remove link"
            className="min-w-[32px] min-h-[32px] rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-default"
          >
            <Unlink className="w-4 h-4" />
          </button>
        </div>

        <span className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-1" />

        <button
          type="button"
          disabled={!isEditingEnabled}
          onClick={() => execFormat("undo")}
          title="Undo"
          aria-label="Undo"
          className="min-w-[40px] min-h-[40px] sm:min-w-[32px] sm:min-h-[32px] rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-default"
        >
          <Undo2 className="w-4 h-4" />
        </button>

        <button
          type="button"
          disabled={!isEditingEnabled}
          onClick={() => execFormat("redo")}
          title="Redo"
          aria-label="Redo"
          className="min-w-[40px] min-h-[40px] sm:min-w-[32px] sm:min-h-[32px] rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-default"
        >
          <Redo2 className="w-4 h-4" />
        </button>

        {/* Mobile More Menu */}
        <div className="relative sm:hidden ml-auto">
          <button
            type="button"
            disabled={!isEditingEnabled}
            onClick={() => setMoreOpen((v) => !v)}
            aria-label="More formatting options"
            aria-expanded={moreOpen}
            className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
          {moreOpen && isEditingEnabled && (
            <div className="absolute right-0 mt-1 z-30 w-44 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg p-1.5 space-y-1 text-xs">
              <button
                type="button"
                onClick={() => { execFormat("formatBlock", "h2"); setMoreOpen(false); }}
                className="w-full px-3 py-2 text-left rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2"
              >
                <Heading2 className="w-3.5 h-3.5" /> Heading 2
              </button>
              <button
                type="button"
                onClick={() => { execFormat("formatBlock", "blockquote"); setMoreOpen(false); }}
                className="w-full px-3 py-2 text-left rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2"
              >
                <Quote className="w-3.5 h-3.5" /> Quote
              </button>
              <button
                type="button"
                onClick={() => { setLinkPopoverOpen(true); setMoreOpen(false); }}
                className="w-full px-3 py-2 text-left rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2"
              >
                <Link2 className="w-3.5 h-3.5" /> Add link
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Inline Link Input Bar */}
      {linkPopoverOpen && isEditingEnabled && (
        <div className="px-4 sm:px-6 py-2.5 bg-indigo-50/70 dark:bg-indigo-950/30 border-b border-indigo-100 dark:border-indigo-900/50 flex flex-wrap items-center gap-2">
          <input
            type="url"
            value={linkUrlInput}
            onChange={(e) => setLinkUrlInput(e.target.value)}
            placeholder="https://example.com/article"
            aria-label="Link URL"
            className="flex-1 min-w-[200px] h-9 px-3 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button
            type="button"
            onClick={handleApplyLink}
            className="h-9 px-3 rounded-lg bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
          >
            Apply link
          </button>
          <button
            type="button"
            onClick={() => setLinkPopoverOpen(false)}
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Document Body */}
      <div className="p-5 sm:p-8 min-h-[300px]">
        {status === "ready" ? (
          <div className="max-w-[78ch] mx-auto py-10 text-center space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200/70 dark:border-indigo-800/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto">
              <PenLine className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Ready to generate your work report
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Select a period and click <strong>Generate report</strong> to assemble verified work logs for{" "}
              <strong>{targetName}</strong> ({periodLabel}).
            </p>
            <button
              type="button"
              onClick={onGenerate}
              className="min-h-[42px] px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-2 shadow-xs transition cursor-pointer"
            >
              <PenLine className="w-4 h-4" />
              Generate report
            </button>
          </div>
        ) : status === "fetching" ? (
          <div className="max-w-[78ch] mx-auto py-12 text-center space-y-3">
            <RefreshCw className="w-7 h-7 text-indigo-600 animate-spin mx-auto" />
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              Gathering verified work records...
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Fetching entries for {targetName} ({periodLabel})
            </p>
          </div>
        ) : status === "error" ? (
          <div className="max-w-[78ch] mx-auto py-10 text-center space-y-3">
            <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Unable to generate report
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {errorMessage || "A network or permission error occurred."}
            </p>
            <button
              type="button"
              onClick={onGenerate}
              className="min-h-[40px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry
            </button>
          </div>
        ) : status === "revealing" ? (
          /* Lightweight Typewriter Preview (hidden from AT; click finishes reveal) */
          <div
            aria-hidden="true"
            onClick={onFinishReveal}
            title="Click to finish reveal and edit"
            className="max-w-[78ch] mx-auto space-y-3 text-sm leading-relaxed text-slate-800 dark:text-slate-200 cursor-pointer select-none break-words [overflow-wrap:anywhere]"
          >
            {(() => {
              let remaining = revealedCharCount;
              return revealUnits.map((unit, idx) => {
                if (remaining <= 0) return null;
                const take = Math.min(remaining, unit.graphemes.length);
                remaining -= take;
                const slice = unit.graphemes.slice(0, take).join("");
                const showCursor = remaining === 0 && revealedCharCount < totalGraphemes;

                if (unit.type === "h1") {
                  return (
                    <h1 key={idx} className="text-xl font-bold text-slate-900 dark:text-white">
                      {slice}
                      {showCursor && (
                        <span className="inline-block w-[2px] h-[1.1em] bg-indigo-600 ml-0.5 align-text-bottom animate-pulse" />
                      )}
                    </h1>
                  );
                }
                if (unit.type === "h2") {
                  return (
                    <h2 key={idx} className="text-base font-bold text-slate-900 dark:text-white pt-2">
                      {slice}
                      {showCursor && (
                        <span className="inline-block w-[2px] h-[1.1em] bg-indigo-600 ml-0.5 align-text-bottom animate-pulse" />
                      )}
                    </h2>
                  );
                }
                if (unit.type === "li") {
                  return (
                    <div key={idx} className="pl-4 flex items-start gap-2 text-sm">
                      <span className="text-indigo-500 mt-1">•</span>
                      <span>
                        {slice}
                        {showCursor && (
                          <span className="inline-block w-[2px] h-[1.1em] bg-indigo-600 ml-0.5 align-text-bottom animate-pulse" />
                        )}
                      </span>
                    </div>
                  );
                }
                return (
                  <p key={idx}>
                    {slice}
                    {showCursor && (
                      <span className="inline-block w-[2px] h-[1.1em] bg-indigo-600 ml-0.5 align-text-bottom animate-pulse" />
                    )}
                  </p>
                );
              });
            })()}
          </div>
        ) : (
          /* Editable CMS Rich-Text Surface */
          <div
            ref={editorRef}
            contentEditable={isEditingEnabled}
            suppressContentEditableWarning
            onPaste={handlePaste}
            onInput={(e) => {
              const clean = sanitizeReportHtml(e.currentTarget.innerHTML);
              lastMountedHtmlRef.current = clean;
              onHtmlChange(clean);
            }}
            aria-label="Work report rich text editor"
            className="max-w-[78ch] mx-auto min-h-[260px] focus:outline-none text-sm leading-relaxed text-slate-800 dark:text-slate-100 break-words [overflow-wrap:anywhere] [&_h1]:text-xl [&_h1]:font-bold [&_h1]:mb-2 [&_h2]:text-base [&_h2]:font-bold [&_h2]:mt-5 [&_h2]:mb-2 [&_h3]:text-sm [&_h3]:font-bold [&_h3]:mt-4 [&_p]:mb-2.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:mb-3 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:mb-3 [&_li]:mb-1 [&_blockquote]:border-l-2 [&_blockquote]:border-indigo-400 [&_blockquote]:pl-3 [&_blockquote]:italic [&_a]:text-indigo-600 dark:[&_a]:text-indigo-400 [&_a]:underline"
          />
        )}
      </div>
    </section>
  );
}
