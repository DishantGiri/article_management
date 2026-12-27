"use client";

import React, { useEffect, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";
import { ArrowDown, Lock } from "lucide-react";
import ArticleFlowLogo from "@/components/ArticleFlowLogo";
import GoogleSignInButton from "./GoogleSignInButton";
import PreviewScenes from "./PreviewScenes";
import { WORKFLOW_TABS, type WorkflowSceneId } from "./signinFixtures";
import styles from "./signin.module.css";

interface ScrollStoryStageProps {
  storyRef: React.RefObject<HTMLDivElement | null>;
  primaryCtaRef: React.Ref<HTMLButtonElement>;
  loading: boolean;
  displayedError: string | null;
  onGoogleSignIn: () => void;
  onStickyCtaChange: (visible: boolean) => void;
}

function sceneForProgress(p: number): WorkflowSceneId {
  if (p < 0.38) return "overview";
  if (p < 0.59) return "products";
  if (p < 0.78) return "articles";
  return "links";
}

export default function ScrollStoryStage({
  storyRef,
  primaryCtaRef,
  loading,
  displayedError,
  onGoogleSignIn,
  onStickyCtaChange,
}: ScrollStoryStageProps) {
  const [activeTab, setActiveTab] = useState<WorkflowSceneId>("overview");
  const [useStickyStage, setUseStickyStage] = useState(false);
  const [heroInteractive, setHeroInteractive] = useState(true);
  const prefersReducedMotion = Boolean(useReducedMotion());

  // Switch to compact normal-flow presentation on <960px width, <660px height, low-end devices, or reduced motion
  useEffect(() => {
    const evaluate = () => {
      const cores = typeof navigator !== "undefined" ? navigator.hardwareConcurrency : 4;
      const saveData =
        typeof navigator !== "undefined"
          ? (navigator as unknown as { connection?: { saveData?: boolean } }).connection?.saveData
          : false;
      const lowEnd = (typeof cores === "number" && cores <= 2) || Boolean(saveData);
      const bigEnough = window.innerWidth >= 960 && window.innerHeight >= 660;
      setUseStickyStage(bigEnough && !prefersReducedMotion && !lowEnd);
    };
    evaluate();
    window.addEventListener("resize", evaluate, { passive: true });
    return () => window.removeEventListener("resize", evaluate);
  }, [prefersReducedMotion]);

  const { scrollYProgress } = useScroll({
    target: storyRef,
    offset: ["start start", "end end"],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 28,
    mass: 0.3,
  });

  useMotionValueEvent(scrollYProgress, "change", (p) => {
    if (!useStickyStage) return;
    const nextScene = sceneForProgress(p);
    setActiveTab((prev) => (prev === nextScene ? prev : nextScene));
    onStickyCtaChange(p > 0.08);
    setHeroInteractive(p < 0.14);
  });

  // Hero copy lifts & fades cleanly between 6% and 20%
  const heroOpacity = useTransform(smoothProgress, [0, 0.06, 0.19], [1, 1, 0]);
  const heroY = useTransform(smoothProgress, [0, 0.06, 0.21], [0, 0, -72]);

  // Single continuous camera move on the laptop (fits cleanly between header and chapter bar)
  const laptopY = useTransform(smoothProgress, [0, 0.05, 0.22, 0.38, 1], [128, 128, 0, 0, 0]);
  const laptopRotateX = useTransform(smoothProgress, [0, 0.05, 0.22, 1], [7, 7, 0, 0]);
  const laptopScale = useTransform(
    smoothProgress,
    [0, 0.22, 0.32, 0.38, 0.46, 0.96, 1],
    [0.78, 0.88, 0.94, 0.94, 0.66, 0.66, 0.68]
  );
  const laptopX = useTransform(
    smoothProgress,
    [0, 0.38, 0.46, 1],
    ["0%", "0%", "16%", "16%"]
  );

  // Left-aligned editorial chapter copy appears only after the laptop clears the left side (0.42 -> 0.47)
  const chapterCopyOpacity = useTransform(smoothProgress, [0.4, 0.46, 0.96, 1], [0, 1, 1, 0.9]);
  const chapterCopyY = useTransform(smoothProgress, [0.4, 0.46], [14, 0]);

  const glowScale = useTransform(smoothProgress, [0, 0.3, 0.7, 1], [0.9, 1.06, 1.02, 0.95]);
  const glowOpacity = useTransform(smoothProgress, [0, 0.2, 0.9, 1], [0.45, 1, 0.9, 0.65]);

  const currentChapter = WORKFLOW_TABS.find((t) => t.id === activeTab) || WORKFLOW_TABS[0];

  const jumpToChapter = (id: WorkflowSceneId) => {
    setActiveTab(id);
    if (!useStickyStage || !storyRef.current) return;
    const chapter = WORKFLOW_TABS.find((t) => t.id === id);
    if (!chapter) return;
    const rect = storyRef.current.getBoundingClientRect();
    const storyStart = window.scrollY + rect.top;
    const travel = Math.max(1, storyRef.current.offsetHeight - window.innerHeight);
    window.scrollTo({
      top: Math.max(0, storyStart + chapter.targetProgress * travel),
      behavior: "smooth",
    });
  };

  const handleExploreWorkflow = () => {
    if (useStickyStage) {
      jumpToChapter("overview");
      setTimeout(() => {
        document.getElementById("workflow-tab-overview")?.focus({ preventScroll: true });
      }, 400);
    } else {
      const el = document.getElementById("workflow-compact");
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
      setTimeout(() => {
        document.getElementById("workflow-tab-overview")?.focus({ preventScroll: true });
      }, 350);
    }
  };

  // Compact / Mobile / Short-screen / Reduced-motion presentation
  if (!useStickyStage) {
    return (
      <div className="w-full">
        {/* Hero */}
        <section className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 pt-5 sm:pt-8 pb-6 sm:pb-8 text-center">
          <h1 className="mx-auto max-w-4xl font-sans tracking-[-0.03em] leading-[1.04] text-[clamp(34px,5.1vw,76px)]">
            <span className="block font-light">From product research</span>
            <span className="block font-bold" style={{ color: "var(--af-highlight)" }}>
              to published articles.
            </span>
          </h1>
          <p
            className="mx-auto mt-4 max-w-2xl text-sm sm:text-base leading-relaxed"
            style={{ color: "var(--af-muted)" }}
          >
            Research products, assign drafts, check affiliate links and track publishing across your sites.
          </p>

          {displayedError && (
            <div
              role="alert"
              className="mx-auto mt-5 max-w-lg rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-left text-xs font-medium text-rose-700 dark:text-rose-200 flex items-start gap-2.5"
            >
              <Lock className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
              <span>{displayedError}</span>
            </div>
          )}

          <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4">
            <GoogleSignInButton
              buttonRef={primaryCtaRef}
              loading={loading}
              onClick={onGoogleSignIn}
            />
            <button
              type="button"
              onClick={handleExploreWorkflow}
              className="inline-flex items-center justify-center gap-2 h-[50px] px-5 rounded-full text-sm font-medium border transition-colors cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-[#15BE89]"
              style={{ borderColor: "var(--af-border)", color: "var(--af-text)" }}
            >
              <span>Explore the workflow</span>
              <ArrowDown className="w-4 h-4 opacity-75" aria-hidden="true" />
            </button>
          </div>

          <p className="mt-3.5 text-xs font-medium" style={{ color: "var(--af-muted)" }}>
            Use your <strong style={{ color: "var(--af-text)" }}>@fishtailinfosolutions.com</strong> Google account.
          </p>
        </section>

        {/* Compact Static Laptop + Accessible Tabs */}
        <section
          id="workflow-compact"
          aria-label="Workspace preview"
          className="relative max-w-[1000px] mx-auto px-3 sm:px-6 pt-2 pb-10 scroll-mt-24"
        >
          <div className="mx-auto w-[94%] rounded-t-[16px] sm:rounded-t-[22px] p-[2px] bg-gradient-to-b from-slate-300/60 via-slate-500/35 to-slate-700/60 dark:from-slate-500/50 dark:via-slate-700/40 dark:to-slate-900/80 shadow-xl">
            <div className="rounded-t-[14px] sm:rounded-t-[20px] bg-[#0B0E12] px-2 pt-2 pb-2 sm:px-3 sm:pt-3 sm:pb-2.5">
              <div className="mx-auto mb-1.5 w-1.5 h-1.5 rounded-full bg-slate-700/90" aria-hidden="true" />
              <div
                className="aspect-[16/10] w-full rounded-[10px] overflow-hidden border flex flex-col"
                style={{ backgroundColor: "var(--af-page)", borderColor: "var(--af-border)" }}
              >
                <div
                  className="px-3 py-1.5 border-b flex items-center justify-between gap-2 shrink-0"
                  style={{ backgroundColor: "var(--af-surface)", borderColor: "var(--af-border)" }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <ArticleFlowLogo variant="icon" size="xs" decorative />
                    <span className="text-[11px] font-semibold truncate">Workspace overview</span>
                  </div>
                  <span
                    className="px-2 py-0.5 rounded-full text-[9.5px] font-medium border shrink-0"
                    style={{
                      backgroundColor: "var(--af-surface-soft)",
                      borderColor: "var(--af-border)",
                      color: "var(--af-muted)",
                    }}
                  >
                    Sample data
                  </span>
                </div>
                <div className="flex-1 p-2 sm:p-3 overflow-hidden flex flex-col justify-center">
                  <PreviewScenes
                    activeScene={activeTab}
                    scrollProgress={smoothProgress}
                    prefersReducedMotion={true}
                  />
                </div>
              </div>
            </div>
          </div>
          <div className="relative mx-auto w-full" aria-hidden="true">
            <div className="mx-auto w-[96%] h-[3px] bg-slate-900" />
            <div className="h-3 rounded-b-[12px] bg-gradient-to-b from-slate-300 via-slate-400 to-slate-500 dark:from-[#262D37] dark:via-[#1C222B] dark:to-[#12161C]" />
          </div>

          <div className="mt-5 flex flex-col items-center gap-2.5">
            <div
              role="tablist"
              aria-label="Workspace scenes"
              className="grid grid-cols-2 sm:inline-flex gap-1.5 p-1.5 rounded-2xl border"
              style={{ backgroundColor: "var(--af-surface)", borderColor: "var(--af-border)" }}
            >
              {WORKFLOW_TABS.map((t) => {
                const selected = t.id === activeTab;
                return (
                  <button
                    key={t.id}
                    id={`workflow-tab-${t.id}`}
                    role="tab"
                    type="button"
                    aria-selected={selected}
                    onClick={() => setActiveTab(t.id)}
                    className="min-h-[44px] px-4 rounded-xl text-xs font-semibold cursor-pointer relative"
                    style={{
                      backgroundColor: selected ? "var(--af-surface-soft)" : "transparent",
                      color: selected ? "var(--af-highlight)" : "var(--af-text)",
                    }}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-center max-w-md px-4" style={{ color: "var(--af-muted)" }}>
              {currentChapter.caption}
            </p>
            <p className="sr-only" aria-live="polite">
              {currentChapter.accessibleSummary}
            </p>
          </div>
        </section>
      </div>
    );
  }

  // Desktop 480svh continuous scroll-driven story
  return (
    <section
      id="workflow"
      aria-label="ArticleFlow product story"
      className="relative w-full min-h-[480svh]"
    >
      <div className="sticky top-0 h-[100svh] w-full flex flex-col justify-between pt-[72px] pb-4 overflow-x-clip">
        {/* Ambient petrol-green glow */}
        <motion.div
          className={`absolute inset-x-0 top-16 bottom-12 ${styles.heroGlow}`}
          style={{ scale: glowScale, opacity: glowOpacity }}
          aria-hidden="true"
        />

        {/* Stage center area */}
        <div className="relative flex-1 max-w-[1240px] w-full mx-auto px-6 lg:px-8 flex items-center justify-center min-h-0">
          {/* Hero Copy Layer (p: 0 -> 0.19) */}
          <motion.div
            style={{ opacity: heroOpacity, y: heroY }}
            className={`absolute inset-x-0 top-3 sm:top-5 text-center px-4 z-20 ${heroInteractive ? "pointer-events-auto" : "pointer-events-none"
              }`}
          >
            <h1 className="mx-auto max-w-4xl font-sans tracking-[-0.03em] leading-[1.04] text-[clamp(38px,4.9vw,76px)]">
              <motion.span
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                className="block font-light"
              >
                From product research
              </motion.span>
              <motion.span
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
                className="block font-bold"
                style={{ color: "var(--af-highlight)" }}
              >
                to published articles.
              </motion.span>
            </h1>

            <p
              className="mx-auto mt-3.5 max-w-2xl text-sm lg:text-base leading-relaxed"
              style={{ color: "var(--af-muted)" }}
            >
              Research products, assign drafts, check affiliate links and track publishing across your sites.
            </p>

            {displayedError && (
              <div
                role="alert"
                className="mx-auto mt-4 max-w-lg rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-left text-xs font-medium text-rose-700 dark:text-rose-200 flex items-start gap-2.5"
              >
                <Lock className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <span>{displayedError}</span>
              </div>
            )}

            <div className="mt-5 flex items-center justify-center gap-4">
              <GoogleSignInButton
                buttonRef={primaryCtaRef}
                loading={loading}
                onClick={onGoogleSignIn}
                tabIndex={heroInteractive ? 0 : -1}
                ariaHidden={!heroInteractive}
              />
              <button
                type="button"
                onClick={handleExploreWorkflow}
                tabIndex={heroInteractive ? 0 : -1}
                aria-hidden={!heroInteractive}
                className="inline-flex items-center justify-center gap-2 h-[50px] px-5 rounded-full text-sm font-medium border transition-colors cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-[#15BE89]"
                style={{ borderColor: "var(--af-border)", color: "var(--af-text)" }}
              >
                <span>Explore the workflow</span>
                <ArrowDown className="w-4 h-4 opacity-75" aria-hidden="true" />
              </button>
            </div>

            <p className="mt-3 text-xs font-medium" style={{ color: "var(--af-muted)" }}>
              Use your <strong style={{ color: "var(--af-text)" }}>@fishtailinfosolutions.com</strong> Google account.
            </p>
          </motion.div>

          {/* Left-Aligned Chapter Narrative (visible after laptop clears left side, p >= 0.42) */}
          <motion.div
            style={{ opacity: chapterCopyOpacity, y: chapterCopyY }}
            className="hidden lg:block absolute left-8 w-[30%] max-w-[340px] z-10 pointer-events-none"
            aria-hidden={activeTab === "overview"}
          >
            <AnimatePresence mode="wait" initial={false}>
              {activeTab !== "overview" && (
                <motion.div
                  key={currentChapter.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="space-y-2.5 min-h-[130px]"
                >
                  <p
                    className="text-xs font-bold uppercase tracking-[0.14em]"
                    style={{ color: "var(--af-highlight)" }}
                  >
                    {currentChapter.num} · {currentChapter.label}
                  </p>
                  <h2 className="text-3xl font-bold tracking-tight leading-tight">
                    {currentChapter.headline}
                  </h2>
                  <p className="text-sm leading-relaxed" style={{ color: "var(--af-muted)" }}>
                    {currentChapter.caption}
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>

          {/* Unified Graphite 16:10 Laptop (never remounts!) */}
          <div className={`w-full flex justify-center ${styles.laptopStage}`}>
            <motion.div
              style={{
                y: laptopY,
                x: laptopX,
                scale: laptopScale,
                rotateX: laptopRotateX,
                transformOrigin: "50% 82%",
                willChange: "transform",
              }}
              className="w-full max-w-[min(74vw,820px)] xl:max-w-[min(72vw,880px)]"
            >
              <div className="mx-auto w-[94%] rounded-t-[20px] p-[2px] bg-gradient-to-b from-slate-300/60 via-slate-500/35 to-slate-700/60 dark:from-slate-500/50 dark:via-slate-700/40 dark:to-slate-900/80 shadow-2xl">
                <div className="rounded-t-[18px] bg-[#0B0E12] px-3 pt-2.5 pb-2.5">
                  <div
                    className="mx-auto mb-2 w-1.5 h-1.5 rounded-full bg-slate-700/90 ring-1 ring-slate-600/40"
                    aria-hidden="true"
                  />
                  <div
                    className="aspect-[16/10] w-full rounded-[11px] overflow-hidden border flex flex-col"
                    style={{
                      backgroundColor: "var(--af-page)",
                      borderColor: "var(--af-border)",
                      color: "var(--af-text)",
                    }}
                  >
                    <div
                      className="px-4 py-2 border-b flex items-center justify-between gap-2 shrink-0"
                      style={{
                        backgroundColor: "var(--af-surface)",
                        borderColor: "var(--af-border)",
                      }}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <ArticleFlowLogo variant="icon" size="xs" decorative />
                        <span className="text-xs font-semibold truncate">
                          Workspace overview
                        </span>
                      </div>
                      <span
                        className="px-2 py-0.5 rounded-full text-[9.5px] font-medium border shrink-0"
                        style={{
                          backgroundColor: "var(--af-surface-soft)",
                          borderColor: "var(--af-border)",
                          color: "var(--af-muted)",
                        }}
                      >
                        Sample data
                      </span>
                    </div>

                    <div className="flex-1 p-3.5 overflow-hidden flex flex-col justify-center">
                      <AnimatePresence mode="wait" initial={false}>
                        <motion.div
                          key={activeTab}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                        >
                          <PreviewScenes
                            activeScene={activeTab}
                            scrollProgress={smoothProgress}
                            prefersReducedMotion={false}
                          />
                        </motion.div>
                      </AnimatePresence>
                    </div>
                  </div>
                </div>
              </div>

              {/* Hinge + Wider Base */}
              <div className="relative mx-auto w-full" aria-hidden="true">
                <div className="mx-auto w-[96%] h-[4px] bg-gradient-to-b from-slate-800 to-slate-950" />
                <div className="relative h-3.5 rounded-b-[16px] bg-gradient-to-b from-slate-300 via-slate-400 to-slate-500 dark:from-[#262D37] dark:via-[#1C222B] dark:to-[#12161C] border-t border-white/25 dark:border-white/10 shadow-[0_18px_36px_-14px_rgba(0,0,0,0.45)]">
                  <div className="mx-auto w-20 h-1.5 rounded-b-md bg-slate-500/45 dark:bg-black/45" />
                </div>
                <div className="mx-auto w-[86%] h-4 -mt-1 rounded-full bg-black/20 dark:bg-black/50 blur-md" />
              </div>
            </motion.div>
          </div>
        </div>

        {/* Bottom Chapter Shortcuts + Skip Tour */}
        <div className="relative z-20 max-w-[1240px] w-full mx-auto px-6 flex items-center justify-between gap-4 pt-3">
          <div className="hidden sm:block w-24" aria-hidden="true" />

          <nav
            aria-label="Workflow chapters"
            className="inline-flex items-center gap-1 p-1 rounded-2xl border mx-auto"
            style={{
              backgroundColor: "var(--af-surface)",
              borderColor: "var(--af-border)",
            }}
          >
            {WORKFLOW_TABS.map((t) => {
              const selected = t.id === activeTab;
              return (
                <button
                  key={t.id}
                  id={`workflow-tab-${t.id}`}
                  type="button"
                  aria-current={selected ? "step" : undefined}
                  onClick={() => jumpToChapter(t.id)}
                  className="min-h-[44px] px-4 rounded-xl text-xs font-semibold transition-colors cursor-pointer relative focus-visible:outline-2 focus-visible:outline-[#15BE89]"
                  style={{
                    color: selected ? "var(--af-highlight)" : "var(--af-text)",
                  }}
                >
                  {selected && (
                    <motion.span
                      layoutId="story-chapter-pill"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-xl shadow-xs"
                      style={{ backgroundColor: "var(--af-surface-soft)" }}
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">{t.label}</span>
                  {selected && (
                    <motion.span
                      layoutId="story-chapter-indicator"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className="absolute inset-x-3 bottom-1.5 h-[2px] rounded-full z-10"
                      style={{ backgroundColor: "var(--af-stroke)" }}
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          <a
            href="#features"
            className="text-xs font-medium hover:underline shrink-0 w-24 text-right py-2 focus-visible:outline-2 focus-visible:outline-[#15BE89] rounded"
            style={{ color: "var(--af-muted)" }}
          >
            Skip tour &rarr;
          </a>
        </div>

        <p className="sr-only" aria-live="polite">
          {currentChapter.accessibleSummary}
        </p>
      </div>
    </section>
  );
}
