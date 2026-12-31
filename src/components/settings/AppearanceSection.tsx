"use client";

import React from "react";
import { motion, useReducedMotion } from "motion/react";
import { Check, Info, Monitor, Moon, Sun } from "lucide-react";
import { useTheme, Theme } from "@/context/ThemeContext";

const THEME_OPTIONS: {
  id: Theme;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: "light",
    label: "Light",
    desc: "Clean daylight canvas with high-contrast slate surfaces.",
    icon: Sun,
  },
  {
    id: "dark",
    label: "Dark",
    desc: "Low-glare dark workspace designed for extended focus.",
    icon: Moon,
  },
  {
    id: "system",
    label: "System",
    desc: "Follows your operating system appearance automatically.",
    icon: Monitor,
  },
];

export default function AppearanceSection() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const prefersReducedMotion = useReducedMotion();

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#191D2A] border border-[#E0E4EF] dark:border-[#31384C] rounded-2xl p-5 sm:p-6 shadow-2xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-[17px] sm:text-[18px] font-semibold text-[#171C31] dark:text-[#F3F4FC]">
              Theme preference
            </h2>
            <p className="text-sm text-[#5B657D] dark:text-slate-400 mt-0.5">
              Changes apply immediately across all pages, menus, dialogs, and charts.
            </p>
          </div>
          <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#F6F7FB] dark:bg-[#10121B] border border-[#E0E4EF] dark:border-[#31384C] text-xs font-semibold text-[#171C31] dark:text-[#F3F4FC] self-start sm:self-auto">
            <span
              className={`w-2 h-2 rounded-full ${
                resolvedTheme === "dark" ? "bg-indigo-400" : "bg-amber-400"
              }`}
            />
            Active: {resolvedTheme === "dark" ? "Dark" : "Light"}
          </span>
        </div>

        <div
          role="radiogroup"
          aria-label="Interface theme"
          className="grid grid-cols-1 md:grid-cols-3 gap-4"
        >
          {THEME_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const selected = theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setTheme(opt.id)}
                className={`group relative text-left p-4 rounded-2xl border-2 transition cursor-pointer flex flex-col justify-between gap-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4E54D8] ${
                  selected
                    ? "border-[#4E54D8] bg-indigo-50/40 dark:bg-indigo-950/25 ring-4 ring-[#4E54D8]/10"
                    : "border-[#E0E4EF] dark:border-[#31384C] bg-white dark:bg-[#10121B]/50 hover:border-slate-300 dark:hover:border-slate-600"
                }`}
              >
                {/* Miniature Workspace Preview */}
                {opt.id === "light" && (
                  <div className="h-24 rounded-xl bg-[#F6F7FB] border border-slate-200 p-2.5 flex flex-col justify-between overflow-hidden">
                    <div className="flex items-center justify-between">
                      <div className="flex gap-1">
                        <span className="w-2 h-2 rounded-full bg-rose-400" />
                        <span className="w-2 h-2 rounded-full bg-amber-400" />
                        <span className="w-2 h-2 rounded-full bg-emerald-400" />
                      </div>
                      <div className="w-10 h-1.5 rounded bg-slate-200" />
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <div className="bg-white rounded p-1.5 border border-slate-200 space-y-1">
                        <div className="w-5 h-1.5 rounded bg-[#4E54D8]" />
                        <div className="w-7 h-1 rounded bg-slate-200" />
                      </div>
                      <div className="bg-white rounded p-1.5 border border-slate-200 space-y-1">
                        <div className="w-4 h-1.5 rounded bg-emerald-500" />
                        <div className="w-6 h-1 rounded bg-slate-200" />
                      </div>
                      <div className="bg-white rounded p-1.5 border border-slate-200 space-y-1">
                        <div className="w-6 h-1.5 rounded bg-amber-500" />
                        <div className="w-5 h-1 rounded bg-slate-200" />
                      </div>
                    </div>
                    <div className="w-2/3 h-1.5 rounded bg-slate-200" />
                  </div>
                )}

                {opt.id === "dark" && (
                  <div className="h-24 rounded-xl bg-[#10121B] border border-[#31384C] p-2.5 flex flex-col justify-between overflow-hidden">
                    <div className="flex items-center justify-between">
                      <div className="flex gap-1">
                        <span className="w-2 h-2 rounded-full bg-rose-500" />
                        <span className="w-2 h-2 rounded-full bg-amber-500" />
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      </div>
                      <div className="w-10 h-1.5 rounded bg-slate-700" />
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <div className="bg-[#191D2A] rounded p-1.5 border border-[#31384C] space-y-1">
                        <div className="w-5 h-1.5 rounded bg-indigo-400" />
                        <div className="w-7 h-1 rounded bg-slate-600" />
                      </div>
                      <div className="bg-[#191D2A] rounded p-1.5 border border-[#31384C] space-y-1">
                        <div className="w-4 h-1.5 rounded bg-emerald-400" />
                        <div className="w-6 h-1 rounded bg-slate-600" />
                      </div>
                      <div className="bg-[#191D2A] rounded p-1.5 border border-[#31384C] space-y-1">
                        <div className="w-6 h-1.5 rounded bg-amber-400" />
                        <div className="w-5 h-1 rounded bg-slate-600" />
                      </div>
                    </div>
                    <div className="w-2/3 h-1.5 rounded bg-slate-800" />
                  </div>
                )}

                {opt.id === "system" && (
                  <div className="h-24 rounded-xl border border-slate-300 dark:border-[#31384C] flex overflow-hidden">
                    <div className="w-1/2 bg-[#F6F7FB] p-2.5 flex flex-col justify-between border-r border-slate-200">
                      <div className="w-8 h-1.5 rounded bg-slate-300" />
                      <div className="bg-white rounded p-1.5 border border-slate-200 space-y-1">
                        <div className="w-5 h-1.5 rounded bg-[#4E54D8]" />
                      </div>
                      <div className="w-3/4 h-1.5 rounded bg-slate-200" />
                    </div>
                    <div className="w-1/2 bg-[#10121B] p-2.5 flex flex-col justify-between">
                      <div className="w-8 h-1.5 rounded bg-slate-700 ml-auto" />
                      <div className="bg-[#191D2A] rounded p-1.5 border border-[#31384C] space-y-1">
                        <div className="w-5 h-1.5 rounded bg-indigo-400" />
                      </div>
                      <div className="w-3/4 h-1.5 rounded bg-slate-800 ml-auto" />
                    </div>
                  </div>
                )}

                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 font-semibold text-sm text-[#171C31] dark:text-[#F3F4FC]">
                      <Icon className="w-4 h-4 text-[#4E54D8] dark:text-indigo-400" />
                      {opt.label}
                    </span>
                    {selected && (
                      <motion.span
                        initial={prefersReducedMotion ? false : { scale: 0.7, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ duration: 0.2 }}
                        className="w-5 h-5 rounded-full bg-[#4E54D8] text-white flex items-center justify-center"
                      >
                        <Check className="w-3 h-3 stroke-[2.75]" />
                      </motion.span>
                    )}
                  </div>
                  <p className="text-xs text-[#5B657D] dark:text-slate-400 leading-relaxed">
                    {opt.desc}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        <div className="p-4 rounded-xl bg-[#F6F7FB] dark:bg-[#10121B] border border-[#E0E4EF] dark:border-[#31384C] flex items-start gap-3">
          <Info className="w-4 h-4 text-[#4E54D8] dark:text-indigo-400 mt-0.5 shrink-0" />
          <p className="text-xs text-[#5B657D] dark:text-slate-400 leading-relaxed">
            Theme selection is saved automatically in your browser and synced with the header theme toggle.
          </p>
        </div>
      </div>
    </div>
  );
}
