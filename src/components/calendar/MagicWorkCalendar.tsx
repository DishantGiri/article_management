"use client";

import React, {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  List,
  Play,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import { BS_MONTH_NAMES_EN } from "@/lib/bs-date";
import {
  buildMonthGridWeeks,
  getDayAttendanceStatus,
  getDayCellCountDisplay,
  resolveDayVisualMoments,
  splitMonthYearLabel,
  type CalendarDayRecord,
  type VisualCalendarMoment,
} from "@/lib/calendar-work-helpers";
import type {
  CalendarEffectName,
  Fx,
  SoundApi,
} from "@/lib/magic-calendar-effects";

const WEEKDAYS_SHORT = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const AD_MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const EFFECT_LIST: Array<{ value: CalendarEffectName; label: string }> = [
  { value: "snow", label: "Snow" },
  { value: "fireworks", label: "Fireworks" },
  { value: "confetti", label: "Confetti" },
  { value: "hearts", label: "Hearts" },
  { value: "bats", label: "Bats" },
  { value: "lights", label: "Lights" },
  { value: "colours", label: "Colours" },
  { value: "petals", label: "Petals" },
  { value: "balloons", label: "Balloons" },
  { value: "lanterns", label: "Lanterns" },
  { value: "crescent", label: "Crescent" },
  { value: "candles", label: "Candles" },
  { value: "kites", label: "Kites" },
  { value: "eggs", label: "Eggs" },
  { value: "bonfire", label: "Bonfire" },
  { value: "splash", label: "Splash" },
  { value: "glitter", label: "Glitter" },
];

export interface MagicWorkCalendarProps {
  calendarMode: "BS" | "AD";
  currentMonthKey: string; // YYYY-MM
  monthLabel: string;
  secondaryMonthLabel?: string;
  days: CalendarDayRecord[];
  selectedDateKey: string | null;
  extraMoments?: VisualCalendarMoment[];
  onSelectDate: (day: CalendarDayRecord) => void;
  onChangeMode: (mode: "BS" | "AD") => void;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onTodayMonth: () => void;
  onJumpToMonth: (monthKey: string) => void;
}

export default function MagicWorkCalendar({
  calendarMode,
  currentMonthKey,
  monthLabel,
  secondaryMonthLabel,
  days,
  selectedDateKey,
  extraMoments = [],
  onSelectDate,
  onChangeMode,
  onPrevMonth,
  onNextMonth,
  onTodayMonth,
  onJumpToMonth,
}: MagicWorkCalendarProps) {
  const instanceId = useId();
  const prefersReducedMotion = Boolean(useReducedMotion());

  const [viewLayout, setViewLayout] = useState<"month" | "agenda">("month");
  const [navDir, setNavDir] = useState<number>(0);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [selectedEffect, setSelectedEffect] =
    useState<CalendarEffectName>("fireworks");
  const [activeSceneBg, setActiveSceneBg] = useState<string | null>(null);
  const [isPlayingFx, setIsPlayingFx] = useState(false);
  const [focusDayKey, setFocusDayKey] = useState<string | null>(selectedDateKey);

  const stageRef = useRef<HTMLDivElement>(null);
  const backCanvasRef = useRef<HTMLCanvasElement>(null);
  const frontCanvasRef = useRef<HTMLCanvasElement>(null);
  const cellRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const pickerRef = useRef<HTMLDivElement>(null);

  // Canvas animation refs (no per-frame React state updates)
  const fxListRef = useRef<Fx[]>([]);
  const rafRef = useRef<number>(0);
  const runningRef = useRef<boolean>(false);
  const soundEnabledRef = useRef<boolean>(soundEnabled);
  const selectedKeyRef = useRef<string | null>(selectedDateKey);
  const playbackStartRef = useRef<number>(0);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    selectedKeyRef.current = selectedDateKey;
  }, [selectedDateKey]);

  const { monthName, year } = useMemo(
    () => splitMonthYearLabel(monthLabel),
    [monthLabel]
  );

  const weeks = useMemo(() => buildMonthGridWeeks(days), [days]);

  const momentsByDate = useMemo(() => {
    const map = new Map<string, VisualCalendarMoment[]>();
    for (const d of days) {
      const m = resolveDayVisualMoments(d.date, extraMoments);
      if (m.length > 0) map.set(d.date, m);
    }
    return map;
  }, [days, extraMoments]);

  const selectedMoments = useMemo(() => {
    if (!selectedDateKey) return [];
    return momentsByDate.get(selectedDateKey) ?? [];
  }, [momentsByDate, selectedDateKey]);

  const activeMomentTitle =
    selectedMoments.length > 0 ? selectedMoments[0].title : "Date effects";

  // Close month/year picker on outside click or Escape
  useEffect(() => {
    if (!pickerOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPickerOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [pickerOpen]);

  // Clear canvases & stop animation cleanly
  const stopEffect = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    runningRef.current = false;
    fxListRef.current = [];
    setIsPlayingFx(false);
    setActiveSceneBg(null);

    const stage = stageRef.current;
    for (const c of [frontCanvasRef.current, backCanvasRef.current]) {
      if (!c) continue;
      const g = c.getContext("2d");
      if (g && stage) {
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, c.width, c.height);
      }
    }
  }, []);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) stopEffect();
    };
    const onResize = () => {
      if (runningRef.current) stopEffect();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("resize", onResize);
      stopEffect();
    };
  }, [stopEffect]);

  const playEffect = useCallback(
    async (
      effectName: CalendarEffectName,
      originDateKey?: string | null
    ) => {
      const targetKeyAtStart = originDateKey ?? selectedKeyRef.current;
      stopEffect();

      if (prefersReducedMotion) {
        // Reduced motion: static scene tint only, no particles or automatic sound
        try {
          const mod = await import("@/lib/magic-calendar-effects");
          if (targetKeyAtStart && selectedKeyRef.current !== targetKeyAtStart) return;
          setActiveSceneBg(mod.SCENES[effectName]?.bg ?? null);
          setIsPlayingFx(true);
        } catch {
          // Graceful fallback if chunk fails
        }
        return;
      }

      try {
        const mod = await import("@/lib/magic-calendar-effects");
        if (targetKeyAtStart && selectedKeyRef.current !== targetKeyAtStart) {
          return; // Discard late import if selection changed
        }
        const stage = stageRef.current;
        const front = frontCanvasRef.current;
        const back = backCanvasRef.current;
        if (!stage || !front || !back) return;

        if (soundEnabledRef.current) {
          mod.unlockCalendarAudio();
        }

        const W = stage.clientWidth;
        const H = stage.clientHeight;
        let ox = W / 2;
        let oy = H / 2;
        const cell = targetKeyAtStart
          ? cellRefs.current.get(targetKeyAtStart)
          : null;
        if (cell) {
          const sr = stage.getBoundingClientRect();
          const cr = cell.getBoundingClientRect();
          ox = cr.left - sr.left + cr.width / 2;
          oy = cr.top - sr.top + cr.height / 2;
        }

        const sfx: SoundApi = mod.createCalendarSound(
          () => soundEnabledRef.current,
          0.35
        );
        const lowEndDensity =
          typeof navigator !== "undefined" &&
          navigator.hardwareConcurrency &&
          navigator.hardwareConcurrency <= 4
            ? 0.65
            : 1;

        const fx = mod.MAKERS[effectName]({
          W,
          H,
          ox,
          oy,
          sfx,
          still: false,
          density: lowEndDensity,
          o: {},
        });

        fxListRef.current = [fx];
        playbackStartRef.current = performance.now();
        setActiveSceneBg(mod.SCENES[effectName]?.bg ?? null);
        setIsPlayingFx(true);
        runningRef.current = true;

        let last = performance.now();
        const frame = (now: number) => {
          if (!runningRef.current || document.hidden) {
            stopEffect();
            return;
          }
          const dt = Math.min(0.05, (now - last) / 1000);
          last = now;
          const elapsedSec = (now - playbackStartRef.current) / 1000;

          // Auto-fade final 650ms and stop after ~4.5s
          if (elapsedSec > 3.85) {
            fxListRef.current.forEach((f) => {
              f.dying = true;
            });
          }

          const dpr = Math.min(2, window.devicePixelRatio || 1);
          const cw = stage.clientWidth;
          const ch = stage.clientHeight;
          for (const c of [front, back]) {
            const targetW = Math.round(cw * dpr);
            const targetH = Math.round(ch * dpr);
            if (c.width !== targetW || c.height !== targetH) {
              c.width = targetW;
              c.height = targetH;
            }
          }
          const gf = front.getContext("2d");
          const gb = back.getContext("2d");
          if (!gf || !gb) {
            stopEffect();
            return;
          }
          for (const ctx of [gf, gb]) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, cw, ch);
          }

          const list = fxListRef.current;
          for (let i = list.length - 1; i >= 0; i--) {
            const f = list[i];
            if (f.dying) f.alpha -= dt * 1.54; // ~650ms fade
            const alive = dt > 0 ? f.step(dt) : true;
            if (!alive || f.alpha <= 0 || elapsedSec >= 4.55) {
              list.splice(i, 1);
            }
          }
          for (const f of list) {
            if (f.back) {
              gb.save();
              f.back(gb, Math.max(0, f.alpha));
              gb.restore();
            }
            gf.save();
            f.draw(gf, Math.max(0, f.alpha));
            gf.restore();
          }

          if (list.length > 0) {
            rafRef.current = requestAnimationFrame(frame);
          } else {
            stopEffect();
          }
        };

        rafRef.current = requestAnimationFrame(frame);
      } catch {
        stopEffect();
      }
    },
    [prefersReducedMotion, stopEffect]
  );

  const handleToggleMute = async () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    if (!next) {
      try {
        const mod = await import("@/lib/magic-calendar-effects");
        mod.suspendCalendarAudio();
      } catch {
        // Ignore
      }
    } else {
      try {
        const mod = await import("@/lib/magic-calendar-effects");
        mod.unlockCalendarAudio();
      } catch {
        // Ignore
      }
    }
  };

  const handleSelectTile = (day: CalendarDayRecord) => {
    setFocusDayKey(day.date);
    onSelectDate(day);
    const moments = momentsByDate.get(day.date) ?? [];
    if (moments.length > 0) {
      const fxName = moments[0].effect as CalendarEffectName;
      setSelectedEffect(fxName);
      void playEffect(fxName, day.date);
    } else {
      stopEffect();
    }
  };

  const handleDayKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    dayIndex: number
  ) => {
    if (e.key === "Escape") {
      stopEffect();
      return;
    }
    const deltaMap: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    const delta = deltaMap[e.key];
    if (delta !== undefined) {
      e.preventDefault();
      const nextIdx = Math.max(0, Math.min(days.length - 1, dayIndex + delta));
      const target = days[nextIdx];
      if (target) {
        setFocusDayKey(target.date);
        cellRefs.current.get(target.date)?.focus();
      }
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const current = days[dayIndex];
      if (current) handleSelectTile(current);
    }
  };

  // Month/Year Picker options
  const [pickerYear, pickerMonth] = currentMonthKey.split("-").map(Number);
  const yearChoices = useMemo(() => {
    const base = pickerYear || (calendarMode === "BS" ? 2083 : 2026);
    return Array.from({ length: 7 }, (_, i) => base - 3 + i).filter((y) =>
      calendarMode === "BS" ? y >= 2000 && y <= 2090 : y >= 2020 && y <= 2035
    );
  }, [pickerYear, calendarMode]);

  return (
    <div
      ref={stageRef}
      className={`relative rounded-[24px] overflow-hidden border select-none transition-colors ${
        activeSceneBg
          ? "bg-[#050505] text-[#F7F7FA] border-white/10 shadow-2xl"
          : "bg-white dark:bg-[#050505] text-slate-900 dark:text-[#F7F7FA] border-slate-200 dark:border-white/10 shadow-sm dark:shadow-2xl"
      }`}
      style={{ fontFeatureSettings: '"tnum" 1, "ss01" 1' }}
    >
      {/* Animated Scene Backdrop */}
      <AnimatePresence>
        {activeSceneBg && (
          <motion.div
            key={activeSceneBg}
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0.15 : 0.6 }}
            className="absolute inset-0 pointer-events-none"
            style={{ background: activeSceneBg }}
          />
        )}
      </AnimatePresence>

      {/* Back Canvas (behind tiles) */}
      <canvas
        ref={backCanvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      />

      <div className="relative z-10 p-4 sm:p-6 space-y-5">
        {/* ── Calendar Toolbar ── */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Left: Uppercase Month + Year + Secondary Range */}
          <div className="relative" ref={pickerRef}>
            <button
              type="button"
              onClick={() => setPickerOpen((v) => !v)}
              aria-expanded={pickerOpen}
              aria-label={`Select month and year, currently ${monthLabel}`}
              className="text-left group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 rounded-lg px-1 -mx-1"
            >
              <div className="h-9 overflow-hidden relative min-w-[200px]">
                <AnimatePresence mode="popLayout" initial={false} custom={navDir}>
                  <motion.h2
                    key={`${calendarMode}-${currentMonthKey}`}
                    custom={navDir}
                    initial={
                      prefersReducedMotion
                        ? { opacity: 0 }
                        : { opacity: 0, y: navDir * 18 }
                    }
                    animate={{ opacity: 1, y: 0 }}
                    exit={
                      prefersReducedMotion
                        ? { opacity: 0 }
                        : { opacity: 0, y: -navDir * 18 }
                    }
                    transition={{ type: "spring", stiffness: 360, damping: 34 }}
                    className="text-2xl sm:text-[26px] tracking-tight leading-9 flex items-baseline gap-2"
                    aria-live="polite"
                  >
                    <span
                      className={`font-bold ${
                        activeSceneBg
                          ? "text-[#F7F7FA]"
                          : "text-slate-900 dark:text-[#F7F7FA]"
                      }`}
                    >
                      {monthName}
                    </span>
                    <span
                      className={`font-light ${
                        activeSceneBg
                          ? "text-[#A7A8B1]"
                          : "text-slate-500 dark:text-[#A7A8B1]"
                      }`}
                    >
                      {year}
                    </span>
                  </motion.h2>
                </AnimatePresence>
              </div>
              {secondaryMonthLabel && (
                <p
                  className={`text-xs font-medium mt-0.5 ${
                    activeSceneBg
                      ? "text-[#A7A8B1]"
                      : "text-slate-500 dark:text-[#A7A8B1]"
                  }`}
                >
                  {secondaryMonthLabel}
                </p>
              )}
            </button>

            {/* Month & Year Picker Popover */}
            {pickerOpen && (
              <div className="absolute left-0 mt-2 w-72 z-40 rounded-2xl bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/15 shadow-2xl p-3 space-y-3">
                <div className="flex items-center justify-between gap-1 overflow-x-auto pb-1">
                  {yearChoices.map((y) => (
                    <button
                      key={y}
                      type="button"
                      onClick={() => {
                        stopEffect();
                        onJumpToMonth(
                          `${y}-${String(pickerMonth || 1).padStart(2, "0")}`
                        );
                      }}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                        y === pickerYear
                          ? "bg-slate-900 text-white dark:bg-[#F4F4F5] dark:text-[#101012]"
                          : "text-slate-600 hover:bg-slate-100 dark:text-[#A7A8B1] dark:hover:bg-[#2C2C2F]"
                      }`}
                    >
                      {y}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(calendarMode === "BS"
                    ? BS_MONTH_NAMES_EN
                    : AD_MONTH_NAMES
                  ).map((mName, idx) => {
                    const mNum = idx + 1;
                    const active = mNum === pickerMonth;
                    return (
                      <button
                        key={mName}
                        type="button"
                        onClick={() => {
                          stopEffect();
                          onJumpToMonth(
                            `${pickerYear}-${String(mNum).padStart(2, "0")}`
                          );
                          setPickerOpen(false);
                        }}
                        className={`px-2 py-1.5 rounded-lg text-xs font-semibold truncate cursor-pointer ${
                          active
                            ? "bg-slate-900 text-white dark:bg-[#F4F4F5] dark:text-[#101012]"
                            : "bg-slate-100 text-slate-800 hover:bg-slate-200 dark:bg-[#1F1F21] dark:text-[#F7F7FA] dark:hover:bg-[#2C2C2F]"
                        }`}
                      >
                        {mName.slice(0, 3)}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Right: BS/AD + Month/Agenda + Prev / Current Month / Next */}
          <div className="flex flex-wrap items-center gap-2">
            {/* BS / AD Toggle */}
            <div
              role="group"
              aria-label="Calendar system"
              className={`inline-flex items-center p-0.5 rounded-xl border ${
                activeSceneBg
                  ? "bg-[#1F1F21] border-white/10"
                  : "bg-slate-100 dark:bg-[#1F1F21] border-slate-200 dark:border-white/10"
              }`}
            >
              {(["BS", "AD"] as const).map((m) => {
                const active = calendarMode === m;
                return (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      stopEffect();
                      onChangeMode(m);
                    }}
                    className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      active
                        ? activeSceneBg
                          ? "bg-[#F4F4F5] text-[#101012]"
                          : "bg-slate-900 text-white dark:bg-[#F4F4F5] dark:text-[#101012]"
                        : activeSceneBg
                          ? "text-[#A7A8B1] hover:text-[#F7F7FA]"
                          : "text-slate-600 hover:text-slate-900 dark:text-[#A7A8B1] dark:hover:text-[#F7F7FA]"
                    }`}
                  >
                    {m}
                  </button>
                );
              })}
            </div>

            {/* Month / Agenda Toggle */}
            <div
              role="group"
              aria-label="Calendar layout"
              className={`inline-flex items-center p-0.5 rounded-xl border ${
                activeSceneBg
                  ? "bg-[#1F1F21] border-white/10"
                  : "bg-slate-100 dark:bg-[#1F1F21] border-slate-200 dark:border-white/10"
              }`}
            >
              <button
                type="button"
                aria-label="Month grid view"
                aria-pressed={viewLayout === "month"}
                title="Month grid"
                onClick={() => setViewLayout("month")}
                className={`min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg transition cursor-pointer ${
                  viewLayout === "month"
                    ? activeSceneBg
                      ? "bg-[#F4F4F5] text-[#101012]"
                      : "bg-slate-900 text-white dark:bg-[#F4F4F5] dark:text-[#101012]"
                    : activeSceneBg
                      ? "text-[#A7A8B1] hover:text-[#F7F7FA]"
                      : "text-slate-600 hover:text-slate-900 dark:text-[#A7A8B1] dark:hover:text-[#F7F7FA]"
                }`}
              >
                <CalendarIcon className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Agenda list view"
                aria-pressed={viewLayout === "agenda"}
                title="Agenda list"
                onClick={() => setViewLayout("agenda")}
                className={`min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg transition cursor-pointer ${
                  viewLayout === "agenda"
                    ? activeSceneBg
                      ? "bg-[#F4F4F5] text-[#101012]"
                      : "bg-slate-900 text-white dark:bg-[#F4F4F5] dark:text-[#101012]"
                    : activeSceneBg
                      ? "text-[#A7A8B1] hover:text-[#F7F7FA]"
                      : "text-slate-600 hover:text-slate-900 dark:text-[#A7A8B1] dark:hover:text-[#F7F7FA]"
                }`}
              >
                <List className="w-4 h-4" />
              </button>
            </div>

            {/* Navigation */}
            <div
              className={`inline-flex items-center gap-1 rounded-xl border p-0.5 ${
                activeSceneBg
                  ? "bg-[#1F1F21] border-white/10"
                  : "bg-slate-100 dark:bg-[#1F1F21] border-slate-200 dark:border-white/10"
              }`}
            >
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => {
                  stopEffect();
                  setNavDir(-1);
                  onPrevMonth();
                }}
                className={`min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg transition cursor-pointer ${
                  activeSceneBg
                    ? "text-[#F7F7FA] hover:bg-[#2C2C2F]"
                    : "text-slate-700 hover:bg-slate-200 dark:text-[#F7F7FA] dark:hover:bg-[#2C2C2F]"
                }`}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  stopEffect();
                  setNavDir(0);
                  onTodayMonth();
                }}
                className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activeSceneBg
                    ? "text-[#F7F7FA] hover:bg-[#2C2C2F]"
                    : "text-slate-700 hover:bg-slate-200 dark:text-[#F7F7FA] dark:hover:bg-[#2C2C2F]"
                }`}
              >
                Today
              </button>
              <button
                type="button"
                aria-label="Next month"
                onClick={() => {
                  stopEffect();
                  setNavDir(1);
                  onNextMonth();
                }}
                className={`min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg transition cursor-pointer ${
                  activeSceneBg
                    ? "text-[#F7F7FA] hover:bg-[#2C2C2F]"
                    : "text-slate-700 hover:bg-slate-200 dark:text-[#F7F7FA] dark:hover:bg-[#2C2C2F]"
                }`}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* ── Calendar Body: Month Grid OR Agenda List ── */}
        {viewLayout === "month" ? (
          <div className="space-y-2.5">
            {/* Weekday Capsules */}
            <div
              aria-hidden="true"
              className="grid grid-cols-7 gap-2 sm:gap-2.5"
            >
              {WEEKDAYS_SHORT.map((wd) => (
                <div
                  key={wd}
                  className={`py-1.5 rounded-xl text-center text-[10px] sm:text-[11px] font-semibold tracking-wider ${
                    activeSceneBg
                      ? "bg-[#2C2C2F] text-[#A7A8B1]"
                      : "bg-slate-100 text-slate-600 dark:bg-[#2C2C2F] dark:text-[#A7A8B1]"
                  }`}
                >
                  {wd}
                </div>
              ))}
            </div>

            {/* Animated Month Grid */}
            <AnimatePresence mode="popLayout" initial={false} custom={navDir}>
              <motion.div
                key={`${calendarMode}-${currentMonthKey}`}
                custom={navDir}
                initial={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, x: navDir * 28 }
                }
                animate={{ opacity: 1, x: 0 }}
                exit={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, x: -navDir * 28, filter: "blur(4px)" }
                }
                transition={{ type: "spring", stiffness: 300, damping: 34 }}
                role="grid"
                aria-label={monthLabel}
                className="space-y-2 sm:space-y-2.5"
              >
                {weeks.map((week, rowIdx) => (
                  <div
                    key={rowIdx}
                    role="row"
                    className="grid grid-cols-7 gap-2 sm:gap-2.5"
                  >
                    {week.map((day, colIdx) => {
                      if (!day) {
                        return (
                          <div
                            key={`blank-${rowIdx}-${colIdx}`}
                            role="gridcell"
                            aria-disabled="true"
                            className={`aspect-square rounded-[10px] sm:rounded-[16px] ${
                              activeSceneBg
                                ? "bg-[#0F0F10] opacity-60"
                                : "bg-slate-50 dark:bg-[#0F0F10] opacity-70 dark:opacity-60"
                            }`}
                          />
                        );
                      }

                      const dayIdx = days.findIndex((d) => d.date === day.date);
                      const isSelected = selectedDateKey === day.date;
                      const primaryNum =
                        calendarMode === "BS" && day.bsDay
                          ? day.bsDay
                          : day.dayNumber;
                      const primaryPadded = String(primaryNum).padStart(2, "0");
                      const secondaryDateLabel =
                        calendarMode === "BS"
                          ? day.adShortLabel || ""
                          : day.bsMonthName && day.bsDay
                            ? `${day.bsMonthName.slice(0, 3)} ${day.bsDay}`
                            : "";
                      const countText = getDayCellCountDisplay(
                        day.activityCount
                      );
                      const attendance = getDayAttendanceStatus(day);
                      const dayMoments = momentsByDate.get(day.date) ?? [];
                      const hasMoment = dayMoments.length > 0;

                      const attendanceDotClass =
                        attendance === "worked" ||
                        attendance === "worked_holiday"
                          ? "bg-emerald-500 dark:bg-emerald-400"
                          : attendance === "holiday"
                            ? "bg-rose-500 dark:bg-rose-400"
                            : attendance === "inactive"
                              ? "bg-amber-500 dark:bg-amber-400"
                              : activeSceneBg
                                ? "border border-[#A7A8B1]/60 bg-transparent"
                                : "border border-slate-400/70 dark:border-[#A7A8B1]/60 bg-transparent";

                      const attendanceLabel =
                        attendance === "worked_holiday"
                          ? "Worked on Saturday holiday"
                          : attendance === "worked"
                            ? "Worked"
                            : attendance === "holiday"
                              ? "Saturday holiday"
                              : attendance === "inactive"
                                ? "No activity"
                                : "Upcoming";

                      return (
                        <div
                          key={day.date}
                          role="gridcell"
                          aria-selected={isSelected}
                          className="relative"
                        >
                          <motion.button
                            ref={(el) => {
                              if (el) cellRefs.current.set(day.date, el);
                              else cellRefs.current.delete(day.date);
                            }}
                            type="button"
                            tabIndex={day.date === focusDayKey ? 0 : -1}
                            aria-label={`${day.bsMonthName || ""} ${day.bsDay || ""} BS, ${day.date} AD, ${attendanceLabel}, ${day.activityCount} activities${day.isToday ? ", today" : ""}${hasMoment ? `, ${dayMoments.map((m) => m.title).join(" and ")}` : ""}`}
                            aria-current={day.isToday ? "date" : undefined}
                            onClick={() => handleSelectTile(day)}
                            onFocus={() => setFocusDayKey(day.date)}
                            onKeyDown={(e) => handleDayKeyDown(e, dayIdx)}
                            initial={
                              navDir === 0 || prefersReducedMotion
                                ? false
                                : { opacity: 0, y: 5 }
                            }
                            animate={{ opacity: 1, y: 0 }}
                            transition={{
                              delay:
                                navDir === 0 || prefersReducedMotion
                                  ? 0
                                  : (rowIdx + colIdx) * 0.014,
                              type: "spring",
                              stiffness: 420,
                              damping: 30,
                            }}
                            whileTap={
                              prefersReducedMotion ? undefined : { scale: 0.9 }
                            }
                            className={`relative w-full aspect-square rounded-[10px] sm:rounded-[16px] flex flex-col items-center justify-center p-1 sm:p-2 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 ${
                              activeSceneBg
                                ? "focus-visible:ring-offset-[#050505]"
                                : "focus-visible:ring-offset-white dark:focus-visible:ring-offset-[#050505]"
                            } cursor-pointer ${
                              isSelected
                                ? activeSceneBg
                                  ? "text-[#101012]"
                                  : "text-white dark:text-[#101012]"
                                : activeSceneBg
                                  ? "bg-[#1F1F21] hover:bg-[#28282B] text-[#F7F7FA]"
                                  : "bg-slate-100 hover:bg-slate-200/80 text-slate-900 dark:bg-[#1F1F21] dark:hover:bg-[#28282B] dark:text-[#F7F7FA]"
                            } ${
                              day.isToday && !isSelected
                                ? activeSceneBg
                                  ? "ring-1 ring-white/55"
                                  : "ring-1 ring-slate-900/40 dark:ring-white/55"
                                : ""
                            }`}
                          >
                            {/* Shared layoutId Selection Pill */}
                            {isSelected && (
                              <motion.span
                                layoutId={`mc-sel-${instanceId}`}
                                aria-hidden="true"
                                className={`absolute inset-0 rounded-[10px] sm:rounded-[16px] ${
                                  activeSceneBg
                                    ? "bg-[#F4F4F5]"
                                    : "bg-slate-900 dark:bg-[#F4F4F5]"
                                }`}
                                transition={
                                  prefersReducedMotion
                                    ? { duration: 0 }
                                    : {
                                        type: "spring",
                                        stiffness: 520,
                                        damping: 38,
                                      }
                                }
                              />
                            )}

                            {/* Top-left Attendance Indicator */}
                            <span
                              aria-hidden="true"
                              title={attendanceLabel}
                              className={`absolute top-1.5 left-1.5 sm:top-2 sm:left-2 w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full ${attendanceDotClass}`}
                            />

                            {/* Top-right subtle gold dot for configured moments (no spark icon) */}
                            {hasMoment && (
                              <span
                                aria-hidden="true"
                                title={dayMoments.map((m) => m.title).join(" & ")}
                                className={`absolute top-1.5 right-1.5 sm:top-2 sm:right-2 w-1.5 h-1.5 rounded-full ${
                                  isSelected
                                    ? activeSceneBg
                                      ? "bg-amber-600"
                                      : "bg-amber-400 dark:bg-amber-600"
                                    : "bg-amber-500 dark:bg-amber-400"
                                }`}
                              />
                            )}

                            {/* Centered Two-Digit Primary Date + Alternate Date (always visible) */}
                            <span className="relative z-10 text-sm sm:text-lg font-semibold leading-none">
                              {primaryPadded}
                            </span>
                            {secondaryDateLabel && (
                              <span
                                className={`relative z-10 block text-[8px] min-[390px]:text-[9px] sm:text-[10px] font-medium mt-0.5 sm:mt-1 leading-none truncate max-w-full ${
                                  isSelected
                                    ? activeSceneBg
                                      ? "text-[#101012]/75"
                                      : "text-white/75 dark:text-[#101012]/75"
                                    : activeSceneBg
                                      ? "text-[#A7A8B1]"
                                      : "text-slate-500 dark:text-[#A7A8B1]"
                                }`}
                              >
                                {secondaryDateLabel}
                              </span>
                            )}

                            {/* Bottom-right Count Bubble (only positive totals) */}
                            {countText && (
                              <span
                                aria-hidden="true"
                                className={`relative sm:absolute sm:bottom-1.5 sm:right-1.5 z-10 mt-0.5 sm:mt-0 min-w-[18px] h-[18px] px-1 rounded-full text-[9px] sm:text-[10px] font-bold flex items-center justify-center ${
                                  isSelected
                                    ? activeSceneBg
                                      ? "bg-[#101012] text-[#F4F4F5]"
                                      : "bg-white text-slate-900 dark:bg-[#101012] dark:text-[#F4F4F5]"
                                    : activeSceneBg
                                      ? "bg-[#3A3A3F] text-[#F7F7FA]"
                                      : "bg-slate-200 text-slate-800 dark:bg-[#3A3A3F] dark:text-[#F7F7FA]"
                                }`}
                              >
                                {countText}
                              </span>
                            )}
                          </motion.button>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </motion.div>
            </AnimatePresence>
          </div>
        ) : (
          /* ── Agenda List View ── */
          <div
            className={`max-h-[460px] overflow-y-auto divide-y rounded-2xl border ${
              activeSceneBg
                ? "divide-white/10 bg-[#0F0F10] border-white/10"
                : "divide-slate-200 dark:divide-white/10 bg-slate-50 dark:bg-[#0F0F10] border-slate-200 dark:border-white/10"
            }`}
          >
            {days.map((day) => {
              const isSelected = selectedDateKey === day.date;
              const attendance = getDayAttendanceStatus(day);
              const moments = momentsByDate.get(day.date) ?? [];
              return (
                <button
                  key={day.date}
                  type="button"
                  onClick={() => handleSelectTile(day)}
                  className={`w-full px-4 py-3 flex items-center justify-between gap-3 text-left transition cursor-pointer ${
                    isSelected
                      ? activeSceneBg
                        ? "bg-[#F4F4F5] text-[#101012]"
                        : "bg-slate-900 text-white dark:bg-[#F4F4F5] dark:text-[#101012]"
                      : activeSceneBg
                        ? "hover:bg-[#1F1F21] text-[#F7F7FA]"
                        : "hover:bg-slate-100 dark:hover:bg-[#1F1F21] text-slate-900 dark:text-[#F7F7FA]"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold">
                      {calendarMode === "BS"
                        ? `${day.bsMonthName} ${day.bsDay}, ${day.bsYear} BS`
                        : day.date}
                      <span
                        className={`ml-2 font-normal ${
                          isSelected
                            ? activeSceneBg
                              ? "text-[#101012]/70"
                              : "text-white/70 dark:text-[#101012]/70"
                            : activeSceneBg
                              ? "text-[#A7A8B1]"
                              : "text-slate-500 dark:text-[#A7A8B1]"
                        }`}
                      >
                        ({calendarMode === "BS" ? day.date : `${day.bsMonthName} ${day.bsDay}`})
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] mt-0.5">
                      <span className="capitalize">{attendance.replace("_", " ")}</span>
                      {moments.length > 0 && (
                        <span className="text-amber-500 dark:text-amber-400 font-semibold">
                          · {moments[0].title}
                        </span>
                      )}
                    </div>
                  </div>
                  {day.activityCount > 0 && (
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                        isSelected
                          ? activeSceneBg
                            ? "bg-[#101012] text-[#F4F4F5]"
                            : "bg-white text-slate-900 dark:bg-[#101012] dark:text-[#F4F4F5]"
                          : activeSceneBg
                            ? "bg-[#3A3A3F] text-[#F7F7FA]"
                            : "bg-slate-200 text-slate-800 dark:bg-[#3A3A3F] dark:text-[#F7F7FA]"
                      }`}
                    >
                      {getDayCellCountDisplay(day.activityCount)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* ── Attendance Legend & Date Effects Bar ── */}
        <div
          className={`pt-3 border-t flex flex-col gap-3 ${
            activeSceneBg
              ? "border-white/10"
              : "border-slate-200 dark:border-white/10"
          }`}
        >
          <div
            className={`flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] ${
              activeSceneBg
                ? "text-[#A7A8B1]"
                : "text-slate-600 dark:text-[#A7A8B1]"
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 dark:bg-emerald-400" /> Worked
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-500 dark:bg-amber-400" /> No activity
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-rose-500 dark:bg-rose-400" /> Saturday holiday
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full border ${
                  activeSceneBg
                    ? "border-[#A7A8B1]/70"
                    : "border-slate-400 dark:border-[#A7A8B1]/70"
                }`}
              />{" "}
              Upcoming
            </span>
            <span className="text-[10px] opacity-80 ml-auto">
              Count = completed articles + link actions
            </span>
          </div>

          {/* Date Effects Control Row */}
          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
              activeSceneBg
                ? "bg-[#141416] border-white/10"
                : "bg-slate-50 dark:bg-[#141416] border-slate-200 dark:border-white/10"
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <CalendarIcon className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 shrink-0" />
              <span
                className={`font-semibold truncate ${
                  activeSceneBg
                    ? "text-[#F7F7FA]"
                    : "text-slate-900 dark:text-[#F7F7FA]"
                }`}
              >
                {activeMomentTitle}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Select date effect"
                value={selectedEffect}
                onChange={(e) => {
                  const next = e.target.value as CalendarEffectName;
                  setSelectedEffect(next);
                  void playEffect(next, selectedDateKey);
                }}
                className={`h-8 px-2.5 rounded-lg border text-xs focus:outline-none focus:ring-2 focus:ring-indigo-400 cursor-pointer ${
                  activeSceneBg
                    ? "bg-[#1F1F21] border-white/15 text-[#F7F7FA]"
                    : "bg-white dark:bg-[#1F1F21] border-slate-200 dark:border-white/15 text-slate-900 dark:text-[#F7F7FA]"
                }`}
              >
                {EFFECT_LIST.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              {isPlayingFx ? (
                <button
                  type="button"
                  onClick={stopEffect}
                  className={`h-8 px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                    activeSceneBg
                      ? "bg-rose-500/20 border-rose-400/40 text-rose-200"
                      : "bg-rose-50 dark:bg-rose-500/20 border-rose-200 dark:border-rose-400/40 text-rose-700 dark:text-rose-200"
                  }`}
                >
                  <Square className="w-3 h-3" />
                  Stop effect
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void playEffect(selectedEffect, selectedDateKey)}
                  className={`h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                    activeSceneBg
                      ? "bg-[#2C2C2F] hover:bg-[#3A3A3F] text-[#F7F7FA]"
                      : "bg-slate-200 hover:bg-slate-300 text-slate-900 dark:bg-[#2C2C2F] dark:hover:bg-[#3A3A3F] dark:text-[#F7F7FA]"
                  }`}
                >
                  <Play className="w-3 h-3" />
                  Play effect
                </button>
              )}

              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={soundEnabled ? "Mute effects" : "Unmute effects"}
                title={soundEnabled ? "Sound on (click to mute)" : "Sound muted (click to unmute)"}
                className={`h-8 w-8 rounded-lg border flex items-center justify-center cursor-pointer ${
                  activeSceneBg
                    ? "bg-[#1F1F21] hover:bg-[#2C2C2F] border-white/10 text-[#A7A8B1] hover:text-[#F7F7FA]"
                    : "bg-white hover:bg-slate-100 border-slate-200 text-slate-600 hover:text-slate-900 dark:bg-[#1F1F21] dark:hover:bg-[#2C2C2F] dark:border-white/10 dark:text-[#A7A8B1] dark:hover:text-[#F7F7FA]"
                }`}
              >
                {soundEnabled ? (
                  <Volume2 className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Front Canvas (above tiles) */}
      <canvas
        ref={frontCanvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full z-20"
      />
    </div>
  );
}
