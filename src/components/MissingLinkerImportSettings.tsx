"use client";

import React, { useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  ShieldCheck,
  SkipForward,
  Upload,
  UserPlus,
} from "lucide-react";
import { toast } from "react-hot-toast";

interface ParsedRow {
  rowNum: number;
  id: string;
  productName: string;
  siteName: string;
  linkerName: string;
}

interface LinkerImportResult {
  rowNum: number;
  inputId: string;
  inputProduct: string;
  inputSite: string;
  inputLinker: string;
  productId?: string;
  matchedProduct?: string;
  matchedSite?: string;
  matchMethod?: string;
  matchedLinker?: string;
  matchedLinkerRole?: string;
  existingLinker?: string;
  updateScope?: string;
  status:
    | "WILL_UPDATE"
    | "UPDATED"
    | "SKIPPED_HAS_LINKER"
    | "PRODUCT_NOT_FOUND"
    | "LINKER_NOT_FOUND"
    | "INVALID_ROW";
  reason: string;
}

interface LinkerImportSummary {
  totalRows: number;
  willUpdate: number;
  updated: number;
  productRowsUpdated: number;
  linkLogsUpdated: number;
  skippedHasLinker: number;
  productNotFound: number;
  linkerNotFound: number;
  invalidRows: number;
}

function normalizeKey(k: string): string {
  return String(k || "").trim().toLowerCase().replace(/[\s_-]+/g, "");
}

function pickCell(row: Record<string, unknown>, aliases: string[]): string {
  const keys = Object.keys(row);
  for (const alias of aliases) {
    const target = normalizeKey(alias);
    const exact = keys.find((k) => normalizeKey(k) === target);
    if (exact && row[exact] !== undefined && String(row[exact]).trim() !== "") {
      return String(row[exact]).trim();
    }
  }
  for (const alias of aliases) {
    const target = normalizeKey(alias);
    const partial = keys.find((k) => normalizeKey(k).includes(target));
    if (partial && row[partial] !== undefined && String(row[partial]).trim() !== "") {
      return String(row[partial]).trim();
    }
  }
  return "";
}

