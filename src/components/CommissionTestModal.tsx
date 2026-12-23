"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import {
  AlertCircle,
  Calculator,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FlaskConical,
  Loader2,
  Share2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "react-hot-toast";
import CustomSelect, { type CustomSelectOption } from "@/components/CustomSelect";
import { formatSaleTypeLabel } from "@/lib/commission-sale-type";

interface SimulationPreview {
  dryRun: true;
  productId: string;
  productName: string;
  siteId: string;
  siteName: string;
  productCategoryName: string;
  resolvedCategoryName: string;
  categoryKey: "NUTRA" | "ECOM";
  enforcedBySite: boolean;
  saleType: string;
  resolvedBaseType: "FIRST_SALE" | "RESALE";
  isRedirect: boolean;
  isAlreadyFirstSold: boolean;
  wasAutoReclassified: boolean;
  rateType: string;
  standardTotal: number;
  redirectBonus: number;
  amount: number;
  writerId: string | null;
  writerName: string;
  writerAmount: number;
  writerLeftCompany: boolean;
  writerToPartyFund: boolean;
  writerTransferredToParty: number;
  linkerId: string | null;
  linkerName: string;
  linkerAmount: number;
  linkerBaseAmount: number;
  linkerTransferred: number;
  teamLeadId: string | null;
  teamLeadName: string | null;
  tlAmount: number;
  tlTransferred: number;
  seoAmount: number;
  bonusAmount: number;
  basePartyAmount: number;
  partyAmount: number;
  paymentStatus: "PENDING" | "PAID";
  notes: string | null;
}

interface ParsedBulkRow {
  rowNum: number;
  productName: string;
  siteName: string;
  saleType: string;
  qty: number;
}

interface PersonAgg {
  key: string;
  id: string | null;
  name: string;
  salesCount: number;
  productCount: number;
  amount: number;
  transferredToParty: number;
  status: "ACTIVE" | "LEFT_COMPANY" | "PARTY_FUND" | "UNASSIGNED";
}

interface BulkReports {
  byTeamLead: PersonAgg[];
  byWriter: PersonAgg[];
  byLinker: PersonAgg[];
  partyFund: {
    basePartyTotal: number;
    fromWriters: number;
    fromLinkers: number;
    fromTeamLeads: number;
    grandPartyTotal: number;
  };
}

interface BulkRowResult {
  rowNum: number;
  inputProduct: string;
  inputSite: string;
  inputSaleType: string;
  qty: number;
  status: "MATCHED" | "NOT_FOUND" | "ERROR";
  matchType: "EXACT" | "FUZZY" | "NONE";
  matchScore?: number;
  matchedProduct?: string;
  matchedSite?: string;
  productCategory?: string;
  categoryKey?: "NUTRA" | "ECOM";
  enforcedBySite?: boolean;
  alreadyHasFirstSale?: boolean;
  saleType?: string;
  isRedirect?: boolean;
  writerName?: string;
  writerStatus?: PersonAgg["status"];
  linkerName?: string;
  linkerStatus?: PersonAgg["status"];
  teamLeadName?: string;
  tlStatus?: PersonAgg["status"];
  unitAmount?: number;
  writerAmount?: number;
  writerTransferred?: number;
  linkerAmount?: number;
  linkerTransferred?: number;
  tlAmount?: number;
  tlTransferred?: number;
  seoAmount?: number;
  bonusAmount?: number;
  partyAmount?: number;
  lineTotal?: number;
  paymentStatus?: "PENDING" | "PAID";
  error?: string;
}

interface BulkSummary {
  totalRows: number;
  matchedRows: number;
  exactMatches: number;
  fuzzyMatches: number;
  unmatchedRows: number;
  errorRows: number;
  redirectRows: number;
  leftCompanyRows: number;
  totalSalesUnits: number;
  writerTotal: number;
  linkerTotal: number;
  tlTotal: number;
  seoTotal: number;
  bonusTotal: number;
  partyTotal: number;
  grandTotal: number;
}

interface CommissionTestModalProps {
  open: boolean;
  onClose: () => void;
  productOptions: CustomSelectOption[];
  onSearchChange: (q: string) => void;
  searchLoading?: boolean;
}

