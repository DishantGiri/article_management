"use client";

import React from "react";
import { motion, useTransform, type MotionValue } from "motion/react";
import {
  CheckCircle2,
  Clock,
  FileText,
  Globe,
  Link2,
  Package,
  Search,
  Sparkles,
} from "lucide-react";
import {
  DEMO_DESTINATIONS,
  DEMO_PRODUCTS,
  OVERVIEW_METRICS,
  type WorkflowSceneId,
} from "./signinFixtures";

interface PreviewScenesProps {
  activeScene: WorkflowSceneId;
  scrollProgress: MotionValue<number>;
  prefersReducedMotion: boolean;
}

export default function PreviewScenes({
  activeScene,
  scrollProgress,
  prefersReducedMotion,
}: PreviewScenesProps) {
  // Overview (0.00 -> 0.38): chart draws 0.10 -> 0.31, ring settles 0.14 -> 0.33
  const chartPathLength = useTransform(scrollProgress, [0.10, 0.31], [0.42, 1]);
  const amberPathLength = useTransform(scrollProgress, [0.12, 0.30], [0.45, 1]);
  const dotOpacity = useTransform(scrollProgress, [0.27, 0.32], [0, 1]);
  const dotScale = useTransform(scrollProgress, [0.27, 0.32], [0.4, 1]);
  const ringRatio = useTransform(scrollProgress, [0.14, 0.33], [0.62, 37 / 48]);

  // Products (0.38 -> 0.59): highlight Cedar Desk Lamp + High interest badge 0.44 -> 0.54
  const highlightOpacity = useTransform(scrollProgress, [0.42, 0.50], [0, 1]);
  const badgeScale = useTransform(scrollProgress, [0.45, 0.53], [0.85, 1]);

  // Articles (0.59 -> 0.78): resolve note + In review -> Approved 0.66 -> 0.75
  const reviewProgress = useTransform(scrollProgress, [0.66, 0.75], [0, 1]);
  const inReviewOpacity = useTransform(reviewProgress, [0, 0.5, 1], [1, 0.35, 0]);
  const approvedOpacity = useTransform(reviewProgress, [0, 0.5, 1], [0, 0.65, 1]);

  // Links (0.78 -> 1.00): sequential 3 regional checks + progress bar + completion badge
  const check1Opacity = useTransform(scrollProgress, [0.82, 0.86], [0.35, 1]);
  const check2Opacity = useTransform(scrollProgress, [0.85, 0.89], [0.35, 1]);
  const check3Opacity = useTransform(scrollProgress, [0.88, 0.92], [0.35, 1]);
  const linkProgressScaleX = useTransform(scrollProgress, [0.82, 0.93], [0.1, 1]);
  const linksDoneOpacity = useTransform(scrollProgress, [0.91, 0.95], [0, 1]);

  const ringCircumference = 2 * Math.PI * 32;
  const ringDasharray = useTransform(
    ringRatio,
    (r) => `${(r * ringCircumference).toFixed(1)} ${ringCircumference.toFixed(1)}`
  );

  if (activeScene === "overview") {
    return (
      <div className="space-y-2.5 sm:space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5">
          {OVERVIEW_METRICS.map((m, idx) => {
            const Icon =
              m.id === "products"
                ? Package
                : m.id === "articles"
                ? FileText
                : m.id === "links"
                ? Link2
                : Clock;
            const iconColor =
              m.tone === "blue"
                ? "text-sky-500 bg-sky-500/12"
                : m.tone === "emerald"
                ? "text-emerald-500 bg-emerald-500/12"
                : m.tone === "violet"
                ? "text-violet-500 bg-violet-500/12"
                : "text-amber-500 bg-amber-500/12";
            return (
              <div
                key={m.id}
                className={`rounded-xl border p-2 sm:p-2.5 ${
                  idx >= 2 ? "hidden sm:block" : ""
                }`}
                style={{
                  backgroundColor: "var(--af-surface)",
                  borderColor: "var(--af-border)",
                }}
              >
                <div className="flex items-center justify-between gap-1.5 mb-1">
                  <span
                    className="text-[10px] sm:text-[11px] font-medium truncate"
                    style={{ color: "var(--af-muted)" }}
                  >
                    {m.label}
                  </span>
                  <span
                    className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${iconColor}`}
                  >
                    <Icon className="w-3 h-3" />
                  </span>
                </div>
                <p className="text-sm sm:text-base font-bold tabular-nums leading-tight">
                  {m.value}
                </p>
                <p
                  className="text-[9.5px] sm:text-[10px] mt-0.5 tabular-nums"
                  style={{ color: "var(--af-muted)" }}
                >
                  {m.sub}
                </p>
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div
            className="sm:col-span-7 rounded-xl border p-2.5 sm:p-3 flex flex-col justify-between"
            style={{
              backgroundColor: "var(--af-surface)",
              borderColor: "var(--af-border)",
            }}
          >
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <div>
                <p className="text-[11px] sm:text-xs font-semibold">Monthly productivity</p>
                <p className="text-[9.5px]" style={{ color: "var(--af-muted)" }}>
                  Published articles vs. queued reviews
                </p>
              </div>
              <div className="flex items-center gap-2.5 text-[9.5px]" style={{ color: "var(--af-muted)" }}>
                <span className="inline-flex items-center gap-1">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: "var(--af-stroke)" }}
                  />
                  Published
                </span>
                <span className="inline-flex items-center gap-1">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: "var(--af-amber)" }}
                  />
                  In review
                </span>
              </div>
            </div>

            <svg
              viewBox="0 0 360 118"
              className="w-full h-[84px] sm:h-[104px] overflow-visible"
              aria-hidden="true"
            >
              <line x1="0" y1="26" x2="360" y2="26" stroke="currentColor" strokeOpacity="0.08" strokeDasharray="3 3" />
              <line x1="0" y1="58" x2="360" y2="58" stroke="currentColor" strokeOpacity="0.08" strokeDasharray="3 3" />
              <line x1="0" y1="90" x2="360" y2="90" stroke="currentColor" strokeOpacity="0.08" strokeDasharray="3 3" />

              <motion.path
                d="M 10 88 C 70 84, 115 76, 175 79 C 235 82, 290 70, 346 66"
                fill="none"
                stroke="var(--af-amber)"
                strokeWidth="2"
                strokeLinecap="round"
                strokeOpacity="0.78"
                style={prefersReducedMotion ? undefined : { pathLength: amberPathLength }}
              />

              <motion.path
                d="M 10 92 C 62 82, 110 64, 172 56 C 232 48, 282 32, 346 18"
                fill="none"
                stroke="var(--af-stroke)"
                strokeWidth="2.8"
                strokeLinecap="round"
                style={prefersReducedMotion ? undefined : { pathLength: chartPathLength }}
              />

              <motion.circle
                cx="346"
                cy="18"
                r="4"
                fill="var(--af-stroke)"
                style={prefersReducedMotion ? undefined : { opacity: dotOpacity, scale: dotScale }}
              />
              <motion.circle
                cx="346"
                cy="18"
                r="7.5"
                fill="var(--af-stroke)"
                fillOpacity="0.2"
                style={prefersReducedMotion ? undefined : { opacity: dotOpacity, scale: dotScale }}
              />

              <g fill="currentColor" fillOpacity="0.45" fontSize="9">
                <text x="8" y="112">Wk 1</text>
                <text x="116" y="112">Wk 2</text>
                <text x="226" y="112">Wk 3</text>
                <text x="330" y="112">Wk 4</text>
              </g>
            </svg>
          </div>

          <div
            className="hidden sm:flex sm:col-span-5 rounded-xl border p-2.5 sm:p-3 flex-col justify-between"
            style={{
              backgroundColor: "var(--af-surface)",
              borderColor: "var(--af-border)",
            }}
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold">Article pipeline</p>
              <span
                className="text-[10px] font-medium tabular-nums"
                style={{ color: "var(--af-muted)" }}
              >
                48 total
              </span>
            </div>

            <div className="flex items-center gap-3 my-auto py-1">
              <div className="relative w-[78px] h-[78px] shrink-0">
                <svg viewBox="0 0 84 84" className="w-full h-full -rotate-90" aria-hidden="true">
                  <circle
                    cx="42"
                    cy="42"
                    r="32"
                    fill="none"
                    stroke="var(--af-amber)"
                    strokeWidth="9"
                    strokeOpacity="0.85"
                  />
                  <motion.circle
                    cx="42"
                    cy="42"
                    r="32"
                    fill="none"
                    stroke="var(--af-stroke)"
                    strokeWidth="9"
                    strokeLinecap="round"
                    style={
                      prefersReducedMotion
                        ? {
                            strokeDasharray: `${((37 / 48) * ringCircumference).toFixed(1)} ${ringCircumference.toFixed(1)}`,
                          }
                        : { strokeDasharray: ringDasharray }
                    }
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-sm font-bold tabular-nums">77%</span>
                  <span className="text-[9px]" style={{ color: "var(--af-muted)" }}>
                    Done
                  </span>
                </div>
              </div>

              <div className="space-y-2 text-[11px] flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: "var(--af-stroke)" }}
                    />
                    <span>Completed</span>
                  </span>
                  <span className="font-bold tabular-nums">37</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: "var(--af-amber)" }}
                    />
                    <span>In review</span>
                  </span>
                  <span className="font-bold tabular-nums">11</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (activeScene === "products") {
    return (
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[10.5px] font-semibold">
            <span
              className="px-2.5 py-1 rounded-lg border"
              style={{
                backgroundColor: "var(--af-surface)",
                borderColor: "var(--af-border)",
              }}
            >
              All products
            </span>
            <span
              className="px-2.5 py-1 rounded-lg opacity-75"
              style={{ color: "var(--af-muted)" }}
            >
              Types &amp; categories
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[10px]" style={{ color: "var(--af-muted)" }}>
            <span
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border"
              style={{
                backgroundColor: "var(--af-surface)",
                borderColor: "var(--af-border)",
              }}
            >
              <Search className="w-2.5 h-2.5" /> Search
            </span>
            <span
              className="hidden sm:inline-flex px-2 py-1 rounded-lg border"
              style={{
                backgroundColor: "var(--af-surface)",
                borderColor: "var(--af-border)",
              }}
            >
              Status: Active
            </span>
            <span
              className="hidden sm:inline-flex px-2 py-1 rounded-lg border"
              style={{
                backgroundColor: "var(--af-surface)",
                borderColor: "var(--af-border)",
              }}
            >
              Site: All
            </span>
          </div>
        </div>

        <div
          className="rounded-xl border overflow-hidden"
          style={{
            backgroundColor: "var(--af-surface)",
            borderColor: "var(--af-border)",
          }}
        >
          <div
            className="grid grid-cols-12 px-3 py-2 text-[10px] font-semibold border-b"
            style={{ borderColor: "var(--af-border)", color: "var(--af-muted)" }}
          >
            <span className="col-span-5 sm:col-span-4">Product</span>
            <span className="col-span-3 sm:col-span-3">Availability</span>
            <span className="hidden sm:block sm:col-span-2">Category</span>
            <span className="col-span-4 sm:col-span-3 text-right">Trend</span>
          </div>

          {DEMO_PRODUCTS.map((p) => (
            <div
              key={p.id}
              className="relative grid grid-cols-12 items-center px-3 py-2.5 text-[11px] border-b last:border-b-0"
              style={{ borderColor: "var(--af-border)" }}
            >
              {p.isHighlighted && (
                <motion.span
                  style={prefersReducedMotion ? undefined : { opacity: highlightOpacity }}
                  className="absolute inset-0 bg-emerald-500/10 pointer-events-none"
                  aria-hidden="true"
                />
              )}
              <span className="relative col-span-5 sm:col-span-4 font-semibold truncate pr-2">
                {p.name}
              </span>
              <span className="relative col-span-3 sm:col-span-3 flex items-center gap-1">
                {p.sites.map((ok, i) => (
                  <span
                    key={i}
                    className="w-2 h-2 rounded-full"
                    style={{
                      backgroundColor: ok ? "var(--af-stroke)" : "var(--af-border)",
                    }}
                  />
                ))}
              </span>
              <span
                className="relative hidden sm:block sm:col-span-2 text-[10.5px] truncate"
                style={{ color: "var(--af-muted)" }}
              >
                {p.category}
              </span>
              <span className="relative col-span-4 sm:col-span-3 text-right">
                <motion.span
                  style={
                    p.isHighlighted && !prefersReducedMotion
                      ? { scale: badgeScale, opacity: highlightOpacity }
                      : undefined
                  }
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-semibold ${
                    p.isHighlighted
                      ? "bg-emerald-500/15 text-[#007A58] dark:text-[#37D5A0]"
                      : "bg-slate-500/10"
                  }`}
                >
                  {p.isHighlighted && <Sparkles className="w-2.5 h-2.5" />}
                  {p.trend}
                </motion.span>
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (activeScene === "articles") {
    return (
      <div className="space-y-2.5">
        <div
          className="rounded-xl border p-3.5 space-y-3"
          style={{
            backgroundColor: "var(--af-surface)",
            borderColor: "var(--af-border)",
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs sm:text-sm font-bold">Cedar Desk Lamp review</p>
              <p className="text-[10.5px] mt-0.5" style={{ color: "var(--af-muted)" }}>
                Compare lumen output, desk clamp range, and dimming presets.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="px-2 py-0.5 rounded-full text-[9.5px] font-semibold bg-slate-500/12">
                Draft v2
              </span>
              <span className="relative inline-grid place-items-center">
                <motion.span
                  style={prefersReducedMotion ? { opacity: 0 } : { opacity: inReviewOpacity }}
                  className="col-start-1 row-start-1 px-2.5 py-0.5 rounded-full text-[9.5px] font-bold bg-amber-500/15 text-[#D97706] dark:text-[#F5A51B]"
                >
                  In review
                </motion.span>
                <motion.span
                  style={prefersReducedMotion ? { opacity: 1 } : { opacity: approvedOpacity }}
                  className="col-start-1 row-start-1 px-2.5 py-0.5 rounded-full text-[9.5px] font-bold bg-emerald-500/15 text-[#007A58] dark:text-[#37D5A0]"
                >
                  Approved
                </motion.span>
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div
              className="rounded-lg border px-3 py-2 flex items-center justify-between"
              style={{
                backgroundColor: "var(--af-surface-soft)",
                borderColor: "var(--af-border)",
              }}
            >
              <div className="flex items-center gap-2">
                <Clock className="w-3.5 h-3.5" style={{ color: "var(--af-highlight)" }} />
                <div>
                  <p className="text-[10px] font-medium" style={{ color: "var(--af-muted)" }}>
                    Writing timer
                  </p>
                  <p className="text-xs font-bold tabular-nums">01:42:18</p>
                </div>
              </div>
              <span className="text-[9.5px] font-semibold px-2 py-0.5 rounded-md bg-black/5 dark:bg-white/10">
                1 revision
              </span>
            </div>

            <div
              className="rounded-lg border px-3 py-2 flex items-start gap-2"
              style={{
                backgroundColor: "var(--af-surface-soft)",
                borderColor: "var(--af-border)",
              }}
            >
              <CheckCircle2
                className="w-3.5 h-3.5 shrink-0 mt-0.5"
                style={{ color: "var(--af-highlight)" }}
              />
              <div className="min-w-0">
                <p className="text-[10px] font-semibold">Reviewer note</p>
                <p className="text-[10.5px] leading-snug" style={{ color: "var(--af-muted)" }}>
                  Add the dimensions to the comparison.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Links scene
  const checkOpacities = [check1Opacity, check2Opacity, check3Opacity];

  return (
    <div className="space-y-2.5">
      <div
        className="rounded-xl border p-3.5 space-y-2.5"
        style={{
          backgroundColor: "var(--af-surface)",
          borderColor: "var(--af-border)",
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold">Cedar Desk Lamp review</p>
            <p className="text-[10px]" style={{ color: "var(--af-muted)" }}>
              Regional affiliate destination verification
            </p>
          </div>
          <motion.span
            style={prefersReducedMotion ? undefined : { opacity: linksDoneOpacity }}
            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[9.5px] font-bold bg-emerald-500/15 text-[#007A58] dark:text-[#37D5A0]"
          >
            <CheckCircle2 className="w-3 h-3" />3 destinations checked
          </motion.span>
        </div>

        <div className="h-1 w-full rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
          <motion.div
            className="h-full origin-left rounded-full"
            style={{
              backgroundColor: "var(--af-stroke)",
              ...(prefersReducedMotion ? {} : { scaleX: linkProgressScaleX }),
            }}
          />
        </div>

        <div className="space-y-1.5">
          {DEMO_DESTINATIONS.map((dest, idx) => (
            <motion.div
              key={dest.region}
              style={{
                backgroundColor: "var(--af-surface-soft)",
                borderColor: "var(--af-border)",
                ...(prefersReducedMotion ? {} : { opacity: checkOpacities[idx] }),
              }}
              className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-[10.5px]"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-black/10 dark:bg-white/10 shrink-0">
                  {dest.region}
                </span>
                <Globe className="w-3 h-3 shrink-0 opacity-60" />
                <span className="truncate font-mono text-[10px]" style={{ color: "var(--af-muted)" }}>
                  {dest.domain}
                </span>
              </div>
              <span className="text-[9.5px] font-semibold text-[#007A58] dark:text-[#37D5A0] shrink-0">
                {dest.status}
              </span>
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  );
}
