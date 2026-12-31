"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Coins,
  Gift,
  PartyPopper,
  SearchCheck,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import type { SuperAdminCommissionOverview as CommissionOverviewData } from "@/lib/dashboard-commissions";
import { formatDualAdMonthLabel } from "@/lib/bs-date";

function formatRs(val: number): string {
  return `Rs. ${val.toLocaleString("en-IN", {
    minimumFractionDigits: val % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

function sharePct(part: number, total: number): number {
  if (total <= 0 || part <= 0) return 0;
  return Math.round((part / total) * 1000) / 10;
}

export default function SuperAdminCommissionOverview({
  overview,
}: {
  overview: CommissionOverviewData;
}) {
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(
    overview.currentMonthKey
  );

  const months = useMemo(() => overview.months || [], [overview.months]);
  const selectedIndex = useMemo(() => {
    const idx = months.findIndex((m) => m.monthKey === selectedMonthKey);
    return idx >= 0 ? idx : Math.max(0, months.length - 1);
  }, [months, selectedMonthKey]);

  const active = months[selectedIndex] || {
    monthKey: overview.currentMonthKey,
    label: "This Month",
    shortLabel: "Now",
    salesCount: 0,
    totalCommission: 0,
    partyFund: 0,
    bonusPool: 0,
    seoPool: 0,
    linkerCommission: 0,
    writerCommission: 0,
    tlCommission: 0,
    paidAmount: 0,
    pendingAmount: 0,
    firstSalesCount: 0,
    resalesCount: 0,
  };

  const prevMonth = selectedIndex > 0 ? months[selectedIndex - 1] : null;
  const momDeltaPct =
    prevMonth && prevMonth.totalCommission > 0
      ? Math.round(
          ((active.totalCommission - prevMonth.totalCommission) /
            prevMonth.totalCommission) *
            1000
        ) / 10
      : null;

  const maxMonthlyCommission = useMemo(
    () => Math.max(1, ...months.map((m) => m.totalCommission)),
    [months]
  );

  const paidPct = sharePct(active.paidAmount, active.totalCommission);
  const dualMonth = formatDualAdMonthLabel(active.monthKey);

  return (
    <section
      aria-label="Monthly Commission and Pools Overview"
      className="bg-white dark:bg-slate-900 rounded-2xl border border-[#CBCBCB]/60 dark:border-slate-800 shadow-xs overflow-hidden"
    >
      {/* Header + Month Selector */}
      <div className="px-5 py-4 sm:px-6 border-b border-slate-100 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-100 dark:border-indigo-800/60 flex items-center justify-center shrink-0">
            <Wallet className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Monthly Commission & Pools
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200/70 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800/60">
                {active.monthKey === overview.currentMonthKey
                  ? `This Month · ${dualMonth.ad}`
                  : dualMonth.ad}
                {dualMonth.bs ? ` (${dualMonth.bs})` : ""}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Total commission, party fund, bonus pool, and SEO pool breakdown by month (Asia/Kathmandu).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Month Pills */}
          <div
            role="tablist"
            aria-label="Select commission month"
            className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 overflow-x-auto max-w-full"
          >
            {months.map((m) => {
              const isSelected = m.monthKey === active.monthKey;
              const isCurrent = m.monthKey === overview.currentMonthKey;
              return (
                <button
                  key={m.monthKey}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedMonthKey(m.monthKey)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
                    isSelected
                      ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-300 shadow-2xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {isCurrent ? `${m.shortLabel} (Now)` : m.shortLabel}
                </button>
              );
            })}
          </div>

          <Link
            href="/commissions"
            className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1 transition shrink-0"
          >
            <span>Commissions</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* 4 Primary Pool Cards */}
      <div className="p-5 sm:p-6 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {/* 1. Total Commission */}
          <div className="p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Total Commission
                </span>
                <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">
                  {formatRs(active.totalCommission)}
                </p>
              </div>
              <div className="w-9 h-9 rounded-xl bg-indigo-100 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0">
                <Coins className="w-4.5 h-4.5" />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                <span>
                  {active.salesCount} {active.salesCount === 1 ? "sale" : "sales"} ({active.firstSalesCount} 1st · {active.resalesCount} resale)
                </span>
                {momDeltaPct !== null && (
                  <span
                    className={`inline-flex items-center gap-0.5 font-bold ${
                      momDeltaPct >= 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-600 dark:text-rose-400"
                    }`}
                  >
                    {momDeltaPct >= 0 ? (
                      <TrendingUp className="w-3 h-3" />
                    ) : (
                      <TrendingDown className="w-3 h-3" />
                    )}
                    {momDeltaPct > 0 ? `+${momDeltaPct}%` : `${momDeltaPct}%`}
                  </span>
                )}
              </div>
              <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${paidPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] tabular-nums">
                <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                  Paid {formatRs(active.paidAmount)}
                </span>
                <span className="text-amber-700 dark:text-amber-400 font-semibold">
                  Pending {formatRs(active.pendingAmount)}
                </span>
              </div>
            </div>
          </div>

          {/* 2. Party Fund */}
          <div className="p-4 rounded-2xl bg-purple-50/50 dark:bg-purple-950/20 border border-purple-200/70 dark:border-purple-800/50 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                  Party Fund
                </span>
                <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">
                  {formatRs(active.partyFund)}
                </p>
              </div>
              <div className="w-9 h-9 rounded-xl bg-purple-100 dark:bg-purple-950/70 text-purple-600 dark:text-purple-300 flex items-center justify-center shrink-0">
                <PartyPopper className="w-4.5 h-4.5" />
              </div>
            </div>
            <div className="pt-2 border-t border-purple-200/50 dark:border-purple-800/40 flex items-center justify-between text-xs tabular-nums">
              <span className="text-slate-600 dark:text-slate-400">Share of month</span>
              <span className="font-bold text-purple-700 dark:text-purple-300">
                {sharePct(active.partyFund, active.totalCommission)}%
              </span>
            </div>
          </div>

          {/* 3. Bonus Pool */}
          <div className="p-4 rounded-2xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-800/50 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                  Bonus Pool
                </span>
                <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">
                  {formatRs(active.bonusPool)}
                </p>
              </div>
              <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-950/70 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
                <Gift className="w-4.5 h-4.5" />
              </div>
            </div>
            <div className="pt-2 border-t border-amber-200/50 dark:border-amber-800/40 flex items-center justify-between text-xs tabular-nums">
              <span className="text-slate-600 dark:text-slate-400">Share of month</span>
              <span className="font-bold text-amber-700 dark:text-amber-300">
                {sharePct(active.bonusPool, active.totalCommission)}%
              </span>
            </div>
          </div>

          {/* 4. SEO Pool */}
          <div className="p-4 rounded-2xl bg-teal-50/50 dark:bg-teal-950/20 border border-teal-200/70 dark:border-teal-800/50 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                  SEO Pool
                </span>
                <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">
                  {formatRs(active.seoPool)}
                </p>
              </div>
              <div className="w-9 h-9 rounded-xl bg-teal-100 dark:bg-teal-950/70 text-teal-600 dark:text-teal-300 flex items-center justify-center shrink-0">
                <SearchCheck className="w-4.5 h-4.5" />
              </div>
            </div>
            <div className="pt-2 border-t border-teal-200/50 dark:border-teal-800/40 flex items-center justify-between text-xs tabular-nums">
              <span className="text-slate-600 dark:text-slate-400">Share of month</span>
              <span className="font-bold text-teal-700 dark:text-teal-300">
                {sharePct(active.seoPool, active.totalCommission)}%
              </span>
            </div>
          </div>
        </div>

        {/* Bottom Grid: 6-Month Bar Comparison + Team Role Distribution */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* 6-Month Interactive Bar Comparison */}
          <div className="lg:col-span-2 p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/70 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                6-Month Commission Trend (click any month to inspect)
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                All-time: {formatRs(overview.allTimeTotals.totalCommission)}
              </span>
            </div>

            <div className="grid grid-cols-6 gap-2 sm:gap-3 items-end h-36 pt-3">
              {months.map((m) => {
                const heightPct = Math.max(
                  m.totalCommission > 0 ? 12 : 4,
                  Math.round((m.totalCommission / maxMonthlyCommission) * 100)
                );
                const isSelected = m.monthKey === active.monthKey;
                return (
                  <button
                    key={m.monthKey}
                    type="button"
                    onClick={() => setSelectedMonthKey(m.monthKey)}
                    title={`${m.label}: ${formatRs(m.totalCommission)} (Party: ${formatRs(m.partyFund)}, Bonus: ${formatRs(m.bonusPool)}, SEO: ${formatRs(m.seoPool)})`}
                    className="h-full flex flex-col items-center justify-end gap-1.5 group cursor-pointer focus:outline-none"
                  >
                    <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums truncate max-w-full">
                      {m.totalCommission > 0 ? `${Math.round(m.totalCommission)}` : "0"}
                    </span>
                    <div className="w-full max-w-[40px] flex-1 flex items-end justify-center">
                      <div
                        className={`w-full rounded-t-lg transition-all duration-300 ${
                          isSelected
                            ? "bg-indigo-600 dark:bg-indigo-400 shadow-sm"
                            : "bg-indigo-200 dark:bg-indigo-900/70 group-hover:bg-indigo-400 dark:group-hover:bg-indigo-600"
                        }`}
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span
                      className={`text-[11px] font-semibold ${
                        isSelected
                          ? "text-indigo-600 dark:text-indigo-300"
                          : "text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      {m.shortLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Team Role Commission Breakdown for Selected Month */}
          <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/70 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-indigo-500" />
                Role Payouts ({active.shortLabel})
              </span>
              <Link
                href="/commission-settings"
                className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1"
              >
                <SlidersHorizontal className="w-3 h-3" />
                Rates
              </Link>
            </div>

            <div className="space-y-2 text-xs tabular-nums">
              <div className="flex items-center justify-between py-1.5 border-b border-slate-200/70 dark:border-slate-700/60">
                <span className="text-slate-600 dark:text-slate-400">Writers</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {formatRs(active.writerCommission)}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-200/70 dark:border-slate-700/60">
                <span className="text-slate-600 dark:text-slate-400">Linkers</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {formatRs(active.linkerCommission)}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-200/70 dark:border-slate-700/60">
                <span className="text-slate-600 dark:text-slate-400">Team Leads</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {formatRs(active.tlCommission)}
                </span>
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-slate-600 dark:text-slate-400">Other Pools (Party + Bonus + SEO)</span>
                <span className="font-bold text-indigo-600 dark:text-indigo-300">
                  {formatRs(active.partyFund + active.bonusPool + active.seoPool)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
