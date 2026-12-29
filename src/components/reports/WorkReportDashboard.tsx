/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import React, { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  Clock,
  ExternalLink,
  FileText,
  Link2,
  Package,
  PlusCircle,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  Wrench,
} from "lucide-react";

const ChartPieInteractive = dynamic(
  () => import("@/components/ChartPieInteractive").then((m) => m.ChartPieInteractive),
  {
    ssr: false,
    loading: () => (
      <div className="h-[320px] rounded-2xl bg-slate-100/70 dark:bg-slate-800 animate-pulse" />
    ),
  }
);
const ChartLineLabelCustom = dynamic(
  () => import("@/components/ChartLineLabelCustom").then((m) => m.ChartLineLabelCustom),
  {
    ssr: false,
    loading: () => (
      <div className="h-[320px] rounded-2xl bg-slate-100/70 dark:bg-slate-800 animate-pulse" />
    ),
  }
);

interface WorkReportDashboardProps {
  reportData: any;
  periodLabel: string;
  isOpen: boolean;
  onToggleOpen: () => void;
  scopeKey: string;
}

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

interface WorkGroupAccordionProps {
  title: string;
  subtitle: string;
  count: number;
  icon: React.ReactNode;
  isOpen: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}

function WorkGroupAccordion({
  title,
  subtitle,
  count,
  icon,
  isOpen,
  onToggle,
  children,
}: WorkGroupAccordionProps) {
  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={onToggle}
        className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-900 hover:bg-slate-100/70 dark:hover:bg-slate-800/60 transition text-left cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center shrink-0">
            {icon}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-slate-800 dark:text-slate-100">
                {title}
              </span>
              <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 tabular-nums">
                {count}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {subtitle}
            </p>
          </div>
        </div>
        <ChevronDown
          className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-200 ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {isOpen && (
        <div className="border-t border-slate-100 dark:border-slate-800">
          {children}
        </div>
      )}
    </div>
  );
}