export default function MissingLinkerImportSettings() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState("");
  const [parsedRows, setParsedRows] = useState<ParsedRow[]>([]);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [applyLoading, setApplyLoading] = useState(false);
  const [appliedDone, setAppliedDone] = useState(false);
  const [summary, setSummary] = useState<LinkerImportSummary | null>(null);
  const [results, setResults] = useState<LinkerImportResult[] | null>(null);
  const [filter, setFilter] = useState<"ALL" | "UPDATE" | "SKIPPED" | "ISSUES">("ALL");

  const handleDownloadTemplate = () => {
    const sample = [
      { ID: "", Product: "Quiet Nerves", Site: "Supplement Vibes", "Linker Name": "Muna Pun" },
      { ID: "#...odeq", Product: "Example Product", Site: "Daily Health Supplement", "Linker Name": "Samikshya Khand" },
    ];
    const ws = XLSX.utils.json_to_sheet(sample);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "MissingLinkers");
    XLSX.writeFile(wb, "missing-linkers-template.xlsx");
  };

  const runPreview = async (rows: ParsedRow[]) => {
    setPreviewLoading(true);
    setAppliedDone(false);
    try {
      const res = await fetch("/api/admin/import-missing-linkers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows, dryRun: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Preview failed");
      setSummary(data.summary || null);
      setResults(Array.isArray(data.results) ? data.results : []);
      toast.success(
        `Preview ready: ${data?.summary?.willUpdate ?? 0} row(s) will be updated (${data?.summary?.skippedHasLinker ?? 0} already assigned)`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to preview sheet");
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleFile = async (file: File) => {
    setFileName(file.name);
    setSummary(null);
    setResults(null);
    setAppliedDone(false);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const first = wb.SheetNames[0];
      if (!first) {
        toast.error("Excel file has no sheets");
        return;
      }
      const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[first], { defval: "" });
      if (raw.length === 0) {
        toast.error("Sheet is empty");
        return;
      }

      const mapped: ParsedRow[] = raw
        .map((r, i) => ({
          rowNum: i + 2,
          id: pickCell(r, ["id", "product id", "link id", "cuid"]),
          productName: pickCell(r, ["product name", "product", "name", "title"]),
          siteName: pickCell(r, ["site name", "site", "website", "domain"]),
          linkerName: pickCell(r, ["linker name", "linker", "added by", "assigned linker"]),
        }))
        .filter((r) => r.id || r.productName || r.linkerName)
        .slice(0, 2000);

      if (mapped.length === 0) {
        toast.error("No valid rows found. Use columns: ID, Product, Site, Linker Name");
        return;
      }

      setParsedRows(mapped);
      await runPreview(mapped);
    } catch {
      toast.error("Could not read file. Upload a valid .xlsx, .xls, or .csv sheet.");
    }
  };

  const handleApply = async () => {
    if (parsedRows.length === 0) return;
    setApplyLoading(true);
    try {
      const res = await fetch("/api/admin/import-missing-linkers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows: parsedRows, dryRun: false }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Import failed");
      setSummary(data.summary || null);
      setResults(Array.isArray(data.results) ? data.results : []);
      setAppliedDone(true);
      toast.success(
        `Updated ${data?.summary?.updated ?? 0} row(s) (${data?.summary?.linkLogsUpdated ?? 0} link log(s), ${data?.summary?.productRowsUpdated ?? 0} product(s))`
      );
      window.dispatchEvent(new CustomEvent("app:data-imported", { detail: { type: "missing-linkers" } }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to apply linker updates");
    } finally {
      setApplyLoading(false);
    }
  };

  const handleExportReport = () => {
    if (!results) return;
    const rows = results.map((r) => ({
      Row: r.rowNum,
      Status: r.status,
      "Input ID": r.inputId,
      "Input Product": r.inputProduct,
      "Matched Product": r.matchedProduct || "",
      "Match Method": r.matchMethod || "",
      Site: r.matchedSite || r.inputSite,
      "Existing Linker": r.existingLinker || "",
      "Input Linker": r.inputLinker,
      "Matched Linker": r.matchedLinker || "",
      Scope: r.updateScope || "",
      Reason: r.reason,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "LinkerImportReport");
    XLSX.writeFile(wb, `missing-linkers-report-${Date.now()}.xlsx`);
  };

  const filtered = useMemo(() => {
    if (!results) return [];
    if (filter === "UPDATE") {
      return results.filter((r) => r.status === "WILL_UPDATE" || r.status === "UPDATED");
    }
    if (filter === "SKIPPED") {
      return results.filter((r) => r.status === "SKIPPED_HAS_LINKER");
    }
    if (filter === "ISSUES") {
      return results.filter(
        (r) =>
          r.status === "PRODUCT_NOT_FOUND" ||
          r.status === "LINKER_NOT_FOUND" ||
          r.status === "INVALID_ROW"
      );
    }
    return results;
  }, [results, filter]);

  const badge = (status: LinkerImportResult["status"]) => {
    if (status === "UPDATED") return { text: "Updated", cls: "bg-[#35C98A]/15 text-[#35C98A]" };
    if (status === "WILL_UPDATE") return { text: "Will Update", cls: "bg-sky-500/15 text-sky-600 dark:text-[#55B9E8]" };
    if (status === "SKIPPED_HAS_LINKER") return { text: "Skipped (Assigned)", cls: "bg-slate-200 dark:bg-[#1C222B] text-slate-600 dark:text-[#A3ACB8]" };
    if (status === "LINKER_NOT_FOUND") return { text: "Linker Not Found", cls: "bg-amber-500/15 text-amber-600 dark:text-[#F4B740]" };
    if (status === "PRODUCT_NOT_FOUND") return { text: "Product Not Found", cls: "bg-rose-500/15 text-rose-600 dark:text-[#F06A78]" };
    return { text: "Invalid Row", cls: "bg-rose-500/15 text-rose-600 dark:text-[#F06A78]" };
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="rounded-3xl border border-slate-200 dark:border-[#2A313B] bg-white dark:bg-[#15191F] p-5 sm:p-6 space-y-2">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#8EAAC4]/15 text-[#6D8196] dark:text-[#8EAAC4] flex items-center justify-center shrink-0">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-[#F3F5F7]">
                Import Missing Linker Names
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#A3ACB8] mt-0.5 max-w-2xl">
                Upload a sheet with <b>ID</b>, <b>Product</b>, <b>Site</b>, and <b>Linker Name</b>. Only rows that are currently <b>No Linker</b> / <b>Unassigned</b> are updated according to site. All existing linkers, writers, URLs, statuses, and dates remain untouched.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-[#2A313B] bg-slate-50 dark:bg-[#101318] hover:bg-slate-100 dark:hover:bg-[#1C222B] text-xs font-bold text-slate-700 dark:text-[#F3F5F7] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Sample Template</span>
          </button>
        </div>
        <div className="pt-1 flex items-center gap-2 text-[11px] font-semibold text-[#35C98A]">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>Safe mode: runs a read-only preview first. Never overwrites already-assigned linkers.</span>
        </div>
      </div>

      {/* Upload Dropzone */}
      <div
        onClick={() => fileInputRef.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const f = e.dataTransfer?.files?.[0];
          if (f) handleFile(f);
        }}
        className="p-8 rounded-3xl border-2 border-dashed border-slate-300 dark:border-[#2A313B] bg-white dark:bg-[#15191F] hover:border-[#8EAAC4] transition cursor-pointer flex flex-col items-center justify-center text-center gap-2"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f);
            e.target.value = "";
          }}
        />
        <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-[#1C222B] flex items-center justify-center text-[#6D8196] dark:text-[#8EAAC4]">
          {previewLoading ? <Loader2 className="w-6 h-6 animate-spin" /> : <Upload className="w-6 h-6" />}
        </div>
        <p className="text-sm font-bold text-slate-900 dark:text-[#F3F5F7]">
          {fileName ? fileName : "Click or drop Excel / CSV sheet here"}
        </p>
        <p className="text-xs text-slate-500 dark:text-[#77818E]">
          Columns: <span className="font-mono">ID</span> · <span className="font-mono">Product</span> · <span className="font-mono">Site</span> · <span className="font-mono">Linker Name</span> (max 2,000 rows)
        </p>
      </div>

      {/* Summary KPIs */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {[
            { label: "Total Rows", value: summary.totalRows, cls: "text-slate-900 dark:text-[#F3F5F7]" },
            {
              label: appliedDone ? "Updated Rows" : "Will Update",
              value: appliedDone ? summary.updated : summary.willUpdate,
              sub: `${summary.productRowsUpdated} product · ${summary.linkLogsUpdated} link log`,
              cls: appliedDone ? "text-[#35C98A]" : "text-sky-600 dark:text-[#55B9E8]",
            },
            { label: "Skipped (Assigned)", value: summary.skippedHasLinker, sub: "Unchanged", cls: "text-slate-500 dark:text-[#A3ACB8]" },
            { label: "Linker Not Found", value: summary.linkerNotFound, cls: "text-amber-600 dark:text-[#F4B740]" },
            { label: "Product / Invalid", value: summary.productNotFound + summary.invalidRows, cls: "text-rose-600 dark:text-[#F06A78]" },
          ].map((k) => (
            <div
              key={k.label}
              className="p-3.5 rounded-2xl bg-white dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B]"
            >
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#77818E]">{k.label}</p>
              <p className={`text-2xl font-black tabular-nums mt-0.5 ${k.cls}`}>{k.value}</p>
              {k.sub && <p className="text-[10px] text-slate-400 mt-0.5">{k.sub}</p>}
            </div>
          ))}
        </div>
      )}

      {/* Action Bar */}
      {results && summary && (
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B]">
            {[
              { id: "ALL", label: `All (${results.length})` },
              {
                id: "UPDATE",
                label: appliedDone
                  ? `Updated (${summary.updated})`
                  : `Will Update (${summary.willUpdate})`,
              },
              { id: "SKIPPED", label: `Skipped (${summary.skippedHasLinker})` },
              {
                id: "ISSUES",
                label: `Issues (${summary.productNotFound + summary.linkerNotFound + summary.invalidRows})`,
              },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilter(t.id as typeof filter)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
                  filter === t.id
                    ? "bg-slate-900 text-white dark:bg-[#1C222B] dark:text-[#F3F5F7]"
                    : "text-slate-500 dark:text-[#A3ACB8] hover:text-slate-900 dark:hover:text-[#F3F5F7]"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportReport}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-[#2A313B] bg-white dark:bg-[#15191F] hover:bg-slate-50 dark:hover:bg-[#1C222B] text-xs font-bold text-slate-700 dark:text-[#F3F5F7] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Report</span>
            </button>
            {!appliedDone && (
              <button
                type="button"
                disabled={applyLoading || summary.willUpdate === 0}
                onClick={handleApply}
                className="px-4 py-2 rounded-xl bg-[#8EAAC4] hover:bg-[#A7BED3] text-[#0B0D10] text-xs font-bold disabled:opacity-45 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {applyLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                <span>{applyLoading ? "Updating..." : `Apply Updates (${summary.willUpdate})`}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Results Table */}
      {results && (
        <div className="rounded-2xl border border-slate-200 dark:border-[#2A313B] bg-white dark:bg-[#15191F] overflow-x-auto max-h-[460px] overflow-y-auto">
          <table className="w-full text-left border-collapse text-xs min-w-[780px]">
            <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-[#101318] text-slate-500 dark:text-[#A3ACB8] uppercase tracking-wider text-[10px] border-b border-slate-200 dark:border-[#2A313B]">
              <tr>
                <th className="px-3.5 py-2.5">Row</th>
                <th className="px-3.5 py-2.5">Status</th>
                <th className="px-3.5 py-2.5">Product &amp; Site</th>
                <th className="px-3.5 py-2.5">Existing Linker</th>
                <th className="px-3.5 py-2.5">New Linker</th>
                <th className="px-3.5 py-2.5">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#2A313B]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    No rows match this filter.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => {
                  const st = badge(r.status);
                  return (
                    <tr key={r.rowNum} className="hover:bg-slate-50 dark:hover:bg-[#1C222B]/60">
                      <td className="px-3.5 py-2.5 font-mono text-slate-400">#{r.rowNum}</td>
                      <td className="px-3.5 py-2.5">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${st.cls}`}>
                          {r.status === "SKIPPED_HAS_LINKER" && <SkipForward className="w-2.5 h-2.5" />}
                          {(r.status === "PRODUCT_NOT_FOUND" || r.status === "LINKER_NOT_FOUND" || r.status === "INVALID_ROW") && (
                            <AlertCircle className="w-2.5 h-2.5" />
                          )}
                          <span>{st.text}</span>
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 max-w-[240px]">
                        <p className="font-semibold text-slate-900 dark:text-[#F3F5F7] truncate">
                          {r.matchedProduct || r.inputProduct || r.inputId}
                        </p>
                        <p className="text-[10.5px] text-slate-500 dark:text-[#77818E] truncate">
                          {r.matchedSite || r.inputSite || "—"}
                          {r.matchMethod ? ` · ${r.matchMethod}` : ""}
                        </p>
                      </td>
                      <td className="px-3.5 py-2.5 text-slate-500 dark:text-[#A3ACB8]">
                        {r.existingLinker || "—"}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <p className="font-semibold text-slate-900 dark:text-[#F3F5F7]">
                          {r.matchedLinker || r.inputLinker || "—"}
                        </p>
                        {r.matchedLinkerRole && (
                          <p className="text-[10px] text-slate-400">{r.matchedLinkerRole.replace(/_/g, " ")}</p>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-[11px] text-slate-500 dark:text-[#A3ACB8]">
                        {r.reason}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {!results && !previewLoading && (
        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#101318] border border-slate-200 dark:border-[#2A313B] flex items-center gap-2.5 text-xs text-slate-500 dark:text-[#A3ACB8]">
          <FileSpreadsheet className="w-4 h-4 shrink-0" />
          <span>Tip: you can export your links/products sheet directly with short IDs (`#...odeq`) or full CUIDs — the matcher handles both inside each site.</span>
        </div>
      )}
    </div>
  );
}