function fmt(n: number): string {
  return `Rs. ${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function statusBadgeLabel(status?: PersonAgg["status"]) {
  if (status === "LEFT_COMPANY") return { text: "Left → Party", cls: "bg-rose-500/15 text-rose-600 dark:text-[#F06A78]" };
  if (status === "PARTY_FUND") return { text: "→ Party Fund", cls: "bg-amber-500/15 text-amber-600 dark:text-[#F4B740]" };
  if (status === "UNASSIGNED") return { text: "Unassigned", cls: "bg-slate-200 dark:bg-[#1C222B] text-slate-500 dark:text-[#A3ACB8]" };
  return { text: "Active", cls: "bg-[#35C98A]/15 text-[#35C98A]" };
}

function findColumnValue(row: Record<string, unknown>, aliases: string[]): unknown {
  const keys = Object.keys(row);
  for (const alias of aliases) {
    const exact = keys.find((k) => k.trim().toLowerCase() === alias);
    if (exact && row[exact] !== undefined && String(row[exact]).trim() !== "") return row[exact];
  }
  for (const alias of aliases) {
    const partial = keys.find((k) => k.trim().toLowerCase().includes(alias));
    if (partial && row[partial] !== undefined && String(row[partial]).trim() !== "") return row[partial];
  }
  return "";
}

export default function CommissionTestModal({
  open,
  onClose,
  productOptions,
  onSearchChange,
  searchLoading = false,
}: CommissionTestModalProps) {
  const [tab, setTab] = useState<"single" | "bulk">("single");

  // Single test state
  const [productId, setProductId] = useState("");
  const [saleMode, setSaleMode] = useState<"FIRST_SALE" | "RESALE" | "REDIRECT_FIRST_SALE" | "REDIRECT_RESALE">("FIRST_SALE");
  const [qty, setQty] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<SimulationPreview | null>(null);

  // Bulk sheet test state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [bulkFileName, setBulkFileName] = useState<string>("");
  const [parsedRows, setParsedRows] = useState<ParsedBulkRow[]>([]);
  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [bulkResults, setBulkResults] = useState<BulkRowResult[] | null>(null);
  const [bulkSummary, setBulkSummary] = useState<BulkSummary | null>(null);
  const [bulkReports, setBulkReports] = useState<BulkReports | null>(null);
  const [bulkView, setBulkView] = useState<"tl" | "writer" | "linker" | "party" | "rows">("tl");
  const [bulkRowFilter, setBulkRowFilter] = useState<"ALL" | "MATCHED" | "ISSUES">("ALL");

  useEffect(() => {
    if (!open) return;
    setError(null);
    setBulkError(null);
  }, [open]);

  const runSimulation = async (nextProductId = productId, nextSaleMode = saleMode) => {
    if (!nextProductId) {
      setPreview(null);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const isRedirect = nextSaleMode.startsWith("REDIRECT_");
      const baseType = nextSaleMode.includes("RESALE") ? "RESALE" : "FIRST_SALE";
      const res = await fetch("/api/commissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: nextProductId,
          saleType: nextSaleMode,
          redirectBaseType: isRedirect ? baseType : undefined,
          isRedirect,
          allowMultipleFirstSales: true,
          dryRun: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPreview(null);
        setError(data?.error || "Could not simulate commission");
        return;
      }
      setPreview(data.preview || null);
    } catch {
      setPreview(null);
      setError("Network error while simulating commission");
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadTemplate = () => {
    const sample = [
      { "Product Name": "Quiet Nerves", Site: "Supplement Vibes", "Sale Type": "1st Sale", Quantity: 1 },
      { "Product Name": "Quiet Nerves", Site: "Supplement Vibes", "Sale Type": "Resale", Quantity: 2 },
      { "Product Name": "Example Product", Site: "", "Sale Type": "Redirected 1st Sale", Quantity: 1 },
      { "Product Name": "Example Product", Site: "", "Sale Type": "Redirected Resale", Quantity: 1 },
    ];
    const ws = XLSX.utils.json_to_sheet(sample);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "CommissionTest");
    XLSX.writeFile(wb, "commission-test-template.xlsx");
  };

  const handleParseFile = async (file: File) => {
    setBulkError(null);
    setBulkResults(null);
    setBulkSummary(null);
    setBulkReports(null);
    setBulkFileName(file.name);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet) {
        setBulkError("The uploaded file contains no sheets.");
        return;
      }
      const rawJson = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[firstSheet], { defval: "" });
      if (rawJson.length === 0) {
        setBulkError("The sheet is empty.");
        return;
      }
      const mapped: ParsedBulkRow[] = rawJson
        .map((r, i) => {
          const productName = String(
            findColumnValue(r, ["product name", "product", "title", "item", "name"])
          ).trim();
          const siteName = String(
            findColumnValue(r, ["site name", "site", "website", "domain"])
          ).trim();
          const saleType = String(
            findColumnValue(r, ["sale type", "type", "1st/resale", "first/resale", "sale"])
          ).trim();
          const qtyRaw = findColumnValue(r, ["quantity", "qty", "count", "sales"]);
          const qtyNum = Math.max(1, Math.min(500, Math.round(Number(qtyRaw) || 1)));
          return {
            rowNum: i + 2,
            productName,
            siteName,
            saleType: saleType || "FIRST_SALE",
            qty: qtyNum,
          };
        })
        .filter((r) => r.productName.length > 0)
        .slice(0, 500);

      if (mapped.length === 0) {
        setBulkError("Could not find any product names. Check column header ('Product Name' or 'Product').");
        return;
      }
      setParsedRows(mapped);
      toast.success(`Loaded ${mapped.length} row${mapped.length === 1 ? "" : "s"} — Redirect & Left-Company will be read from DB`);
    } catch {
      setBulkError("Could not read file. Upload a valid .xlsx, .xls, or .csv sheet.");
    }
  };

  const handleRunBulkTest = async () => {
    if (parsedRows.length === 0) return;
    setBulkLoading(true);
    setBulkError(null);
    try {
      const res = await fetch("/api/commissions/simulate-bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows: parsedRows }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBulkError(data?.error || "Bulk simulation failed");
        return;
      }
      setBulkResults(Array.isArray(data?.results) ? data.results : []);
      setBulkSummary(data?.summary || null);
      setBulkReports(data?.reports || null);
      setBulkView("tl");
      toast.success(`Report generated for ${data?.summary?.matchedRows ?? 0}/${data?.summary?.totalRows ?? 0} rows (0 saved to DB)`);
    } catch {
      setBulkError("Network error during bulk test");
    } finally {
      setBulkLoading(false);
    }
  };

  const handleExportExcelReport = () => {
    if (!bulkSummary || !bulkReports || !bulkResults) return;
    const wb = XLSX.utils.book_new();

    const summarySheet = [
      { Metric: "Total Sheet Rows", Value: bulkSummary.totalRows },
      { Metric: "Matched Products", Value: bulkSummary.matchedRows },
      { Metric: "Exact Matches", Value: bulkSummary.exactMatches },
      { Metric: "Fuzzy Matches", Value: bulkSummary.fuzzyMatches },
      { Metric: "Unmatched / Error Rows", Value: bulkSummary.unmatchedRows + bulkSummary.errorRows },
      { Metric: "Redirected Products (from DB)", Value: bulkSummary.redirectRows },
      { Metric: "Rows With Departed Staff (from DB)", Value: bulkSummary.leftCompanyRows },
      { Metric: "Total Sale Units", Value: bulkSummary.totalSalesUnits },
      { Metric: "Total Writer Commission (Rs.)", Value: bulkSummary.writerTotal },
      { Metric: "Total Linker Commission (Rs.)", Value: bulkSummary.linkerTotal },
      { Metric: "Total Team Lead (TL) Commission (Rs.)", Value: bulkSummary.tlTotal },
      { Metric: "Party Fund — Base (Rs.)", Value: bulkReports.partyFund.basePartyTotal },
      { Metric: "Party Fund — From Writers (Rs.)", Value: bulkReports.partyFund.fromWriters },
      { Metric: "Party Fund — From Linkers (Rs.)", Value: bulkReports.partyFund.fromLinkers },
      { Metric: "Party Fund — From TLs (Rs.)", Value: bulkReports.partyFund.fromTeamLeads },
      { Metric: "Party Fund — Grand Total (Rs.)", Value: bulkReports.partyFund.grandPartyTotal },
      { Metric: "SEO Pool Total (Rs.)", Value: bulkSummary.seoTotal },
      { Metric: "Bonus Pool Total (Rs.)", Value: bulkSummary.bonusTotal },
      { Metric: "Grand Total Commission (Rs.)", Value: bulkSummary.grandTotal },
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summarySheet), "Summary");

    const mapPerson = (list: PersonAgg[], totalAmt: number, label: string) => [
      ...list.map((p) => ({
        [label]: p.name,
        Status: statusBadgeLabel(p.status).text,
        Products: p.productCount,
        "Sale Units": p.salesCount,
        "Commission (Rs.)": p.amount,
        "Routed to Party Fund (Rs.)": p.transferredToParty,
      })),
      {
        [label]: `TOTAL ${label.toUpperCase()} COMMISSION`,
        Status: "",
        Products: "",
        "Sale Units": bulkSummary.totalSalesUnits,
        "Commission (Rs.)": totalAmt,
        "Routed to Party Fund (Rs.)": "",
      },
    ];

    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(mapPerson(bulkReports.byTeamLead, bulkSummary.tlTotal, "Team Lead")),
      "By Team Lead"
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(mapPerson(bulkReports.byWriter, bulkSummary.writerTotal, "Writer")),
      "By Writer"
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(mapPerson(bulkReports.byLinker, bulkSummary.linkerTotal, "Linker")),
      "By Linker"
    );

    const rowsSheet = bulkResults.map((r) => ({
      Row: r.rowNum,
      Status: r.status,
      Match: r.matchType === "FUZZY" ? `FUZZY (${r.matchScore}%)` : r.matchType,
      "Input Product": r.inputProduct,
      "Matched Product": r.matchedProduct || "",
      Site: r.matchedSite || r.inputSite || "",
      Category: r.categoryKey ? `${r.categoryKey}${r.enforcedBySite ? " (by site)" : ""}` : "",
      "Redirect (DB)": r.isRedirect ? "Yes" : "No",
      "Sale Type": r.saleType ? formatSaleTypeLabel(r.saleType) : r.inputSaleType,
      Qty: r.qty,
      Writer: r.writerName || "",
      "Writer Status": r.writerStatus || "",
      "Writer Amt": r.writerAmount ?? 0,
      "Writer -> Party": r.writerTransferred ?? 0,
      Linker: r.linkerName || "",
      "Linker Status": r.linkerStatus || "",
      "Linker Amt": r.linkerAmount ?? 0,
      "Linker -> Party": r.linkerTransferred ?? 0,
      "Team Lead": r.teamLeadName || "",
      "TL Status": r.tlStatus || "",
      "TL Amt": r.tlAmount ?? 0,
      "TL -> Party": r.tlTransferred ?? 0,
      "SEO Pool": r.seoAmount ?? 0,
      "Bonus Pool": r.bonusAmount ?? 0,
      "Party Fund": r.partyAmount ?? 0,
      "Line Total": r.lineTotal ?? 0,
      "Payment Status": r.paymentStatus || "",
      Note: r.error || "",
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rowsSheet), "All Rows");

    XLSX.writeFile(wb, `commission-test-report-${Date.now()}.xlsx`);
    toast.success("Multi-sheet Excel report downloaded");
  };

  const filteredBulkRows = useMemo(() => {
    if (!bulkResults) return [];
    if (bulkRowFilter === "MATCHED") return bulkResults.filter((r) => r.status === "MATCHED");
    if (bulkRowFilter === "ISSUES") return bulkResults.filter((r) => r.status !== "MATCHED");
    return bulkResults;
  }, [bulkResults, bulkRowFilter]);

  if (!open) return null;

  const mult = Math.max(1, Math.min(100, Math.round(qty) || 1));

  const renderPersonTable = (list: PersonAgg[], roleLabel: string, totalAmt: number) => (
    <div className="rounded-2xl border border-slate-200 dark:border-[#2A313B] overflow-x-auto max-h-[360px] overflow-y-auto">
      <table className="w-full text-left border-collapse text-[11.5px] min-w-[540px]">
        <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-[#101318] text-slate-500 dark:text-[#A3ACB8] uppercase tracking-wider text-[10px]">
          <tr>
            <th className="px-3.5 py-2.5">{roleLabel}</th>
            <th className="px-3.5 py-2.5">DB Status</th>
            <th className="px-3.5 py-2.5 text-right">Products</th>
            <th className="px-3.5 py-2.5 text-right">Sale Units</th>
            <th className="px-3.5 py-2.5 text-right">Routed → Party</th>
            <th className="px-3.5 py-2.5 text-right">{roleLabel} Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-[#2A313B] bg-white dark:bg-[#15191F]">
          {list.map((p) => {
            const st = statusBadgeLabel(p.status);
            return (
              <tr key={p.key} className="hover:bg-slate-50 dark:hover:bg-[#1C222B]/60">
                <td className="px-3.5 py-2 font-bold text-slate-900 dark:text-[#F3F5F7]">{p.name}</td>
                <td className="px-3.5 py-2">
                  <span className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold ${st.cls}`}>{st.text}</span>
                </td>
                <td className="px-3.5 py-2 text-right tabular-nums">{p.productCount}</td>
                <td className="px-3.5 py-2 text-right tabular-nums">{p.salesCount}</td>
                <td className="px-3.5 py-2 text-right tabular-nums text-amber-600 dark:text-[#F4B740]">
                  {p.transferredToParty > 0 ? fmt(p.transferredToParty) : "—"}
                </td>
                <td className="px-3.5 py-2 text-right tabular-nums font-black text-slate-900 dark:text-[#F3F5F7]">
                  {fmt(p.amount)}
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot className="sticky bottom-0 bg-slate-100 dark:bg-[#101318] border-t-2 border-slate-200 dark:border-[#2A313B] font-black text-slate-900 dark:text-[#F3F5F7]">
          <tr>
            <td className="px-3.5 py-2.5" colSpan={4}>
              Total {roleLabel} Commission
            </td>
            <td className="px-3.5 py-2.5 text-right tabular-nums text-amber-600 dark:text-[#F4B740]">
              {fmt(list.reduce((s, x) => s + x.transferredToParty, 0))}
            </td>
            <td className="px-3.5 py-2.5 text-right tabular-nums text-sm">{fmt(totalAmt)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs">
      <div
        className={`bg-white dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] rounded-3xl p-5 sm:p-6 w-full shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto text-xs ${
          tab === "bulk" ? "max-w-5xl" : "max-w-xl"
        }`}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-[#2A313B]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-600 dark:text-[#F4B740] flex items-center justify-center shrink-0">
              <Calculator className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900 dark:text-[#F3F5F7]">
                Commission Test Calculator
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-[#A3ACB8]">
                Reads Redirect, Left Company &amp; Party Fund directly from the database — 0 records saved
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-[#F3F5F7] hover:bg-slate-100 dark:hover:bg-[#1C222B] cursor-pointer"
            aria-label="Close calculator"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-2 p-1 rounded-2xl bg-slate-100 dark:bg-[#101318] border border-slate-200 dark:border-[#2A313B] gap-1">
          <button
            type="button"
            onClick={() => setTab("single")}
            className={`py-2 px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
              tab === "single"
                ? "bg-white dark:bg-[#1C222B] text-slate-900 dark:text-[#F3F5F7] shadow-xs"
                : "text-slate-500 dark:text-[#A3ACB8] hover:text-slate-800 dark:hover:text-[#F3F5F7]"
            }`}
          >
            <Calculator className="w-3.5 h-3.5" />
            <span>Single Product Test</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("bulk")}
            className={`py-2 px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
              tab === "bulk"
                ? "bg-white dark:bg-[#1C222B] text-slate-900 dark:text-[#F3F5F7] shadow-xs"
                : "text-slate-500 dark:text-[#A3ACB8] hover:text-slate-800 dark:hover:text-[#F3F5F7]"
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Bulk Sheet Test &amp; Report</span>
          </button>
        </div>

        {/* Simulation Only Banner */}
        <div className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 flex items-center gap-2 text-amber-800 dark:text-[#F4B740] text-[11px] font-semibold">
          <FlaskConical className="w-4 h-4 shrink-0" />
          <span>Simulation only — 0 records written. Left-company, party-fund &amp; redirect status come straight from DB.</span>
        </div>

        {tab === "single" ? (
          <>
            <div>
              <label className="block text-[10.5px] font-bold text-slate-500 dark:text-[#A3ACB8] uppercase tracking-wider mb-1.5">
                Product
              </label>
              <CustomSelect
                value={productId}
                onChange={(val) => {
                  setProductId(val);
                  runSimulation(val, saleMode);
                }}
                options={productOptions}
                placeholder={searchLoading && productOptions.length === 0 ? "Loading products..." : "Search & pick any product..."}
                searchable={true}
                searchPlaceholder="Search product, site, writer, linker, or affiliate..."
                onSearchChange={onSearchChange}
                searchLoading={searchLoading}
                maxVisibleOptions={200}
                className="w-full"
                triggerClassName="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#101318] border border-slate-200 dark:border-[#2A313B] text-slate-900 dark:text-[#F3F5F7] font-semibold"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="sm:col-span-2">
                <label className="block text-[10.5px] font-bold text-slate-500 dark:text-[#A3ACB8] uppercase tracking-wider mb-1.5">
                  Sale Type
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: "FIRST_SALE", label: "1st Sale", color: "border-blue-500 bg-blue-500/10 text-blue-700 dark:text-blue-300" },
                    { id: "RESALE", label: "Resale", color: "border-purple-500 bg-purple-500/10 text-purple-700 dark:text-purple-300" },
                    { id: "REDIRECT_FIRST_SALE", label: "Redirected 1st Sale", icon: Share2, color: "border-amber-500 bg-amber-500/10 text-amber-700 dark:text-amber-300" },
                    { id: "REDIRECT_RESALE", label: "Redirected Resale", icon: Share2, color: "border-amber-500 bg-amber-500/10 text-amber-700 dark:text-amber-300" },
                  ].map((opt) => {
                    const Icon = opt.icon;
                    const active = saleMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          const next = opt.id as typeof saleMode;
                          setSaleMode(next);
                          runSimulation(productId, next);
                        }}
                        className={`py-2 px-3 rounded-xl border font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition ${
                          active
                            ? opt.color
                            : "border-slate-200 dark:border-[#2A313B] bg-slate-50 dark:bg-[#101318] text-slate-600 dark:text-[#A3ACB8]"
                        }`}
                      >
                        {Icon && <Icon className="w-3.5 h-3.5" />}
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className="block text-[10.5px] font-bold text-slate-500 dark:text-[#A3ACB8] uppercase tracking-wider mb-1.5">
                  Test Quantity
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={qty}
                  onChange={(e) => setQty(Math.max(1, Math.min(100, Number(e.target.value) || 1)))}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#101318] border border-slate-200 dark:border-[#2A313B] font-semibold text-slate-900 dark:text-[#F3F5F7]"
                />
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-[#F06A78] flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {loading && (
              <div className="py-8 text-center text-slate-400 flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Calculating live commission...</span>
              </div>
            )}

            {!loading && preview && (
              <div className="space-y-3 rounded-2xl border border-slate-200 dark:border-[#2A313B] bg-slate-50 dark:bg-[#101318] p-4">
                <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-[#2A313B]">
                  <div className="min-w-0">
                    <p className="text-sm font-black text-slate-900 dark:text-[#F3F5F7] truncate">{preview.productName}</p>
                    <p className="text-[11px] text-slate-500 dark:text-[#A3ACB8] truncate">
                      {preview.siteName} · {formatSaleTypeLabel(preview.saleType)}{mult > 1 ? ` × ${mult}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-[#8B7CFF]/15 text-[#8B7CFF]">
                      {preview.categoryKey}{preview.enforcedBySite ? " (by site)" : ""}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${preview.paymentStatus === "PAID" ? "bg-[#35C98A]/15 text-[#35C98A]" : "bg-amber-500/15 text-amber-600 dark:text-[#F4B740]"}`}>
                      Would mark: {preview.paymentStatus}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: `Writer (${preview.writerName})`, value: preview.writerAmount * mult, note: preview.writerTransferredToParty > 0 ? `Moved ${fmt(preview.writerTransferredToParty * mult)} → Party Fund` : null },
                    { label: `Linker (${preview.linkerName})`, value: preview.linkerAmount * mult, note: preview.isRedirect ? `Includes +50% redirect bonus (${fmt(preview.redirectBonus * mult)})` : preview.linkerTransferred > 0 ? `Moved ${fmt(preview.linkerTransferred * mult)} → Party Fund` : null },
                    { label: `Team Lead (${preview.teamLeadName || "None"})`, value: preview.tlAmount * mult, note: preview.tlTransferred > 0 ? `Moved ${fmt(preview.tlTransferred * mult)} → Party Fund` : null },
                    { label: "SEO Pool", value: preview.seoAmount * mult, note: null },
                    { label: "Bonus Pool", value: preview.bonusAmount * mult, note: null },
                    { label: "Party Fund", value: preview.partyAmount * mult, note: preview.partyAmount > preview.basePartyAmount ? `Base ${fmt(preview.basePartyAmount * mult)} + transfers` : null },
                  ].map((row) => (
                    <div key={row.label} className="p-2.5 rounded-xl bg-white dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B]">
                      <p className="text-[10px] font-semibold text-slate-500 dark:text-[#77818E] truncate">{row.label}</p>
                      <p className="text-sm font-black text-slate-900 dark:text-[#F3F5F7] tabular-nums mt-0.5">{fmt(row.value)}</p>
                      {row.note && <p className="text-[9.5px] text-amber-600 dark:text-[#F4B740] mt-0.5 leading-snug">{row.note}</p>}
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between pt-2.5 border-t border-slate-200 dark:border-[#2A313B]">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#A3ACB8]">Total Commission {mult > 1 ? `(${mult} sales)` : "(1 sale)"}</p>
                    <p className="text-[10px] text-emerald-600 dark:text-[#35C98A] inline-flex items-center gap-1 font-semibold mt-0.5">
                      <CheckCircle2 className="w-3 h-3" /> Not saved — database untouched
                    </p>
                  </div>
                  <p className="text-xl font-black text-slate-900 dark:text-[#F3F5F7] tabular-nums">{fmt(preview.amount * mult)}</p>
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-[#2A313B]">
              <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-slate-200 dark:border-[#2A313B] font-semibold cursor-pointer">Close</button>
              <button type="button" disabled={!productId || loading} onClick={() => runSimulation()} className="px-4 py-2 rounded-xl bg-[#8EAAC4] hover:bg-[#A7BED3] text-[#0B0D10] font-bold disabled:opacity-45 cursor-pointer inline-flex items-center gap-1.5">
                <Calculator className="w-3.5 h-3.5" />
                <span>Calculate (No Save)</span>
              </button>
            </div>
          </>
        ) : (
          /* ─── BULK SHEET DRY-RUN TEST & FULL REPORT ───────────────────────── */
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <div
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer?.files?.[0];
                  if (f) handleParseFile(f);
                }}
                className="flex-1 p-5 rounded-2xl border-2 border-dashed border-slate-300 dark:border-[#2A313B] bg-slate-50 dark:bg-[#101318] hover:border-[#8EAAC4] transition cursor-pointer flex flex-col items-center justify-center text-center gap-1.5"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleParseFile(f);
                    e.target.value = "";
                  }}
                />
                <Upload className="w-5 h-5 text-[#8EAAC4]" />
                <p className="text-xs font-bold text-slate-800 dark:text-[#F3F5F7]">
                  {bulkFileName ? bulkFileName : "Click or drop Excel / CSV sheet here"}
                </p>
                <p className="text-[10.5px] text-slate-500 dark:text-[#77818E]">
                  {parsedRows.length > 0
                    ? `${parsedRows.length} rows ready — Redirect & Left-Company come straight from DB`
                    : "Only needs: Product Name, Site (optional), Sale Type (1st Sale / Resale), Quantity"}
                </p>
              </div>

              <div className="sm:w-52 flex flex-col gap-2 justify-center">
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-[#2A313B] bg-slate-50 dark:bg-[#101318] hover:bg-slate-100 dark:hover:bg-[#1C222B] font-semibold text-slate-700 dark:text-[#F3F5F7] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Sample Template</span>
                </button>
                <button
                  type="button"
                  disabled={parsedRows.length === 0 || bulkLoading}
                  onClick={handleRunBulkTest}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#8EAAC4] hover:bg-[#A7BED3] text-[#0B0D10] font-bold disabled:opacity-45 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {bulkLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FlaskConical className="w-3.5 h-3.5" />}
                  <span>{bulkLoading ? "Generating..." : "Run Test & Report"}</span>
                </button>
              </div>
            </div>

            {bulkError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-[#F06A78] flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{bulkError}</span>
              </div>
            )}

            {/* Summary KPI Cards */}
            {bulkSummary && (
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                {[
                  { label: "Matched", value: `${bulkSummary.matchedRows}/${bulkSummary.totalRows}`, sub: `${bulkSummary.redirectRows} redirected (DB)` },
                  { label: "Grand Total", value: fmt(bulkSummary.grandTotal), sub: `${bulkSummary.totalSalesUnits} units` },
                  { label: "TL Total", value: fmt(bulkSummary.tlTotal), sub: `${bulkReports?.byTeamLead.length || 0} TL(s)` },
                  { label: "Writers", value: fmt(bulkSummary.writerTotal), sub: `${bulkReports?.byWriter.length || 0} writer(s)` },
                  { label: "Linkers", value: fmt(bulkSummary.linkerTotal), sub: `${bulkReports?.byLinker.length || 0} linker(s)` },
                  { label: "Party Fund", value: fmt(bulkSummary.partyTotal), sub: `${bulkSummary.leftCompanyRows} left-co rows` },
                  { label: "SEO + Bonus", value: fmt(bulkSummary.seoTotal + bulkSummary.bonusTotal) },
                ].map((kpi) => (
                  <div key={kpi.label} className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#101318] border border-slate-200 dark:border-[#2A313B]">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#77818E]">{kpi.label}</p>
                    <p className="text-xs sm:text-sm font-black text-slate-900 dark:text-[#F3F5F7] tabular-nums mt-0.5 truncate">{kpi.value}</p>
                    {kpi.sub && <p className="text-[9.5px] text-slate-400 truncate mt-0.5">{kpi.sub}</p>}
                  </div>
                ))}
              </div>
            )}

            {/* Report Sub-Tabs + Excel Download */}
            {bulkReports && bulkSummary && bulkResults && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#101318] border border-slate-200 dark:border-[#2A313B]">
                    {[
                      { id: "tl", label: `Team Leads (${bulkReports.byTeamLead.length})` },
                      { id: "writer", label: `Writers (${bulkReports.byWriter.length})` },
                      { id: "linker", label: `Linkers (${bulkReports.byLinker.length})` },
                      { id: "party", label: "Party Fund" },
                      { id: "rows", label: `All Rows (${bulkResults.length})` },
                    ].map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setBulkView(v.id as typeof bulkView)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                          bulkView === v.id
                            ? "bg-white dark:bg-[#1C222B] text-slate-900 dark:text-[#F3F5F7] shadow-xs"
                            : "text-slate-500 dark:text-[#A3ACB8]"
                        }`}
                      >
                        {v.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={handleExportExcelReport}
                    className="px-3 py-1.5 rounded-xl bg-[#35C98A]/15 hover:bg-[#35C98A]/25 border border-[#35C98A]/35 text-[#35C98A] text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Excel Report (.xlsx)</span>
                  </button>
                </div>

                {bulkView === "tl" && renderPersonTable(bulkReports.byTeamLead, "Team Lead", bulkSummary.tlTotal)}
                {bulkView === "writer" && renderPersonTable(bulkReports.byWriter, "Writer", bulkSummary.writerTotal)}
                {bulkView === "linker" && renderPersonTable(bulkReports.byLinker, "Linker", bulkSummary.linkerTotal)}

                {bulkView === "party" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                    {[
                      { label: "Base Party Fund", val: bulkReports.partyFund.basePartyTotal, note: "From commission tier" },
                      { label: "From Writers", val: bulkReports.partyFund.fromWriters, note: "Left company / Party Fund flag" },
                      { label: "From Linkers", val: bulkReports.partyFund.fromLinkers, note: "Left company / Party Fund flag" },
                      { label: "From Team Leads", val: bulkReports.partyFund.fromTeamLeads, note: "Left company / Party Fund flag" },
                      { label: "Grand Party Fund", val: bulkReports.partyFund.grandPartyTotal, note: "Total party fund allocation", highlight: true },
                    ].map((c) => (
                      <div
                        key={c.label}
                        className={`p-3.5 rounded-2xl border ${
                          c.highlight
                            ? "bg-[#8B7CFF]/12 border-[#8B7CFF]/40"
                            : "bg-slate-50 dark:bg-[#101318] border-slate-200 dark:border-[#2A313B]"
                        }`}
                      >
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#A3ACB8]">{c.label}</p>
                        <p className="text-base font-black text-slate-900 dark:text-[#F3F5F7] tabular-nums mt-1">{fmt(c.val)}</p>
                        <p className="text-[10px] text-slate-400 mt-0.5">{c.note}</p>
                      </div>
                    ))}
                  </div>
                )}

                {bulkView === "rows" && (
                  <div className="space-y-2">
                    <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#101318] border border-slate-200 dark:border-[#2A313B]">
                      {[
                        { id: "ALL", label: `All (${bulkResults.length})` },
                        { id: "MATCHED", label: `Matched (${bulkSummary.matchedRows})` },
                        { id: "ISSUES", label: `Issues (${bulkSummary.unmatchedRows + bulkSummary.errorRows})` },
                      ].map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setBulkRowFilter(f.id as typeof bulkRowFilter)}
                          className={`px-2.5 py-1 rounded-lg text-[10.5px] font-semibold cursor-pointer ${
                            bulkRowFilter === f.id
                              ? "bg-white dark:bg-[#1C222B] text-slate-900 dark:text-[#F3F5F7]"
                              : "text-slate-500 dark:text-[#A3ACB8]"
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                    <div className="rounded-2xl border border-slate-200 dark:border-[#2A313B] overflow-x-auto max-h-[360px] overflow-y-auto">
                      <table className="w-full text-left border-collapse text-[11px] min-w-[880px]">
                        <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-[#101318] text-slate-500 dark:text-[#A3ACB8] uppercase tracking-wider text-[10px]">
                          <tr>
                            <th className="px-3 py-2">Row</th>
                            <th className="px-3 py-2">Product / Match</th>
                            <th className="px-3 py-2">Site &amp; Type</th>
                            <th className="px-3 py-2 text-right">Qty</th>
                            <th className="px-3 py-2 text-right">Writer</th>
                            <th className="px-3 py-2 text-right">Linker</th>
                            <th className="px-3 py-2 text-right">TL</th>
                            <th className="px-3 py-2 text-right">Party</th>
                            <th className="px-3 py-2 text-right">Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-[#2A313B] bg-white dark:bg-[#15191F]">
                          {filteredBulkRows.map((r) => (
                            <tr key={r.rowNum} className="hover:bg-slate-50 dark:hover:bg-[#1C222B]/60">
                              <td className="px-3 py-2 font-mono text-slate-400">#{r.rowNum}</td>
                              <td className="px-3 py-2 max-w-[230px]">
                                <p className="font-semibold text-slate-900 dark:text-[#F3F5F7] truncate">{r.matchedProduct || r.inputProduct}</p>
                                {r.status === "MATCHED" ? (
                                  <div className="flex flex-wrap items-center gap-1 mt-0.5">
                                    <span className={`text-[9.5px] font-bold ${r.matchType === "FUZZY" ? "text-amber-500" : "text-[#35C98A]"}`}>
                                      {r.matchType === "FUZZY" ? `Fuzzy (${r.matchScore}%)` : "Exact"}
                                    </span>
                                    {r.isRedirect && (
                                      <span className="px-1.5 py-0 rounded bg-amber-500/15 text-amber-600 dark:text-[#F4B740] text-[9px] font-bold">
                                        Redirect (DB)
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-[10px] text-rose-500 font-semibold">{r.error}</span>
                                )}
                              </td>
                              <td className="px-3 py-2">
                                <p className="truncate text-slate-700 dark:text-[#F3F5F7]">{r.matchedSite || r.inputSite || "—"}</p>
                                <p className="text-[10px] text-slate-400">
                                  {r.categoryKey ? `${r.categoryKey}${r.enforcedBySite ? " (site)" : ""} · ` : ""}
                                  {formatSaleTypeLabel(r.saleType || r.inputSaleType)}
                                </p>
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums">{r.qty}</td>
                              <td className="px-3 py-2 text-right tabular-nums">
                                {r.status === "MATCHED" ? (
                                  <>
                                    <p className="font-semibold">{fmt(r.writerAmount || 0)}</p>
                                    <p className="text-[9.5px] text-slate-400 truncate max-w-[95px] ml-auto">{r.writerName}</p>
                                  </>
                                ) : "—"}
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums">
                                {r.status === "MATCHED" ? (
                                  <>
                                    <p className="font-semibold">{fmt(r.linkerAmount || 0)}</p>
                                    <p className="text-[9.5px] text-slate-400 truncate max-w-[95px] ml-auto">{r.linkerName}</p>
                                  </>
                                ) : "—"}
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums">
                                {r.status === "MATCHED" ? (
                                  <>
                                    <p className="font-semibold">{fmt(r.tlAmount || 0)}</p>
                                    <p className="text-[9.5px] text-slate-400 truncate max-w-[95px] ml-auto">{r.teamLeadName}</p>
                                  </>
                                ) : "—"}
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums">{r.status === "MATCHED" ? fmt(r.partyAmount || 0) : "—"}</td>
                              <td className="px-3 py-2 text-right tabular-nums font-black text-slate-900 dark:text-[#F3F5F7]">{r.status === "MATCHED" ? fmt(r.lineTotal || 0) : "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </>
            )}

            <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-[#2A313B]">
              <span className="text-[10.5px] text-emerald-600 dark:text-[#35C98A] font-semibold inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Read-only report — zero database changes
              </span>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-[#2A313B] text-slate-700 dark:text-[#F3F5F7] font-semibold cursor-pointer hover:bg-slate-100 dark:hover:bg-[#1C222B]"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
