"use client";

import React from "react";
import { CheckCircle2 } from "lucide-react";
import CustomSelect from "@/components/CustomSelect";
import { getAuthorizedStartPages } from "@/lib/settingsConfig";

export interface WorkspaceSectionProps {
  role?: string | null;
  defaultLandingPage: string;
  tableDensity: "cozy" | "compact";
  autoRefreshInterval: string;
  onChangeLandingPage: (next: string) => void;
  onChangeTableDensity: (next: "cozy" | "compact") => void;
  onChangeAutoRefresh: (next: string) => void;
}

const SAMPLE_ROWS = [
  { title: "Cedar Desk Lamp Review", site: "Home Guide", status: "Approved" },
  { title: "Omega-3 Complex Guide", site: "Supplement Vibes", status: "In review" },
];

export default function WorkspaceSection({
  role,
  defaultLandingPage,
  tableDensity,
  autoRefreshInterval,
  onChangeLandingPage,
  onChangeTableDensity,
  onChangeAutoRefresh,
}: WorkspaceSectionProps) {
  const startPages = getAuthorizedStartPages(role);
  const effectiveLanding = startPages.some((p) => p.id === defaultLandingPage)
    ? defaultLandingPage
    : "/";

  return (
    <div className="space-y-6">
      {/* Start Page */}
      <div className="bg-white dark:bg-[#191D2A] border border-[#E0E4EF] dark:border-[#31384C] rounded-2xl p-5 sm:p-6 shadow-2xs space-y-4">
        <div>
          <h2 className="text-[17px] sm:text-[18px] font-semibold text-[#171C31] dark:text-[#F3F4FC]">
            Start page
          </h2>
          <p className="text-sm text-[#5B657D] dark:text-slate-400 mt-0.5">
            Choose which workspace opens first after you sign in.
          </p>
        </div>

        <div
          role="radiogroup"
          aria-label="Default start page"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
        >
          {startPages.map((dest) => {
            const selected = effectiveLanding === dest.id;
            return (
              <button
                key={dest.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => onChangeLandingPage(dest.id)}
                className={`p-3.5 rounded-xl border-2 text-left transition cursor-pointer flex items-start justify-between gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4E54D8] ${
                  selected
                    ? "border-[#4E54D8] bg-indigo-50/40 dark:bg-indigo-950/30"
                    : "border-[#E0E4EF] dark:border-[#31384C] bg-[#F6F7FB]/50 dark:bg-[#10121B]/50 hover:border-slate-300 dark:hover:border-slate-600"
                }`}
              >
                <div>
                  <span className="text-xs sm:text-sm font-semibold text-[#171C31] dark:text-[#F3F4FC] block">
                    {dest.label}
                  </span>
                  <span className="text-xs text-[#5B657D] dark:text-slate-400">{dest.desc}</span>
                </div>
                {selected && (
                  <CheckCircle2 className="w-4 h-4 text-[#4E54D8] dark:text-indigo-400 shrink-0 mt-0.5" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Table Density + Live Sample Table */}
      <div className="bg-white dark:bg-[#191D2A] border border-[#E0E4EF] dark:border-[#31384C] rounded-2xl p-5 sm:p-6 shadow-2xs space-y-4">
        <div>
          <h2 className="text-[17px] sm:text-[18px] font-semibold text-[#171C31] dark:text-[#F3F4FC]">
            Table density
          </h2>
          <p className="text-sm text-[#5B657D] dark:text-slate-400 mt-0.5">
            Adjust row padding across catalogs, link logs, and report tables.
          </p>
        </div>

        <div
          role="radiogroup"
          aria-label="Table row density"
          className="grid grid-cols-1 sm:grid-cols-2 gap-3"
        >
          <button
            type="button"
            role="radio"
            aria-checked={tableDensity === "cozy"}
            onClick={() => onChangeTableDensity("cozy")}
            className={`p-4 rounded-xl border-2 text-left transition cursor-pointer flex items-center justify-between gap-2 ${
              tableDensity === "cozy"
                ? "border-[#4E54D8] bg-indigo-50/40 dark:bg-indigo-950/30"
                : "border-[#E0E4EF] dark:border-[#31384C] bg-[#F6F7FB]/50 dark:bg-[#10121B]/50"
            }`}
          >
            <div>
              <span className="text-sm font-semibold text-[#171C31] dark:text-[#F3F4FC] block">
                Cozy (Default)
              </span>
              <span className="text-xs text-[#5B657D] dark:text-slate-400">
                Comfortable spacing and padded cells
              </span>
            </div>
            {tableDensity === "cozy" && (
              <CheckCircle2 className="w-4 h-4 text-[#4E54D8] dark:text-indigo-400 shrink-0" />
            )}
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={tableDensity === "compact"}
            onClick={() => onChangeTableDensity("compact")}
            className={`p-4 rounded-xl border-2 text-left transition cursor-pointer flex items-center justify-between gap-2 ${
              tableDensity === "compact"
                ? "border-[#4E54D8] bg-indigo-50/40 dark:bg-indigo-950/30"
                : "border-[#E0E4EF] dark:border-[#31384C] bg-[#F6F7FB]/50 dark:bg-[#10121B]/50"
            }`}
          >
            <div>
              <span className="text-sm font-semibold text-[#171C31] dark:text-[#F3F4FC] block">
                Compact
              </span>
              <span className="text-xs text-[#5B657D] dark:text-slate-400">
                Higher information density with tighter rows
              </span>
            </div>
            {tableDensity === "compact" && (
              <CheckCircle2 className="w-4 h-4 text-[#4E54D8] dark:text-indigo-400 shrink-0" />
            )}
          </button>
        </div>

        {/* Sample Density Preview Table */}
        <div className="rounded-xl border border-[#E0E4EF] dark:border-[#31384C] overflow-hidden">
          <div className="px-3.5 py-2 bg-[#F6F7FB] dark:bg-[#10121B] border-b border-[#E0E4EF] dark:border-[#31384C] text-[11px] font-semibold text-[#5B657D] dark:text-slate-400">
            Density preview ({tableDensity === "cozy" ? "Cozy" : "Compact"})
          </div>
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E0E4EF] dark:border-[#31384C] text-[11px] font-semibold text-[#5B657D] dark:text-slate-400">
                <th className={tableDensity === "cozy" ? "px-4 py-2.5" : "px-3 py-1.5"}>Article</th>
                <th className={tableDensity === "cozy" ? "px-4 py-2.5" : "px-3 py-1.5"}>Site</th>
                <th className={tableDensity === "cozy" ? "px-4 py-2.5" : "px-3 py-1.5"}>Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E0E4EF] dark:divide-[#31384C] text-xs">
              {SAMPLE_ROWS.map((row) => (
                <tr key={row.title}>
                  <td
                    className={`font-medium text-[#171C31] dark:text-[#F3F4FC] ${
                      tableDensity === "cozy" ? "px-4 py-3" : "px-3 py-1.5"
                    }`}
                  >
                    {row.title}
                  </td>
                  <td
                    className={`text-[#5B657D] dark:text-slate-400 ${
                      tableDensity === "cozy" ? "px-4 py-3" : "px-3 py-1.5"
                    }`}
                  >
                    {row.site}
                  </td>
                  <td
                    className={`text-emerald-700 dark:text-emerald-400 font-semibold ${
                      tableDensity === "cozy" ? "px-4 py-3" : "px-3 py-1.5"
                    }`}
                  >
                    {row.status}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Refresh Interval */}
      <div className="bg-white dark:bg-[#191D2A] border border-[#E0E4EF] dark:border-[#31384C] rounded-2xl p-5 sm:p-6 shadow-2xs space-y-3">
        <div>
          <h2 className="text-[17px] sm:text-[18px] font-semibold text-[#171C31] dark:text-[#F3F4FC]">
            Data refresh interval
          </h2>
          <p className="text-sm text-[#5B657D] dark:text-slate-400 mt-0.5">
            Controls how often supported views poll for updates when real-time sockets are idle.
          </p>
        </div>
        <CustomSelect
          value={autoRefreshInterval}
          onChange={(val) => onChangeAutoRefresh(val)}
          options={[
            { value: "15", label: "Every 15 seconds (High activity)" },
            { value: "30", label: "Every 30 seconds (Standard default)" },
            { value: "60", label: "Every 1 minute (Low network usage)" },
            { value: "manual", label: "Manual refresh only" },
          ]}
          className="max-w-xs"
          triggerClassName="px-4 py-2.5 rounded-xl border border-[#E0E4EF] dark:border-[#31384C] bg-[#F6F7FB] dark:bg-[#10121B] text-xs font-semibold text-[#171C31] dark:text-[#F3F4FC] hover:border-[#4E54D8] cursor-pointer"
          portal={true}
        />
      </div>
    </div>
  );
}
