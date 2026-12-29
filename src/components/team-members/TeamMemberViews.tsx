"use client";

import React from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Calendar,
  ChevronDown,
  ChevronRight,
  Clock,
  FileText,
  Mail,
  ShieldCheck,
} from "lucide-react";
import {
  formatTurnaroundTime,
  getMemberTeamLeads,
  getWriterInitials,
  type TeamMemberRecord,
} from "@/lib/team-members-helpers";

interface TeamMemberViewsProps {
  members: TeamMemberRecord[];
  cohortMaxArticles: number;
  sortBy: string;
  onSortChange: (sort: string) => void;
  expandedIds: Record<string, boolean>;
  onToggleExpand: (memberId: string) => void;
  isAdminOrSuperAdmin: boolean;
}

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

const AVATAR_TONES = [
  "bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/60",
  "bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60",
  "bg-sky-50 text-sky-700 border-sky-200/80 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/60",
  "bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60",
  "bg-violet-50 text-violet-700 border-violet-200/80 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800/60",
];

function getAvatarTone(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

function WriterStatusPill({ member }: { member: TeamMemberRecord }) {
  if (member.activeArticle) {
    return (
      <Link
        href={`/articles/${member.activeArticle.id}`}
        title={`Drafting: ${member.activeArticle.productName}`}
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/80 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300 text-[11px] font-semibold hover:bg-emerald-100/80 dark:hover:bg-emerald-900/50 transition max-w-full"
      >
        <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
        <span className="truncate">Drafting: {member.activeArticle.productName}</span>
        <ChevronRight className="w-3 h-3 shrink-0 opacity-75" />
      </Link>
    );
  }

  return (
    <span
      title="Available for next article assignment"
      aria-label="Available for next article assignment"
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-[11px] font-medium"
    >
      <span className="w-2 h-2 rounded-full bg-slate-400 dark:bg-slate-500 shrink-0" />
      <span>Available</span>
    </span>
  );
}

/* ─── Cards View ───────────────────────────────────────────────────────────── */
export function TeamMemberCards({
  members,
  expandedIds,
  onToggleExpand,
}: TeamMemberViewsProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {members.map((member) => {
        const tls = getMemberTeamLeads(member);
        const isExpanded = Boolean(expandedIds[member.id]);
        const recentCount = member.recentArticles.length;
        const recentPanelId = `card-recent-work-${member.id}`;

        return (
          <article
            key={member.id}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-4 sm:p-5 flex flex-col justify-between gap-4 shadow-2xs hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
          >
            {/* Header */}
            <div className="space-y-3">
              <div className="flex items-start gap-3">
                <div
                  className={`w-11 h-11 rounded-xl border flex items-center justify-center text-xs font-bold shrink-0 ${getAvatarTone(
                    member.name
                  )}`}
                >
                  {getWriterInitials(member.name)}
                </div>

                <div className="min-w-0 flex-1">
                  <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white leading-snug break-words">
                    {member.name}
                  </h3>
                  <a
                    href={`mailto:${member.email}`}
                    className="text-xs text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 inline-flex items-center gap-1 break-all mt-0.5 transition-colors"
                  >
                    <Mail className="w-3 h-3 shrink-0" />
                    <span>{member.email}</span>
                  </a>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <WriterStatusPill member={member} />

                {tls.length > 0 ? (
                  <div className="flex flex-wrap gap-1">
                    {tls.map((tl) => (
                      <span
                        key={tl.id}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-medium"
                      >
                        <ShieldCheck className="w-3 h-3 text-indigo-500" />
                        TL: {tl.name}
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="text-[11px] text-slate-400 dark:text-slate-500 italic">
                    No TL assigned
                  </span>
                )}
              </div>
            </div>

            {/* Single Aligned 4-Metric Band */}
            <div className="grid grid-cols-2 sm:grid-cols-4 border-y border-slate-100 dark:border-slate-800 py-3 gap-y-3 sm:gap-y-0 sm:divide-x divide-slate-100 dark:divide-slate-800 tabular-nums">
              <div className="pr-2 sm:px-2 sm:first:pl-0">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                  Articles
                </span>
                <span className="text-base font-bold text-slate-900 dark:text-white">
                  {member.stats.totalArticles}
                </span>
              </div>
              <div className="pl-2 sm:px-2">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                  Avg. time
                </span>
                <span className="text-base font-bold text-slate-900 dark:text-white">
                  {formatTurnaroundTime(member.stats.avgWritingTimeMin)}
                </span>
              </div>
              <div className="pr-2 sm:px-2">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                  Per active day
                </span>
                <span className="text-base font-bold text-slate-900 dark:text-white">
                  {member.stats.avgArticlesPerDay}
                </span>
              </div>
              <div className="pl-2 sm:px-2 sm:last:pr-0">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                  Per week
                </span>
                <span className="text-base font-bold text-slate-900 dark:text-white">
                  {member.stats.avgArticlesPerWeek}
                </span>
              </div>
            </div>

            {/* Recent Completed Work Disclosure */}
            <div className="space-y-2">
              {recentCount === 0 ? (
                <p className="text-xs text-slate-400 dark:text-slate-500">
                  No completed articles yet
                </p>
              ) : (
                <>
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    aria-controls={recentPanelId}
                    onClick={() => onToggleExpand(member.id)}
                    className="w-full flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-indigo-400 transition cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-indigo-500" />
                      Recent completed work ({recentCount})
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 transition-transform duration-150 ${
                        isExpanded ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  <AnimatePresence initial={false}>
                    {isExpanded && (
                      <motion.div
                        id={recentPanelId}
                        initial={
                          prefersReducedMotion
                            ? false
                            : { opacity: 0, height: 0 }
                        }
                        animate={{ opacity: 1, height: "auto" }}
                        exit={
                          prefersReducedMotion
                            ? { opacity: 0 }
                            : { opacity: 0, height: 0 }
                        }
                        transition={{
                          duration: prefersReducedMotion ? 0 : 0.2,
                          ease: EASE_OUT,
                        }}
                        className="overflow-hidden"
                      >
                        <ul className="space-y-1.5 pt-1">
                          {member.recentArticles.map((article) => (
                            <li key={article.id}>
                              <Link
                                href={`/articles/${article.id}`}
                                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-xs transition"
                              >
                                <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                                  {article.productName}
                                </span>
                                <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                                  {article.writingTimeMin
                                    ? formatTurnaroundTime(article.writingTimeMin)
                                    : new Date(
                                        article.completedAt
                                      ).toLocaleDateString([], {
                                        month: "short",
                                        day: "numeric",
                                      })}
                                </span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </>
              )}
            </div>

            {/* Footer */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-slate-400 font-medium">
                Joined{" "}
                {new Date(member.createdAt).toLocaleDateString([], {
                  month: "short",
                  year: "numeric",
                })}
              </span>
              <Link
                href={`/articles?search=${encodeURIComponent(member.name)}`}
                className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                <span>View articles</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </article>
        );
      })}
    </div>
  );
}

/* ─── Table View ───────────────────────────────────────────────────────────── */
export function TeamMemberTable({
  members,
  cohortMaxArticles,
  sortBy,
  onSortChange,
  expandedIds,
  onToggleExpand,
}: TeamMemberViewsProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());

  const renderSortIcon = (targetSort: string, altSort?: string) => {
    if (sortBy === targetSort) {
      return <ArrowDown className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />;
    }
    if (altSort && sortBy === altSort) {
      return <ArrowUp className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />;
    }
    return null;
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-2xs overflow-hidden">
      {/* Desktop & Tablet Semantic Table (md+) */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-slate-800/90 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <tr>
              <th scope="col" className="py-3 pl-5 pr-3">
                <button
                  type="button"
                  onClick={() => onSortChange("name_asc")}
                  className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <span>Writer</span>
                  {renderSortIcon("name_asc")}
                </button>
              </th>
              <th scope="col" className="py-3 px-3">
                Status
              </th>
              <th scope="col" className="py-3 px-3 text-right">
                <button
                  type="button"
                  onClick={() =>
                    onSortChange(
                      sortBy === "articles_desc" ? "articles_asc" : "articles_desc"
                    )
                  }
                  className="inline-flex items-center justify-end gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <span>Articles</span>
                  {renderSortIcon("articles_desc", "articles_asc")}
                </button>
              </th>
              <th scope="col" className="py-3 px-3 text-right">
                <button
                  type="button"
                  onClick={() => onSortChange("speed_fastest")}
                  className="inline-flex items-center justify-end gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <span>Avg. time</span>
                  {renderSortIcon("speed_fastest")}
                </button>
              </th>
              <th scope="col" className="py-3 px-3 text-right">
                <button
                  type="button"
                  onClick={() => onSortChange("daily_pace")}
                  className="inline-flex items-center justify-end gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <span>Per active day</span>
                  {renderSortIcon("daily_pace")}
                </button>
              </th>
              <th scope="col" className="py-3 px-3 text-right">
                <button
                  type="button"
                  onClick={() => onSortChange("weekly_pace")}
                  className="inline-flex items-center justify-end gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <span>Per week</span>
                  {renderSortIcon("weekly_pace")}
                </button>
              </th>
              <th scope="col" className="hidden xl:table-cell py-3 px-3">
                <button
                  type="button"
                  onClick={() => onSortChange("joined_desc")}
                  className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <span>Joined</span>
                  {renderSortIcon("joined_desc")}
                </button>
              </th>
              <th scope="col" className="py-3 pl-3 pr-5 text-right">
                Work
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs tabular-nums">
            {members.map((member) => {
              const tls = getMemberTeamLeads(member);
              const isExpanded = Boolean(expandedIds[member.id]);
              const detailId = `table-member-work-${member.id}`;
              const barPct =
                cohortMaxArticles > 0
                  ? Math.round((member.stats.totalArticles / cohortMaxArticles) * 100)
                  : 0;

              return (
                <React.Fragment key={member.id}>
                  <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors align-middle">
                    {/* Writer */}
                    <td className="py-3.5 pl-5 pr-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl border flex items-center justify-center text-xs font-bold shrink-0 ${getAvatarTone(
                            member.name
                          )}`}
                        >
                          {getWriterInitials(member.name)}
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-white break-words">
                            {member.name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 break-all">
                            {member.email}
                          </div>
                          {tls.length > 0 && (
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                              TL: {tls.map((t) => t.name).join(", ")}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* Status */}
                    <td className="py-3.5 px-3">
                      <WriterStatusPill member={member} />
                    </td>

                    {/* Articles + Volume Bar */}
                    <td className="py-3.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-2">
                        {cohortMaxArticles > 0 && (
                          <div
                            aria-hidden="true"
                            className="w-14 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
                          >
                            <div
                              className="h-full rounded-full bg-indigo-500"
                              style={{ width: `${barPct}%` }}
                            />
                          </div>
                        )}
                        <span className="font-bold text-slate-900 dark:text-white min-w-[1.5rem] text-right">
                          {member.stats.totalArticles}
                        </span>
                      </div>
                    </td>

                    {/* Avg. time */}
                    <td className="py-3.5 px-3 text-right whitespace-nowrap font-semibold text-slate-800 dark:text-slate-200">
                      {formatTurnaroundTime(member.stats.avgWritingTimeMin)}
                    </td>

                    {/* Per active day */}
                    <td className="py-3.5 px-3 text-right whitespace-nowrap font-medium text-slate-700 dark:text-slate-300">
                      {member.stats.avgArticlesPerDay}
                    </td>

                    {/* Per week */}
                    <td className="py-3.5 px-3 text-right whitespace-nowrap font-medium text-slate-700 dark:text-slate-300">
                      {member.stats.avgArticlesPerWeek}
                    </td>

                    {/* Joined (xl+) */}
                    <td className="hidden xl:table-cell py-3.5 px-3 whitespace-nowrap text-slate-500 dark:text-slate-400 font-medium">
                      {new Date(member.createdAt).toLocaleDateString([], {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </td>

                    {/* Work Actions */}
                    <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-2">
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          aria-controls={detailId}
                          aria-label={`Recent work for ${member.name}`}
                          onClick={() => onToggleExpand(member.id)}
                          className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold inline-flex items-center gap-1 transition cursor-pointer"
                        >
                          <span>Recent work ({member.recentArticles.length})</span>
                          <ChevronDown
                            className={`w-3.5 h-3.5 transition-transform duration-150 ${
                              isExpanded ? "rotate-180" : ""
                            }`}
                          />
                        </button>
                        <Link
                          href={`/articles?search=${encodeURIComponent(member.name)}`}
                          className="h-8 px-2.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-600 text-indigo-700 dark:text-indigo-300 hover:text-white font-semibold inline-flex items-center gap-1 transition"
                        >
                          <span>View articles</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </td>
                  </tr>

                  {/* Expandable Detail Row */}
                  {isExpanded && (
                    <tr id={detailId} className="bg-slate-50/80 dark:bg-slate-800/30">
                      <td colSpan={8} className="px-5 py-3.5">
                        <motion.div
                          initial={
                            prefersReducedMotion ? false : { opacity: 0, y: -4 }
                          }
                          animate={{ opacity: 1, y: 0 }}
                          transition={{
                            duration: prefersReducedMotion ? 0 : 0.18,
                            ease: EASE_OUT,
                          }}
                          className="space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="font-bold uppercase tracking-wider">
                              Recent completed articles ({member.recentArticles.length})
                            </span>
                            <span className="xl:hidden">
                              Joined{" "}
                              {new Date(member.createdAt).toLocaleDateString([], {
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                              })}
                            </span>
                          </div>

                          {member.recentArticles.length === 0 ? (
                            <p className="text-xs text-slate-400 italic">
                              No completed articles yet
                            </p>
                          ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                              {member.recentArticles.map((article) => (
                                <Link
                                  key={article.id}
                                  href={`/articles/${article.id}`}
                                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-indigo-400 transition"
                                >
                                  <div className="min-w-0">
                                    <p className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                                      {article.productName}
                                    </p>
                                    <p className="text-[11px] text-slate-400 flex items-center gap-1">
                                      <Calendar className="w-3 h-3" />
                                      {new Date(
                                        article.completedAt
                                      ).toLocaleDateString([], {
                                        month: "short",
                                        day: "numeric",
                                        year: "numeric",
                                      })}
                                    </p>
                                  </div>
                                  {article.writingTimeMin && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 shrink-0">
                                      <Clock className="w-3 h-3" />
                                      {formatTurnaroundTime(article.writingTimeMin)}
                                    </span>
                                  )}
                                </Link>
                              ))}
                            </div>
                          )}
                        </motion.div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Condensed List (< 768px) */}
      <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
        {members.map((member) => {
          const isExpanded = Boolean(expandedIds[member.id]);
          return (
            <div key={member.id} className="p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white break-words">
                    {member.name}
                  </div>
                  <div className="mt-1">
                    <WriterStatusPill member={member} />
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white">
                    {member.stats.totalArticles} arts
                  </span>
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    aria-label={`Expand details for ${member.name}`}
                    onClick={() => onToggleExpand(member.id)}
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer"
                  >
                    <ChevronDown
                      className={`w-4 h-4 transition-transform duration-150 ${
                        isExpanded ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                </div>
              </div>

              {isExpanded && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
                  <p className="text-slate-500 dark:text-slate-400 break-all">
                    {member.email}
                  </p>
                  <div className="grid grid-cols-3 gap-2 bg-slate-50 dark:bg-slate-800/60 p-2.5 rounded-xl">
                    <div>
                      <span className="text-[10px] text-slate-400 block">
                        Avg. time
                      </span>
                      <span className="font-bold">
                        {formatTurnaroundTime(member.stats.avgWritingTimeMin)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block">
                        Per day
                      </span>
                      <span className="font-bold">
                        {member.stats.avgArticlesPerDay}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block">
                        Per week
                      </span>
                      <span className="font-bold">
                        {member.stats.avgArticlesPerWeek}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-slate-400">
                      Joined{" "}
                      {new Date(member.createdAt).toLocaleDateString([], {
                        month: "short",
                        year: "numeric",
                      })}
                    </span>
                    <Link
                      href={`/articles?search=${encodeURIComponent(member.name)}`}
                      className="font-semibold text-indigo-600 dark:text-indigo-400 inline-flex items-center gap-1"
                    >
                      View articles <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
