/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSession } from "next-auth/react";
import { useSearchParams } from "next/navigation";
import {
  Calendar as CalendarIcon,
  Check,
  Copy,
  Download,
  FileText,
  PenLine,
} from "lucide-react";
import { toast } from "react-hot-toast";
import CustomSelect from "@/components/CustomSelect";
import DateRangePicker from "@/components/DateRangePicker";
import ConfirmDialog from "@/components/ConfirmDialog";
import ReportRichEditor, {
  type ReportEditorStatus,
} from "@/components/reports/ReportRichEditor";
import WorkReportDashboard from "@/components/reports/WorkReportDashboard";
import {
  buildCanonicalReportDocument,
  buildReportScopeKey,
  buildVerifiedWorkCsv,
  computePresetRangeNpt,
  formatNptYMD,
  formatPeriodLabel,
  htmlToPlainTextWithLinks,
  type CanonicalReportDocument,
  type ReportPreset,
} from "@/lib/work-report-builder";

interface StoredScopeDraft {
  reportPayload: any;
  canonicalDoc: CanonicalReportDocument;
  editedHtml: string;
  isEdited: boolean;
}

function ReportsPageContent() {
  const { data: session } = useSession();
  const searchParams = useSearchParams();

  const viewerId = String(session?.user?.id || "");
  const viewerRole = String(session?.user?.role || "WRITER").toUpperCase();
  const viewerName = session?.user?.name || "User";
  const canInspectOthers =
    viewerRole === "SUPER_ADMIN" || viewerRole === "ADMIN";

  // Initial state: Today selected (or valid authorized deep-link)
  const initialRange = useMemo(() => {
    const paramStart = searchParams.get("startDate") || "";
    const paramEnd = searchParams.get("endDate") || "";
    if (paramStart || paramEnd) {
      return {
        preset: "custom" as ReportPreset,
        startDate: paramStart,
        endDate: paramEnd,
      };
    }
    const todayRange = computePresetRangeNpt("today");
    return {
      preset: "today" as ReportPreset,
      startDate: todayRange.startDate,
      endDate: todayRange.endDate,
    };
  }, [searchParams]);

  const [preset, setPreset] = useState<ReportPreset>(initialRange.preset);
  const [startDate, setStartDate] = useState<string>(initialRange.startDate);
  const [endDate, setEndDate] = useState<string>(initialRange.endDate);
  const [customDraftStart, setCustomDraftStart] = useState<string>(
    initialRange.startDate
  );
  const [customDraftEnd, setCustomDraftEnd] = useState<string>(
    initialRange.endDate
  );
  const [showCustomRow, setShowCustomRow] = useState(
    initialRange.preset === "custom"
  );

  const deepUser = searchParams.get("userId");
  const [selectedUserIdOverride, setSelectedUserIdOverride] = useState<string>("");
  const selectedUserId =
    selectedUserIdOverride || (canInspectOthers && deepUser ? deepUser : viewerId);

  const [selectableUsers, setSelectableUsers] = useState<
    Array<{ id: string; name: string; role?: string | null }>
  >([]);

  // Activity dashboard collapsed by default
  const [dashboardOpen, setDashboardOpen] = useState(false);

  // Per-tab in-memory drafts keyed by full scopeKey
  const draftsRef = useRef<Map<string, StoredScopeDraft>>(new Map());
  const activeRequestIdRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  const [editorStatus, setEditorStatus] = useState<ReportEditorStatus>("ready");
  const [reportPayload, setReportPayload] = useState<any>(null);
  const [canonicalDoc, setCanonicalDoc] =
    useState<CanonicalReportDocument | null>(null);
  const [editorHtml, setEditorHtml] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [copied, setCopied] = useState(false);
  const [confirmReplaceOpen, setConfirmReplaceOpen] = useState(false);

  // Load inspectable user list for Admins only (lightweight directory lookup, no auto report generation)
  useEffect(() => {
    if (!canInspectOthers || !viewerId) return;
    let active = true;
    fetch("/api/users", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        if (!active || !Array.isArray(data)) return;
        setSelectableUsers(
          data
            .filter((u: any) => !u.hasLeftCompany)
            .map((u: any) => ({
              id: String(u.id),
              name: u.name,
              role: u.role,
            }))
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [canInspectOthers, viewerId]);

  // Clear in-tab drafts on sign-out
  useEffect(() => {
    if (!viewerId) {
      draftsRef.current.clear();
    }
  }, [viewerId]);

  // Day-rollover check for "Today" preset without relabeling existing edited drafts
  useEffect(() => {
    const interval = window.setInterval(() => {
      if (preset !== "today") return;
      const latestToday = formatNptYMD(new Date());
      if (startDate !== latestToday || endDate !== latestToday) {
        setStartDate(latestToday);
        setEndDate(latestToday);
      }
    }, 60_000);
    return () => window.clearInterval(interval);
  }, [preset, startDate, endDate]);

  const effectiveTargetUser = useMemo(() => {
    if (!canInspectOthers || !selectedUserId || selectedUserId === viewerId) {
      return { id: viewerId, name: viewerName, role: viewerRole };
    }
    const found = selectableUsers.find(
      (u) => String(u.id) === String(selectedUserId)
    );
    return found
      ? { id: found.id, name: found.name, role: found.role || "WRITER" }
      : { id: viewerId, name: viewerName, role: viewerRole };
  }, [canInspectOthers, selectedUserId, viewerId, viewerName, viewerRole, selectableUsers]);

  const scopeKey = useMemo(
    () =>
      buildReportScopeKey({
        viewerId,
        targetUserId: effectiveTargetUser.id,
        targetRole: effectiveTargetUser.role || "WRITER",
        preset,
        startDate,
        endDate,
        timezone: "Asia/Kathmandu",
      }),
    [viewerId, effectiveTargetUser, preset, startDate, endDate]
  );

  const periodLabel = useMemo(
    () => formatPeriodLabel(startDate, endDate),
    [startDate, endDate]
  );

  // Warn before reload/navigation when any edited draft exists in tab memory
  const hasAnyUnsavedEdit = editorStatus === "edited";
  useEffect(() => {
    if (!hasAnyUnsavedEdit) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [hasAnyUnsavedEdit]);

  // Restore existing draft or reset to ready when scope changes (never auto-generate, never replay typing)
  useEffect(() => {
    abortControllerRef.current?.abort();
    const existing = draftsRef.current.get(scopeKey);
    if (existing) {
      setReportPayload(existing.reportPayload);
      setCanonicalDoc(existing.canonicalDoc);
      setEditorHtml(existing.editedHtml);
      setEditorStatus(existing.isEdited ? "edited" : "editable");
      setErrorMessage("");
    } else {
      setReportPayload(null);
      setCanonicalDoc(null);
      setEditorHtml("");
      setErrorMessage("");
      setEditorStatus("ready");
    }
  }, [scopeKey]);

  const handleSelectPreset = (nextPreset: Exclude<ReportPreset, "custom">) => {
    const range = computePresetRangeNpt(nextPreset);
    setPreset(nextPreset);
    setStartDate(range.startDate);
    setEndDate(range.endDate);
    setShowCustomRow(false);
  };

  const handleOpenCustom = () => {
    setCustomDraftStart(startDate || formatNptYMD());
    setCustomDraftEnd(endDate || formatNptYMD());
    setShowCustomRow(true);
  };

  const handleApplyCustom = () => {
    const todayStr = formatNptYMD();
    let s = customDraftStart || todayStr;
    let e = customDraftEnd || s;
    if (s > todayStr) s = todayStr;
    if (e > todayStr) e = todayStr;
    if (s > e) {
      toast.error("Start date cannot be after end date");
      return;
    }
    setPreset("custom");
    setStartDate(s);
    setEndDate(e);
    setShowCustomRow(false);
  };

  const executeGenerate = useCallback(async () => {
    if (!viewerId) return;
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const reqId = ++activeRequestIdRef.current;
    const targetScopeKey = scopeKey;

    setEditorStatus("fetching");
    setErrorMessage("");

    try {
      const params = new URLSearchParams();
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);
      if (canInspectOthers && effectiveTargetUser.id) {
        params.set("userId", effectiveTargetUser.id);
      } else if (typeof window !== "undefined") {
        const activeRole = window.localStorage.getItem("active_workspace_role");
        if (activeRole) params.set("role", activeRole);
      }

      const res = await fetch(`/api/reports?${params.toString()}`, {
        signal: controller.signal,
        cache: "no-store",
      });
      const data = await res.json();

      if (controller.signal.aborted || activeRequestIdRef.current !== reqId) {
        return;
      }

      if (!res.ok || data.error) {
        throw new Error(data.error || "Failed to generate report");
      }

      const doc = buildCanonicalReportDocument(data, startDate, endDate);
      draftsRef.current.set(targetScopeKey, {
        reportPayload: data,
        canonicalDoc: doc,
        editedHtml: doc.html,
        isEdited: false,
      });

      setReportPayload(data);
      setCanonicalDoc(doc);
      setEditorHtml(doc.html);
      setEditorStatus(doc.isEmpty ? "empty" : "revealing");
    } catch (err: any) {
      if (err?.name === "AbortError" || activeRequestIdRef.current !== reqId) {
        return;
      }
      setErrorMessage(err?.message || "Failed to generate report");
      // Preserve existing recoverable draft if one existed, otherwise show error state
      if (!canonicalDoc) {
        setEditorStatus("error");
      } else {
        setEditorStatus(
          draftsRef.current.get(targetScopeKey)?.isEdited ? "edited" : "editable"
        );
        toast.error(err?.message || "Regeneration failed; kept your existing draft");
      }
    }
  }, [
    viewerId,
    scopeKey,
    startDate,
    endDate,
    canInspectOthers,
    effectiveTargetUser.id,
    canonicalDoc,
  ]);

  const handleRequestGenerate = () => {
    if (editorStatus === "fetching") return;
    if (editorStatus === "edited") {
      setConfirmReplaceOpen(true);
      return;
    }
    executeGenerate();
  };

  const handleCancelFetch = () => {
    abortControllerRef.current?.abort();
    const existing = draftsRef.current.get(scopeKey);
    if (existing) {
      setEditorStatus(existing.isEdited ? "edited" : "editable");
    } else {
      setEditorStatus("ready");
    }
  };

  const handleFinishReveal = useCallback(() => {
    setEditorStatus((prev) => (prev === "revealing" ? "editable" : prev));
  }, []);

  const handleEditorHtmlChange = useCallback(
    (nextHtml: string) => {
      setEditorHtml(nextHtml);
      setEditorStatus("edited");
      const existing = draftsRef.current.get(scopeKey);
      if (existing) {
        draftsRef.current.set(scopeKey, {
          ...existing,
          editedHtml: nextHtml,
          isEdited: true,
        });
      }
    },
    [scopeKey]
  );

  const handleCopyReport = async () => {
    if (editorStatus !== "editable" && editorStatus !== "edited") return;
    const plain = htmlToPlainTextWithLinks(editorHtml);
    if (!plain) return;

    try {
      if (
        typeof ClipboardItem !== "undefined" &&
        navigator.clipboard?.write
      ) {
        const htmlBlob = new Blob([editorHtml], { type: "text/html" });
        const textBlob = new Blob([plain], { type: "text/plain" });
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/html": htmlBlob,
            "text/plain": textBlob,
          }),
        ]);
      } else {
        await navigator.clipboard.writeText(plain);
      }
      setCopied(true);
      toast.success("Work report copied to clipboard!");
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error("Unable to access clipboard. Please copy manually.");
    }
  };

  const handleExportCSV = () => {
    if (!reportPayload) return;
    const { csvContent, filename } = buildVerifiedWorkCsv(reportPayload);
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success("Verified CSV exported!");
  };

  const canCopy = editorStatus === "editable" || editorStatus === "edited";
  const canExportCsv = Boolean(reportPayload) && editorStatus !== "fetching";

  return (
    <div className="p-3 sm:p-6 lg:p-8 max-w-[1600px] mx-auto min-h-screen bg-[#F5F7FA] dark:bg-slate-950 text-slate-900 dark:text-slate-100 space-y-4 sm:space-y-5 pb-24 sm:pb-10">
      {/* ─── 1. COMPACT HEADER ──────────────────────────────────────── */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200/80 dark:border-indigo-800/60 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Work report
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200">
                {effectiveTargetUser.name} ·{" "}
                {(effectiveTargetUser.role || "WRITER").replace(/_/g, " ")}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Generate, edit and copy your work summary · Drafts stay in tab memory until reload
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            disabled={!canCopy}
            onClick={handleCopyReport}
            title="Copy current edited report with links"
            className="min-h-[42px] sm:min-h-[38px] px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45 inline-flex items-center justify-center gap-2 transition cursor-pointer disabled:cursor-not-allowed"
          >
            {copied ? (
              <Check className="w-4 h-4 text-emerald-600" />
            ) : (
              <Copy className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            )}
            <span>{copied ? "Copied!" : "Copy report"}</span>
          </button>

          <button
            type="button"
            disabled={!canExportCsv}
            onClick={handleExportCSV}
            title="Export verified work-log CSV (narrative edits do not alter source records or CSV)"
            className="min-h-[42px] sm:min-h-[38px] px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45 inline-flex items-center justify-center gap-2 transition cursor-pointer disabled:cursor-not-allowed"
          >
            <Download className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>Export CSV</span>
          </button>
        </div>
      </header>

      {/* ─── 2. COMPACT FILTER BAR ─────────────────────────────────── */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-3.5 sm:p-4 shadow-2xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Period Presets (3x2 grid on narrow phones, inline on sm+) */}
          <div className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-1.5">
            {(
              [
                { id: "today", label: "Today" },
                { id: "yesterday", label: "Yesterday" },
                { id: "this_week", label: "This week" },
                { id: "this_month", label: "This month" },
                { id: "all", label: "All time" },
              ] as const
            ).map((p) => {
              const active = preset === p.id && !showCustomRow;
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleSelectPreset(p.id)}
                  className={`min-h-[40px] sm:min-h-[34px] px-3 rounded-xl text-xs font-semibold transition cursor-pointer ${
                    active
                      ? "bg-indigo-600 text-white shadow-2xs"
                      : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
            <button
              type="button"
              aria-pressed={preset === "custom" || showCustomRow}
              onClick={handleOpenCustom}
              className={`min-h-[40px] sm:min-h-[34px] px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                preset === "custom" || showCustomRow
                  ? "bg-indigo-600 text-white shadow-2xs"
                  : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
              }`}
            >
              <CalendarIcon className="w-3.5 h-3.5" />
              <span>Custom</span>
            </button>
          </div>

          {/* Inspect User + Generate Report */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 w-full lg:w-auto">
            {canInspectOthers && selectableUsers.length > 0 && (
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  Inspect User:
                </span>
                <CustomSelect
                  value={selectedUserId}
                  onChange={(val) => setSelectedUserIdOverride(val)}
                  options={selectableUsers.map((u) => ({
                    value: String(u.id),
                    label: `${u.name} (${(u.role || "NO ROLE").replace(/_/g, " ")})`,
                  }))}
                  searchable={selectableUsers.length > 6}
                  searchPlaceholder="Search user..."
                  className="flex-1 sm:w-56"
                  portal={true}
                />
              </div>
            )}

            <button
              type="button"
              disabled={editorStatus === "fetching"}
              onClick={handleRequestGenerate}
              className="min-h-[44px] sm:min-h-[38px] w-full sm:w-auto px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-55 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 shadow-xs transition cursor-pointer"
            >
              <PenLine className="w-4 h-4" />
              <span>
                {editorStatus === "fetching" ? "Generating..." : "Generate report"}
              </span>
            </button>
          </div>
        </div>

        {/* Custom Date Range Row (only shown when Custom is open) */}
        {showCustomRow && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Custom range (NPT):
              </span>
              <DateRangePicker
                startDate={customDraftStart}
                endDate={customDraftEnd}
                onChange={(s, e) => {
                  const todayStr = formatNptYMD();
                  setCustomDraftStart(s && s > todayStr ? todayStr : s);
                  setCustomDraftEnd(e && e > todayStr ? todayStr : e);
                }}
                placeholder="Select start & end dates"
                disableFutureDates={true}
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCustomRow(false)}
                className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApplyCustom}
                className="min-h-[36px] px-3.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
              >
                Apply
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ─── 3. COLLAPSED ACTIVITY DASHBOARD DISCLOSURE ─────────────── */}
      <WorkReportDashboard
        key={scopeKey}
        reportData={reportPayload}
        periodLabel={periodLabel}
        isOpen={dashboardOpen}
        onToggleOpen={() => setDashboardOpen((v) => !v)}
        scopeKey={scopeKey}
      />

      {/* ─── 4. WIDE REPORT EDITOR CARD ─────────────────────────────── */}
      <ReportRichEditor
        status={editorStatus}
        scopeKey={scopeKey}
        periodLabel={periodLabel}
        targetName={effectiveTargetUser.name}
        targetRoleLabel={(effectiveTargetUser.role || "WRITER").replace(/_/g, " ")}
        canonicalDoc={canonicalDoc}
        editorHtml={editorHtml}
        errorMessage={errorMessage}
        onFinishReveal={handleFinishReveal}
        onCancelFetch={handleCancelFetch}
        onGenerate={handleRequestGenerate}
        onHtmlChange={handleEditorHtmlChange}
      />

      {/* Confirm Replace Edited Draft */}
      <ConfirmDialog
        isOpen={confirmReplaceOpen}
        title="Replace unsaved report edits?"
        message="You have edited this report draft. Regenerating will replace your current edited text with freshly fetched verified records."
        confirmLabel="Replace draft"
        cancelLabel="Keep editing"
        variant="warning"
        onConfirm={() => {
          setConfirmReplaceOpen(false);
          executeGenerate();
        }}
        onCancel={() => setConfirmReplaceOpen(false)}
      />
    </div>
  );
}

export default function ReportsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-xs text-slate-500">
          Loading Work Report...
        </div>
      }
    >
      <ReportsPageContent />
    </Suspense>
  );
}