export default function WorkReportDashboard({
  reportData,
  periodLabel,
  isOpen,
  onToggleOpen,
}: WorkReportDashboardProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  const caller = reportData?.caller || {};
  const targetUser = reportData?.targetUser || {};
  const reports = useMemo(() => reportData?.reportData || {}, [reportData]);
  const targetRole = (targetUser.role || "WRITER").toUpperCase();

  const isWriter = targetRole === "WRITER";
  const isTeamLead = targetRole === "TEAM_LEAD";
  const isLinker = targetRole === "LINKER";
  const isProductResearcher = targetRole === "PRODUCT_RESEARCHER";
  const isAdminTarget = targetRole === "ADMIN" || targetRole === "SUPER_ADMIN";

  const showWriter =
    isWriter ||
    (isAdminTarget &&
      reports.writer &&
      (reports.writer.newArticles?.length > 0 ||
        reports.writer.updates?.length > 0 ||
        reports.writer.fixes?.length > 0));
  const showTeamLead =
    isTeamLead ||
    (isAdminTarget &&
      reports.teamLead &&
      (reports.teamLead.reviews?.length > 0 ||
        reports.teamLead.specialApprovals?.length > 0));
  const showLinker =
    isLinker ||
    (isAdminTarget &&
      reports.linker &&
      (reports.linker.linksAdded?.length > 0 ||
        reports.linker.linksUpdated?.length > 0 ||
        reports.linker.redirectedProducts?.length > 0));
  const showResearcher = isProductResearcher && Boolean(reports.researcher);

  // Accurate compact summary using original counts without summing overlapping categories
  const compactSummaryText = useMemo(() => {
    if (!reportData) {
      return "Generate a report to view verified metrics and 6-month charts";
    }
    const parts: string[] = [];
    if (showWriter && reports.writer?.metrics) {
      parts.push(`${reports.writer.metrics.totalNew} new`);
      parts.push(`${reports.writer.metrics.totalUpdates} updates`);
      parts.push(`${reports.writer.metrics.totalFixes} fixes`);
      parts.push(`${reports.writer.metrics.completedArticles} completed`);
    }
    if (showTeamLead && reports.teamLead?.metrics) {
      parts.push(`${reports.teamLead.metrics.totalReviews} checked`);
      parts.push(`${reports.teamLead.metrics.approvedReviews} approved`);
    }
    if (showLinker && reports.linker?.metrics) {
      parts.push(`${reports.linker.metrics.totalLinksAdded} links added`);
      parts.push(`${reports.linker.metrics.totalLinksUpdated} updated`);
      parts.push(`${reports.linker.metrics.totalRedirected} redirected`);
    }
    if (showResearcher && reports.researcher?.metrics) {
      parts.push(`${reports.researcher.metrics.totalProductsAdded} researched`);
    }
    return parts.length > 0 ? parts.join(" · ") : "No verified entries in this period";
  }, [reportData, showWriter, showTeamLead, showLinker, showResearcher, reports]);

  const allGroupKeys = useMemo(() => {
    const keys: string[] = [];
    if (showWriter) keys.push("w_new", "w_updates", "w_fixes");
    if (showTeamLead) keys.push("tl_reviews", "tl_special");
    if (showLinker) keys.push("lk_added", "lk_updated", "lk_redirect");
    if (showResearcher) keys.push("res_products");
    return keys;
  }, [showWriter, showTeamLead, showLinker, showResearcher]);

  const toggleGroup = (key: string) => {
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const expandAll = () => {
    const next: Record<string, boolean> = {};
    allGroupKeys.forEach((k) => {
      next[k] = true;
    });
    setOpenGroups(next);
  };

  const collapseAll = () => {
    setOpenGroups({});
  };

  return (
    <section
      aria-label="Activity dashboard"
      className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-2xs overflow-hidden"
    >
      {/* Collapsed / Expand Header */}
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={onToggleOpen}
        className="w-full px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition text-left cursor-pointer"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200/70 dark:border-indigo-800/60 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
            <BarChart3 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                Activity dashboard
              </span>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                ({periodLabel})
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
              {compactSummaryText}
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 shrink-0">
          <span>{isOpen ? "Hide" : "Show"}</span>
          <ChevronDown
            className={`w-4 h-4 transition-transform duration-200 ${
              isOpen ? "rotate-180" : ""
            }`}
          />
        </span>
      </button>

      {/* Expanded Body (Charts lazy-load only when opened!) */}
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, height: 0 }
            }
            transition={{
              duration: prefersReducedMotion ? 0 : 0.22,
              ease: EASE_OUT,
            }}
            className="overflow-hidden border-t border-slate-100 dark:border-slate-800"
          >
            {!reportData ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                Click <strong>Generate report</strong> above to load metrics, charts, and verified work logs for {periodLabel}.
              </div>
            ) : (
              <div className="p-4 sm:p-6 space-y-6 bg-slate-50/40 dark:bg-slate-950/30">
                {allGroupKeys.length > 0 && (
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={expandAll}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
                    >
                      Expand all
                    </button>
                    <button
                      type="button"
                      onClick={collapseAll}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
                    >
                      Collapse all
                    </button>
                  </div>
                )}

                {/* 1. WRITER DASHBOARD */}
                {showWriter && (
                  <div className="space-y-5">
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 tabular-nums">
                      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
                        <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 flex items-center justify-center mb-2 text-indigo-600">
                          <FileText className="w-4 h-4" />
                        </div>
                        <p className="text-2xl font-bold text-slate-900 dark:text-white">
                          {reports.writer.metrics.totalNew}
                        </p>
                        <p className="text-xs font-semibold text-slate-500 mt-0.5">
                          New Articles
                        </p>
                      </div>
                      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
                        <div className="w-8 h-8 rounded-xl bg-sky-50 dark:bg-sky-950/50 flex items-center justify-center mb-2 text-sky-600">
                          <RefreshCw className="w-4 h-4" />
                        </div>
                        <p className="text-2xl font-bold text-slate-900 dark:text-white">
                          {reports.writer.metrics.totalUpdates}
                        </p>
                        <p className="text-xs font-semibold text-slate-500 mt-0.5">
                          Articles Updated
                        </p>
                      </div>
                      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
                        <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/50 flex items-center justify-center mb-2 text-amber-600">
                          <Wrench className="w-4 h-4" />
                        </div>
                        <p className="text-2xl font-bold text-slate-900 dark:text-white">
                          {reports.writer.metrics.totalFixes}
                        </p>
                        <p className="text-xs font-semibold text-slate-500 mt-0.5">
                          Redos Fixed
                        </p>
                      </div>
                      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
                        <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 flex items-center justify-center mb-2 text-emerald-600">
                          <CheckCircle2 className="w-4 h-4" />
                        </div>
                        <p className="text-2xl font-bold text-slate-900 dark:text-white">
                          {reports.writer.metrics.completedArticles}
                        </p>
                        <p className="text-xs font-semibold text-slate-500 mt-0.5">
                          Verified Completed
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                      <div className="min-h-[340px]">
                        <ChartPieInteractive
                          data={reports.writer.statusDistribution || []}
                          title="Article Pipeline Distribution"
                          description={`Breakdown for ${periodLabel}`}
                          centerLabel="Articles"
                        />
                      </div>
                      <div className="min-h-[340px]">
                        <ChartLineLabelCustom
                          data={reports.writer.monthlyTrend || []}
                          title="Writing Output Trend (6 Months)"
                          description="Historical 6-month output regardless of selected report period"
                        />
                      </div>
                    </div>

                    <div className="space-y-3">
                      <WorkGroupAccordion
                        title="New Articles"
                        subtitle="All articles written in this period"
                        count={reports.writer.newArticles.length}
                        icon={<FileText className="w-4 h-4 text-indigo-600" />}
                        isOpen={Boolean(openGroups.w_new)}
                        onToggle={() => toggleGroup("w_new")}
                      >
                        {reports.writer.newArticles.length === 0 ? (
                          <p className="p-4 text-center text-xs text-slate-500">
                            No new articles recorded for this period.
                          </p>
                        ) : (
                          <div className="divide-y divide-slate-100 dark:divide-slate-800">
                            {reports.writer.newArticles.map((item: any) => (
                              <div
                                key={item.id}
                                className="p-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-sm font-semibold text-slate-900 dark:text-white">
                                      {item.productName}
                                    </span>
                                    <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-medium">
                                      {item.siteName}
                                    </span>
                                    <span className="px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">
                                      {item.status}
                                    </span>
                                  </div>
                                  <p className="text-xs text-slate-500 mt-0.5">
                                    {new Date(item.date).toLocaleDateString()}
                                    {caller.role !== "WRITER" && item.writingTimeMin
                                      ? ` · ${Math.round(item.writingTimeMin / 60)}h ${item.writingTimeMin % 60}m`
                                      : ""}
                                  </p>
                                </div>
                                {item.articleLink && (
                                  <a
                                    href={item.articleLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
                                  >
                                    Article Link
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </a>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </WorkGroupAccordion>

                      <WorkGroupAccordion
                        title="Updates"
                        subtitle="Articles updated or revisions submitted"
                        count={reports.writer.updates.length}
                        icon={<RefreshCw className="w-4 h-4 text-sky-600" />}
                        isOpen={Boolean(openGroups.w_updates)}
                        onToggle={() => toggleGroup("w_updates")}
                      >
                        {reports.writer.updates.length === 0 ? (
                          <p className="p-4 text-center text-xs text-slate-500">
                            No article updates recorded for this period.
                          </p>
                        ) : (
                          <div className="divide-y divide-slate-100 dark:divide-slate-800">
                            {reports.writer.updates.map((item: any) => (
                              <div
                                key={item.id}
                                className="p-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                                    {item.productName}
                                  </span>{" "}
                                  <span className="text-xs text-slate-500">
                                    ({item.siteName})
                                  </span>
                                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                                    {item.notes}
                                  </p>
                                </div>
                                {item.articleLink && (
                                  <a
                                    href={item.articleLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold shrink-0"
                                  >
                                    Article Link
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </a>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </WorkGroupAccordion>

                      <WorkGroupAccordion
                        title="Fixes (Redos Addressed)"
                        subtitle="Articles reworked after reviewer feedback"
                        count={reports.writer.fixes.length}
                        icon={<Wrench className="w-4 h-4 text-amber-600" />}
                        isOpen={Boolean(openGroups.w_fixes)}
                        onToggle={() => toggleGroup("w_fixes")}
                      >
                        {reports.writer.fixes.length === 0 ? (
                          <p className="p-4 text-center text-xs text-slate-500">
                            No redo fixes recorded for this period.
                          </p>
                        ) : (
                          <div className="divide-y divide-slate-100 dark:divide-slate-800">
                            {reports.writer.fixes.map((item: any) => (
                              <div
                                key={item.id}
                                className="p-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                                    {item.productName}
                                  </span>{" "}
                                  <span className="text-xs text-slate-500">
                                    ({item.siteName})
                                  </span>
                                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                                    {item.notes}
                                  </p>
                                </div>
                                {item.articleLink && (
                                  <a
                                    href={item.articleLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold shrink-0"
                                  >
                                    Article Link
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </a>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </WorkGroupAccordion>
                    </div>
                  </div>
                )}

                {/* 2. TEAM LEAD DASHBOARD */}
                {showTeamLead && (
                  <div className="space-y-5">
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 tabular-nums">
                      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
                        <ShieldCheck className="w-5 h-5 text-sky-600 mb-2" />
                        <p className="text-2xl font-bold">{reports.teamLead.metrics.totalReviews}</p>
                        <p className="text-xs text-slate-500">Articles Checked</p>
                      </div>
                      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 mb-2" />
                        <p className="text-2xl font-bold">{reports.teamLead.metrics.approvedReviews}</p>
                        <p className="text-xs text-slate-500">Articles Approved</p>
                      </div>
                      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
                        <AlertTriangle className="w-5 h-5 text-rose-600 mb-2" />
                        <p className="text-2xl font-bold">{reports.teamLead.metrics.redoReviews}</p>
                        <p className="text-xs text-slate-500">Redos Requested</p>
                      </div>
                      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
                        <Clock className="w-5 h-5 text-amber-600 mb-2" />
                        <p className="text-2xl font-bold">
                          {reports.teamLead.metrics.totalSpecialApprovals || 0}
                        </p>
                        <p className="text-xs text-slate-500">Special Approvals</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                      <div className="min-h-[340px]">
                        <ChartPieInteractive
                          data={reports.teamLead.statusDistribution || []}
                          title="Check Article Decision Breakdown"
                          description={`Breakdown for ${periodLabel}`}
                          centerLabel="Checks"
                        />
                      </div>
                      <div className="min-h-[340px]">
                        <ChartLineLabelCustom
                          data={reports.teamLead.monthlyTrend || []}
                          title="Article Check Trend (6 Months)"
                          description="Historical 6-month checks"
                        />
                      </div>
                    </div>

                    <div className="space-y-3">
                      <WorkGroupAccordion
                        title="Checked Articles"
                        subtitle="Articles reviewed, approved, or sent for redo"
                        count={reports.teamLead.reviews.length}
                        icon={<ShieldCheck className="w-4 h-4 text-sky-600" />}
                        isOpen={Boolean(openGroups.tl_reviews)}
                        onToggle={() => toggleGroup("tl_reviews")}
                      >
                        {reports.teamLead.reviews.length === 0 ? (
                          <p className="p-4 text-center text-xs text-slate-500">
                            No articles checked in this period.
                          </p>
                        ) : (
                          <div className="divide-y divide-slate-100 dark:divide-slate-800">
                            {reports.teamLead.reviews.map((item: any) => (
                              <div key={item.id} className="p-3.5 sm:px-5 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-sm font-semibold">{item.productName}</span>
                                  <span className="text-xs text-slate-500">({item.siteName})</span>
                                  <span className="text-xs font-semibold text-indigo-600">
                                    {item.verdict}
                                  </span>
                                </div>
                                <p className="text-xs text-slate-500">
                                  Writer: {item.writerName} · Remarks: {item.suggestion}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </WorkGroupAccordion>

                      <WorkGroupAccordion
                        title="Special Approvals"
                        subtitle="Pause-to-Pending & edit requests approved"
                        count={reports.teamLead.specialApprovals?.length || 0}
                        icon={<Clock className="w-4 h-4 text-amber-600" />}
                        isOpen={Boolean(openGroups.tl_special)}
                        onToggle={() => toggleGroup("tl_special")}
                      >
                        {!reports.teamLead.specialApprovals?.length ? (
                          <p className="p-4 text-center text-xs text-slate-500">
                            No special approvals granted in this period.
                          </p>
                        ) : (
                          <div className="divide-y divide-slate-100 dark:divide-slate-800">
                            {reports.teamLead.specialApprovals.map((sa: any) => (
                              <div key={sa.id} className="p-3.5 sm:px-5 space-y-1">
                                <span className="text-sm font-semibold">{sa.productName}</span>
                                <p className="text-xs text-slate-500">
                                  Writer: {sa.writerName} · {sa.reason}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </WorkGroupAccordion>
                    </div>
                  </div>
                )}

                {/* 3. LINKER DASHBOARD */}
                {showLinker && (
                  <div className="space-y-5">
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 tabular-nums">
                      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
                        <Link2 className="w-5 h-5 text-purple-600 mb-2" />
                        <p className="text-2xl font-bold">{reports.linker.metrics.totalLinksAdded}</p>
                        <p className="text-xs text-slate-500">Links Added</p>
                      </div>
                      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
                        <RefreshCw className="w-5 h-5 text-sky-600 mb-2" />
                        <p className="text-2xl font-bold">{reports.linker.metrics.totalLinksUpdated}</p>
                        <p className="text-xs text-slate-500">Links Updated</p>
                      </div>
                      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
                        <AlertTriangle className="w-5 h-5 text-amber-600 mb-2" />
                        <p className="text-2xl font-bold">{reports.linker.metrics.totalRedirected}</p>
                        <p className="text-xs text-slate-500">Redirected Products</p>
                      </div>
                      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 mb-2" />
                        <p className="text-2xl font-bold">{reports.linker.metrics.acceptedLinks}</p>
                        <p className="text-xs text-slate-500">Accepted Links</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                      <div className="min-h-[340px]">
                        <ChartPieInteractive
                          data={reports.linker.statusDistribution || []}
                          title="Link Operations Distribution"
                          description={`Breakdown for ${periodLabel}`}
                          centerLabel="Actions"
                        />
                      </div>
                      <div className="min-h-[340px]">
                        <ChartLineLabelCustom
                          data={reports.linker.monthlyTrend || []}
                          title="Link Activity Trend (6 Months)"
                          description="Historical 6-month link operations"
                        />
                      </div>
                    </div>

                    <div className="space-y-3">
                      <WorkGroupAccordion
                        title="Add Link"
                        subtitle="New affiliate & bridge links added"
                        count={reports.linker.linksAdded.length}
                        icon={<PlusCircle className="w-4 h-4 text-purple-600" />}
                        isOpen={Boolean(openGroups.lk_added)}
                        onToggle={() => toggleGroup("lk_added")}
                      >
                        {reports.linker.linksAdded.length === 0 ? (
                          <p className="p-4 text-center text-xs text-slate-500">
                            No links added in this period.
                          </p>
                        ) : (
                          <div className="divide-y divide-slate-100 dark:divide-slate-800">
                            {reports.linker.linksAdded.map((item: any) => (
                              <div key={item.id} className="p-3.5 sm:px-5 space-y-1">
                                <span className="text-sm font-semibold">{item.productName}</span>{" "}
                                <span className="text-xs text-slate-500">
                                  ({item.siteName} · {item.affiliateName})
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </WorkGroupAccordion>

                      <WorkGroupAccordion
                        title="Update Link"
                        subtitle="Existing links, statuses, or GEOs updated"
                        count={reports.linker.linksUpdated.length}
                        icon={<RefreshCw className="w-4 h-4 text-sky-600" />}
                        isOpen={Boolean(openGroups.lk_updated)}
                        onToggle={() => toggleGroup("lk_updated")}
                      >
                        {reports.linker.linksUpdated.length === 0 ? (
                          <p className="p-4 text-center text-xs text-slate-500">
                            No link updates recorded in this period.
                          </p>
                        ) : (
                          <div className="divide-y divide-slate-100 dark:divide-slate-800">
                            {reports.linker.linksUpdated.map((item: any) => (
                              <div key={item.id} className="p-3.5 sm:px-5 space-y-1">
                                <span className="text-sm font-semibold">{item.productName}</span>
                                <p className="text-xs text-slate-500">{item.notes}</p>
                              </div>
                            ))}
                          </div>
                        )}
                      </WorkGroupAccordion>

                      <WorkGroupAccordion
                        title="Redirect Product"
                        subtitle="Products & links marked as REDIRECTED"
                        count={reports.linker.redirectedProducts.length}
                        icon={<AlertTriangle className="w-4 h-4 text-amber-600" />}
                        isOpen={Boolean(openGroups.lk_redirect)}
                        onToggle={() => toggleGroup("lk_redirect")}
                      >
                        {reports.linker.redirectedProducts.length === 0 ? (
                          <p className="p-4 text-center text-xs text-slate-500">
                            No redirected products recorded in this period.
                          </p>
                        ) : (
                          <div className="divide-y divide-slate-100 dark:divide-slate-800">
                            {reports.linker.redirectedProducts.map((item: any) => (
                              <div key={item.id} className="p-3.5 sm:px-5 space-y-1">
                                <span className="text-sm font-semibold">{item.productName}</span>
                                <p className="text-xs text-slate-500">{item.notes}</p>
                              </div>
                            ))}
                          </div>
                        )}
                      </WorkGroupAccordion>
                    </div>
                  </div>
                )}

                {/* 4. PRODUCT RESEARCHER DASHBOARD */}
                {showResearcher && (
                  <div className="space-y-5">
                    <div className="grid grid-cols-2 gap-3 sm:gap-4 tabular-nums">
                      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
                        <Package className="w-5 h-5 text-indigo-600 mb-2" />
                        <p className="text-2xl font-bold">
                          {reports.researcher.metrics.totalProductsAdded}
                        </p>
                        <p className="text-xs text-slate-500">Products Researched</p>
                      </div>
                      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
                        <TrendingUp className="w-5 h-5 text-emerald-600 mb-2" />
                        <p className="text-2xl font-bold">
                          {reports.researcher.metrics.highTrendCount}
                        </p>
                        <p className="text-xs text-slate-500">High Trend Picks</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                      <div className="min-h-[340px]">
                        <ChartPieInteractive
                          data={reports.researcher.statusDistribution || []}
                          title="Research Trend Breakdown"
                          description={`Breakdown for ${periodLabel}`}
                          centerLabel="Products"
                        />
                      </div>
                      <div className="min-h-[340px]">
                        <ChartLineLabelCustom
                          data={reports.researcher.monthlyTrend || []}
                          title="Product Research Trend (6 Months)"
                          description="Historical 6-month product discoveries"
                        />
                      </div>
                    </div>

                    <WorkGroupAccordion
                      title="Researched Products"
                      subtitle="Products added in this period"
                      count={reports.researcher.productsAdded.length}
                      icon={<Package className="w-4 h-4 text-indigo-600" />}
                      isOpen={Boolean(openGroups.res_products)}
                      onToggle={() => toggleGroup("res_products")}
                    >
                      {reports.researcher.productsAdded.length === 0 ? (
                        <p className="p-4 text-center text-xs text-slate-500">
                          No products researched in this period.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                          {reports.researcher.productsAdded.map((item: any) => (
                            <div key={item.id} className="p-3.5 sm:px-5">
                              <span className="text-sm font-semibold">{item.name}</span>{" "}
                              <span className="text-xs text-slate-500">
                                ({item.siteName} / {item.categoryName})
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </WorkGroupAccordion>
                  </div>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
