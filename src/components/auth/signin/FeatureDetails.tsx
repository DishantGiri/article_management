"use client";

import React, { useRef } from "react";
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";
import { CheckCircle2, Globe, Sparkles } from "lucide-react";
import { FEATURE_TILES } from "./signinFixtures";

const CARD_RANGES: Array<[number, number]> = [
  [0.06, 0.42],
  [0.2, 0.56],
  [0.34, 0.7],
  [0.48, 0.84],
];

export default function FeatureDetails() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const prefersReducedMotion = Boolean(useReducedMotion());

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start 92%", "center 52%"],
  });

  const smooth = useSpring(scrollYProgress, {
    stiffness: 160,
    damping: 26,
    mass: 0.35,
  });

  const headingOpacity = useTransform(smooth, [0, 0.28], [0.15, 1]);
  const headingY = useTransform(smooth, [0, 0.28], [20, 0]);

  // Card 1..4 scrubbed entrance transforms
  const card0Opacity = useTransform(smooth, CARD_RANGES[0], [0.15, 1]);
  const card0Y = useTransform(smooth, CARD_RANGES[0], [28, 0]);
  const card0Scale = useTransform(smooth, CARD_RANGES[0], [0.95, 1]);

  const card1Opacity = useTransform(smooth, CARD_RANGES[1], [0.15, 1]);
  const card1Y = useTransform(smooth, CARD_RANGES[1], [28, 0]);
  const card1Scale = useTransform(smooth, CARD_RANGES[1], [0.95, 1]);

  const card2Opacity = useTransform(smooth, CARD_RANGES[2], [0.15, 1]);
  const card2Y = useTransform(smooth, CARD_RANGES[2], [28, 0]);
  const card2Scale = useTransform(smooth, CARD_RANGES[2], [0.95, 1]);

  const card3Opacity = useTransform(smooth, CARD_RANGES[3], [0.15, 1]);
  const card3Y = useTransform(smooth, CARD_RANGES[3], [28, 0]);
  const card3Scale = useTransform(smooth, CARD_RANGES[3], [0.95, 1]);

  const cardStyles = [
    { opacity: card0Opacity, y: card0Y, scale: card0Scale },
    { opacity: card1Opacity, y: card1Y, scale: card1Scale },
    { opacity: card2Opacity, y: card2Y, scale: card2Scale },
    { opacity: card3Opacity, y: card3Y, scale: card3Scale },
  ];

  // Inner detail micro-animations driven by scroll progress
  const dotOpacity0 = useTransform(smooth, [0.14, 0.26], [0.25, 1]);
  const dotOpacity1 = useTransform(smooth, [0.18, 0.3], [0.25, 1]);
  const dotOpacity2 = useTransform(smooth, [0.22, 0.34], [0.25, 1]);
  const dotOpacity3 = useTransform(smooth, [0.26, 0.38], [0.25, 1]);
  const dotOpacity4 = useTransform(smooth, [0.3, 0.42], [0.25, 1]);
  const dotOpacities = [dotOpacity0, dotOpacity1, dotOpacity2, dotOpacity3, dotOpacity4];

  const timerArcLength = useTransform(smooth, [0.24, 0.58], [0.18, 0.78]);

  const resolvedOpacity = useTransform(smooth, [0.44, 0.66], [0.2, 1]);
  const resolvedScale = useTransform(smooth, [0.44, 0.66], [0.9, 1]);

  const linkCheck0 = useTransform(smooth, [0.54, 0.66], [0.35, 1]);
  const linkCheck1 = useTransform(smooth, [0.62, 0.74], [0.35, 1]);
  const linkCheck2 = useTransform(smooth, [0.7, 0.84], [0.35, 1]);
  const linkCheckOpacities = [linkCheck0, linkCheck1, linkCheck2];

  return (
    <section
      id="features"
      ref={sectionRef}
      aria-labelledby="features-heading"
      className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 scroll-mt-24"
    >
      <motion.div
        style={prefersReducedMotion ? undefined : { opacity: headingOpacity, y: headingY }}
        className="max-w-xl mb-10 sm:mb-12"
      >
        <h2
          id="features-heading"
          className="text-2xl sm:text-4xl font-bold tracking-tight"
        >
          One article, four handoffs.
        </h2>
      </motion.div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6 items-start">
        {FEATURE_TILES.map((tile, idx) => (
          <motion.article
            key={tile.id}
            style={
              prefersReducedMotion
                ? undefined
                : {
                    opacity: cardStyles[idx].opacity,
                    y: cardStyles[idx].y,
                    scale: cardStyles[idx].scale,
                    willChange: "transform, opacity",
                  }
            }
            className={idx % 2 === 1 ? "lg:mt-6" : ""}
          >
            {/* Tightly cropped UI detail card */}
            <div
              className="rounded-2xl border p-4 h-[156px] flex flex-col justify-center mb-3.5 transition-shadow duration-200 hover:shadow-md"
              style={{
                backgroundColor: "var(--af-surface)",
                borderColor: "var(--af-border)",
              }}
              aria-hidden="true"
            >
              {tile.id === "research" && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                    <span>Cedar Desk Lamp</span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] bg-emerald-500/15 text-[#007A58] dark:text-[#37D5A0]">
                      <Sparkles className="w-2.5 h-2.5" /> High interest
                    </span>
                  </div>
                  <div
                    className="flex items-center justify-between text-[11px]"
                    style={{ color: "var(--af-muted)" }}
                  >
                    <span>Site availability</span>
                    <span className="flex items-center gap-1.5">
                      {[true, true, true, false, true].map((ok, i) => (
                        <motion.span
                          key={i}
                          style={{
                            backgroundColor: ok ? "var(--af-stroke)" : "var(--af-border)",
                            ...(prefersReducedMotion ? {} : { opacity: dotOpacities[i] }),
                          }}
                          className="w-2.5 h-2.5 rounded-full"
                        />
                      ))}
                    </span>
                  </div>
                </div>
              )}

              {tile.id === "timers" && (
                <div
                  className="rounded-xl border px-3.5 py-3 flex items-center justify-between"
                  style={{
                    backgroundColor: "var(--af-surface-soft)",
                    borderColor: "var(--af-border)",
                  }}
                >
                  <div className="flex items-center gap-2.5">
                    <svg
                      viewBox="0 0 28 28"
                      className="w-7 h-7 -rotate-90 shrink-0"
                      aria-hidden="true"
                    >
                      <circle
                        cx="14"
                        cy="14"
                        r="11"
                        fill="none"
                        stroke="currentColor"
                        strokeOpacity="0.14"
                        strokeWidth="2.5"
                      />
                      <motion.circle
                        cx="14"
                        cy="14"
                        r="11"
                        fill="none"
                        stroke="var(--af-stroke)"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        style={
                          prefersReducedMotion
                            ? { pathLength: 0.78 }
                            : { pathLength: timerArcLength }
                        }
                      />
                    </svg>
                    <div>
                      <p className="text-[10px]" style={{ color: "var(--af-muted)" }}>
                        Active session
                      </p>
                      <p className="text-sm font-bold tabular-nums">01:42:18</p>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-black/5 dark:bg-white/10">
                    Revision 1
                  </span>
                </div>
              )}

              {tile.id === "review" && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold">Editorial note</span>
                    <motion.span
                      style={
                        prefersReducedMotion
                          ? undefined
                          : { opacity: resolvedOpacity, scale: resolvedScale }
                      }
                      className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-[#007A58] dark:text-[#37D5A0]"
                    >
                      Resolved
                    </motion.span>
                  </div>
                  <div
                    className="rounded-lg border px-2.5 py-2 flex items-start gap-2 text-[11px]"
                    style={{
                      backgroundColor: "var(--af-surface-soft)",
                      borderColor: "var(--af-border)",
                      color: "var(--af-muted)",
                    }}
                  >
                    <CheckCircle2
                      className="w-3.5 h-3.5 shrink-0 mt-0.5"
                      style={{ color: "var(--af-highlight)" }}
                    />
                    <span>Add the dimensions to the comparison.</span>
                  </div>
                </div>
              )}

              {tile.id === "links" && (
                <div className="space-y-1.5">
                  {[
                    { r: "US", d: "shop.example.com" },
                    { r: "UK", d: "store.example.org" },
                    { r: "CA", d: "ca.example.net" },
                  ].map((item, i) => (
                    <motion.div
                      key={item.r}
                      style={{
                        backgroundColor: "var(--af-surface-soft)",
                        borderColor: "var(--af-border)",
                        ...(prefersReducedMotion ? {} : { opacity: linkCheckOpacities[i] }),
                      }}
                      className="flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-[10.5px]"
                    >
                      <span className="inline-flex items-center gap-1.5 min-w-0">
                        <span className="font-bold">{item.r}</span>
                        <Globe className="w-3 h-3 opacity-60 shrink-0" />
                        <span
                          className="truncate font-mono text-[10px]"
                          style={{ color: "var(--af-muted)" }}
                        >
                          {item.d}
                        </span>
                      </span>
                      <span className="text-[#007A58] dark:text-[#37D5A0] font-semibold">
                        OK
                      </span>
                    </motion.div>
                  ))}
                </div>
              )}
            </div>

            <h3 className="text-base font-bold tracking-tight">{tile.title}</h3>
            <p className="text-xs sm:text-sm mt-1 leading-relaxed" style={{ color: "var(--af-muted)" }}>
              {tile.description}
            </p>
          </motion.article>
        ))}
      </div>
    </section>
  );
}
