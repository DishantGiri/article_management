/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  AlertCircle,
  ArrowUp,
  Calendar as CalendarIcon,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Link2,
  Package,
  RefreshCw,
} from "lucide-react";
import {
  formatDualLongDate,
  getCurrentBsMonthKey,
  getCurrentNptAdMonthKey,
  shiftBsMonthKey,
} from "@/lib/bs-date";
import {
  deduplicateDayActivities,
  formatWritingTimeDuration,
  getDefaultSelectedDayKey,
  getMonthKeysForAdDate,
  type CalendarDayRecord,
} from "@/lib/calendar-work-helpers";
import CustomSelect from "@/components/CustomSelect";
import LoadingScreen from "@/components/LoadingScreen";
import MagicWorkCalendar from "@/components/calendar/MagicWorkCalendar";

interface CalendarResponse {
  targetUser: {
    id: string;
    name: string;
    email: string;
    role: string | null;
    image?: string | null;
  };
  calendarMode?: "BS" | "AD";
  currentMonth: string;
  monthLabel: string;
  secondaryMonthLabel?: string;
  selectableUsers: Array<{
    id: string;
    name: string;
    email: string;
    role: string | null;
  }>;
  summary: {
    totalWorkingDays: number;
    totalNonWorkingDays: number;
    totalArticlesCompleted: number;
    totalLinksActioned: number;
    totalWritingTimeMin: number;
  };
  days: CalendarDayRecord[];
}

function shiftAdYearMonth(ym: string, deltaMonths: number): string {
  const [yStr, mStr] = ym.split("-");
  const d = new Date(Date.UTC(Number(yStr), Number(mStr) - 1 + deltaMonths, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function getUserInitials(name: string): string {
  const parts = (name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return (name || "U").slice(0, 2).toUpperCase();
}

const CATEGORY_COLORS: Record<
  string,
  { bg: string; text: string; border: string; icon: any }
> = {
  ARTICLE: {
    bg: "bg-blue-50 dark:bg-blue-950/50",
    text: "text-blue-700 dark:text-blue-300",
    border: "border-blue-200 dark:border-blue-800/60",
    icon: FileText,
  },
  LINK: {
    bg: "bg-emerald-50 dark:bg-emerald-950/50",
    text: "text-emerald-700 dark:text-emerald-300",
    border: "border-emerald-200 dark:border-emerald-800/60",
    icon: Link2,
  },
  PRODUCT: {
    bg: "bg-purple-50 dark:bg-purple-950/50",
    text: "text-purple-700 dark:text-purple-300",
    border: "border-purple-200 dark:border-purple-800/60",
    icon: Package,
  },
  REVIEW: {
    bg: "bg-amber-50 dark:bg-amber-950/50",
    text: "text-amber-700 dark:text-amber-300",
    border: "border-amber-200 dark:border-amber-800/60",
    icon: CheckCircle2,
  },
};

function CalendarContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { data: session } = useSession();
  const prefersReducedMotion = Boolean(useReducedMotion());

  const initialAdMonth = searchParams.get("month");
  const initialBsMonth = searchParams.get("bsMonth");

  const [calendarMode, setCalendarMode] = useState<"BS" | "AD">(
    initialAdMonth && !initialBsMonth ? "AD" : "BS"
  );
  const [selectedBsMonth, setSelectedBsMonth] = useState(
    initialBsMonth || getCurrentBsMonthKey()
  );
  const [selectedAdMonth, setSelectedAdMonth] = useState(
    initialAdMonth || getCurrentNptAdMonthKey()
  );
  const [selectedUserId, setSelectedUserId] = useState<string | null>(
    searchParams.get("userId") || null
  );
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<CalendarResponse | null>(null);
  const [error, setError] = useState("");

  const calendarSectionRef = useRef<HTMLDivElement>(null);
  const selectedDateKeyRef = useRef<string | null>(selectedDateKey);
  useEffect(() => {
    selectedDateKeyRef.current = selectedDateKey;
  }, [selectedDateKey]);

  const sessionUserId = session?.user?.id;
  const isWriter = session?.user?.role === "WRITER";

  const fetchCalendar = useCallback(
    (signal?: AbortSignal) => {
      if (!sessionUserId) return;
      const uId = selectedUserId || sessionUserId;
      const monthQuery =
        calendarMode === "BS"
          ? `bsMonth=${selectedBsMonth}`
          : `month=${selectedAdMonth}`;
      const url = `/api/calendar?userId=${encodeURIComponent(uId)}&${monthQuery}`;

      fetch(url, { signal, cache: "no-store" })
        .then(async (r) => {
          const res = await r.json();
          if (signal?.aborted) return;
          if (!r.ok || res.error) {
            throw new Error(res.error || "Failed to fetch calendar activity data");
          }
          setError("");
          setData(res);
          const nextSelected = getDefaultSelectedDayKey(
            res.days || [],
            selectedDateKeyRef.current
          );
          setSelectedDateKey(nextSelected);
        })
        .catch((err) => {
          if (err?.name === "AbortError" || signal?.aborted) return;
          setError(err?.message || "Failed to fetch calendar activity data");
          setData(null);
        })
        .finally(() => {
          if (!signal?.aborted) setLoading(false);
        });
    },
    [sessionUserId, selectedUserId, calendarMode, selectedBsMonth, selectedAdMonth]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchCalendar(controller.signal);
    return () => controller.abort();
  }, [fetchCalendar]);

  const handleUserChange = (nextUserId: string) => {
    const cleanId = String(nextUserId).trim();
    // Clear previous person's details immediately when viewed user changes
    setData(null);
    setLoading(true);
    setError("");
    setSelectedUserId(cleanId || null);
    const mq =
      calendarMode === "BS"
        ? `bsMonth=${selectedBsMonth}`
        : `month=${selectedAdMonth}`;
    router.push(`/calendar?userId=${encodeURIComponent(cleanId)}&${mq}`);
  };

  const handleChangeMode = (nextMode: "BS" | "AD") => {
    if (nextMode === calendarMode) return;
    if (selectedDateKey) {
      const { bsMonthKey, adMonthKey } = getMonthKeysForAdDate(selectedDateKey);
      setSelectedBsMonth(bsMonthKey);
      setSelectedAdMonth(adMonthKey);
    }
    setCalendarMode(nextMode);
  };

  const handlePrevMonth = () => {
    if (calendarMode === "BS") {
      setSelectedBsMonth((m) => shiftBsMonthKey(m, -1));
    } else {
      setSelectedAdMonth((m) => shiftAdYearMonth(m, -1));
    }
  };

  const handleNextMonth = () => {
    if (calendarMode === "BS") {
      setSelectedBsMonth((m) => shiftBsMonthKey(m, 1));
    } else {
      setSelectedAdMonth((m) => shiftAdYearMonth(m, 1));
    }
  };

  const handleTodayMonth = () => {
    if (calendarMode === "BS") {
      setSelectedBsMonth(getCurrentBsMonthKey());
    } else {
      setSelectedAdMonth(getCurrentNptAdMonthKey());
    }
    setSelectedDateKey(null); // Re-select today in new payload
  };

  const handleJumpToMonth = (monthKey: string) => {
    if (calendarMode === "BS") {
      setSelectedBsMonth(monthKey);
    } else {
      setSelectedAdMonth(monthKey);
    }
  };

  const dataDays = data?.days;
  const activeDay = useMemo(() => {
    if (!dataDays || dataDays.length === 0) return null;
    return (
      dataDays.find((d) => d.date === selectedDateKey) ??
      dataDays.find((d) => d.isToday) ??
      dataDays[0]
    );
  }, [dataDays, selectedDateKey]);

  const sanitizedActivities = useMemo(
    () => deduplicateDayActivities(activeDay?.activities),
    [activeDay?.activities]
  );

  const selectableUsers = data?.selectableUsers;
  const userOptions = useMemo(() => {
    if (!selectableUsers) return [];
    return selectableUsers.map((u) => ({
      value: String(u.id),
      label: `${u.name} (${(u.role || "Member").replace(/_/g, " ")})`,
    }));
  }, [selectableUsers]);

  const sanitizeDetailText = (text?: string | null) => {
    if (!text) return null;
    if (
      data?.targetUser?.role === "ADMIN" ||
      data?.targetUser?.role === "SUPER_ADMIN"
    ) {
      const roleTitle =
        data.targetUser.role === "SUPER_ADMIN" ? "Super Admin" : "Admin";
      let result = text;
      if (data.targetUser.name) {
        const escaped = data.targetUser.name.replace(
          /[.*+?^${}()|[\]\\]/g,
          "\\$&"
        );
        result = result.replace(
          new RegExp(`Team Lead\\s+${escaped}`, "gi"),
          `${roleTitle} ${data.targetUser.name}`
        );
      }
      result = result.replace(
        /\bFlagged for update by Team Lead\b/gi,
        `Flagged for update by ${roleTitle}`
      );
      result = result.replace(
        /\bUpdate request (approved|rejected) by Team Lead\b/gi,
        `Update request $1 by ${roleTitle}`
      );
      result = result.replace(/\bby Team Lead\b/gi, `by ${roleTitle}`);
      return result;
    }
    return text;
  };

  if (loading && !data) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 sm:p-6 bg-[#F5F7FA] dark:bg-slate-950">
        <LoadingScreen
          message="Loading Work History Calendar..."
          subtext="Fetching activity timelines and calculating working days"
          size="md"
        />
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1280px] mx-auto min-h-screen bg-[#F5F7FA] dark:bg-slate-950 text-slate-900 dark:text-slate-100 space-y-5 pb-24 sm:pb-10">
      {/* ── Page Header ── */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200/80 dark:border-indigo-800/60 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
            <CalendarIcon className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Work history
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Daily attendance, completed articles and link operations across BS and AD calendars
            </p>
          </div>
        </div>

        {/* User Picker & Identity */}
        {data?.targetUser && (
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs">
              <div className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-bold flex items-center justify-center shrink-0">
                {getUserInitials(data.targetUser.name)}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  {data.targetUser.name}
                </div>
                <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  {(data.targetUser.role || "Member").replace(/_/g, " ")}
                </div>
              </div>
            </div>

            {data.selectableUsers.length > 1 && (
              <CustomSelect
                value={String(selectedUserId || data.targetUser.id)}
                onChange={handleUserChange}
                options={userOptions}
                searchable={userOptions.length > 6}
                searchPlaceholder="Switch user..."
                placeholder="Select user"
                className="w-full sm:w-56"
              />
            )}
          </div>
        )}
      </header>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              fetchCalendar();
            }}
            className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      )}

      {/* ── Compact Summary Strip (Divided by fine lines, tabular numerals) ── */}
      {data && (
        <section
          aria-label="Monthly work summary"
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-2xs overflow-hidden"
        >
          <div
            className={`grid grid-cols-2 sm:grid-cols-3 ${isWriter ? "lg:grid-cols-4" : "lg:grid-cols-5"
              } divide-y lg:divide-y-0 lg:divide-x divide-slate-100 dark:divide-slate-800 tabular-nums`}
          >
            <div className="p-3.5 sm:p-4 border-r lg:border-r-0 border-slate-100 dark:border-slate-800">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                Working days
              </span>
              <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                {data.summary.totalWorkingDays}
              </p>
            </div>

            <div className="p-3.5 sm:p-4">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                Inactive days
              </span>
              <p className="text-xl font-bold text-amber-600 dark:text-amber-400 mt-0.5">
                {data.summary.totalNonWorkingDays}
              </p>
            </div>

            <div className="p-3.5 sm:p-4 border-r lg:border-r-0 border-slate-100 dark:border-slate-800">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                Completed articles
              </span>
              <p className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                {data.summary.totalArticlesCompleted}
              </p>
            </div>

            <div className="p-3.5 sm:p-4">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                Links actioned
              </span>
              <p className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                {data.summary.totalLinksActioned}
              </p>
            </div>

            {!isWriter && (
              <div className="p-3.5 sm:p-4 col-span-2 sm:col-span-1">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                  Writing time
                </span>
                <p className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                  {formatWritingTimeDuration(data.summary.totalWritingTimeMin)}
                </p>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ── Main Content: Magic Calendar + Daily Activity Panel ── */}
      {data && (
        <div className="flex flex-col lg:flex-row items-start gap-5">
          {/* Left: Magic Black Calendar */}
          <div ref={calendarSectionRef} className="w-full lg:flex-1 min-w-0">
            <MagicWorkCalendar
              calendarMode={data.calendarMode || calendarMode}
              currentMonthKey={data.currentMonth}
              monthLabel={data.monthLabel}
              secondaryMonthLabel={data.secondaryMonthLabel}
              days={data.days}
              selectedDateKey={activeDay?.date ?? null}
              onSelectDate={(day) => setSelectedDateKey(day.date)}
              onChangeMode={handleChangeMode}
              onPrevMonth={handlePrevMonth}
              onNextMonth={handleNextMonth}
              onTodayMonth={handleTodayMonth}
              onJumpToMonth={handleJumpToMonth}
            />
          </div>

          {/* Right: Daily Activity Panel (320-350px on desktop, stacked below on tablet/phone) */}
          <aside
            aria-label="Daily activity details"
            className="w-full lg:w-[350px] shrink-0 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-2xs overflow-hidden"
          >
            {activeDay ? (
              (() => {
                const dual = formatDualLongDate(activeDay.date);
                const isSaturday = activeDay.dayOfWeek === 6;
                const totalDurationMin = sanitizedActivities.reduce(
                  (sum, a) => sum + (a.durationMin || 0),
                  0
                );

                return (
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={activeDay.date}
                      initial={
                        prefersReducedMotion ? false : { opacity: 0, y: 5 }
                      }
                      animate={{ opacity: 1, y: 0 }}
                      exit={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, y: -4 }
                      }
                      transition={{
                        type: "spring",
                        stiffness: 320,
                        damping: 32,
                      }}
                      className="divide-y divide-slate-100 dark:divide-slate-800"
                    >
                      {/* Panel Header */}
                      <div className="p-4 sm:p-5 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                              Daily activity
                            </h3>
                            <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 mt-0.5">
                              {calendarMode === "AD" ? dual.adLong : dual.bsLong}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {calendarMode === "AD" ? dual.bsLong : dual.adLong}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              calendarSectionRef.current?.scrollIntoView({
                                behavior: prefersReducedMotion
                                  ? "auto"
                                  : "smooth",
                              })
                            }
                            className="lg:hidden min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 inline-flex items-center gap-1"
                          >
                            <ArrowUp className="w-3 h-3" />
                            Back to dates
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          {isSaturday && (
                            <span className="px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 font-semibold">
                              Saturday holiday
                            </span>
                          )}
                          {activeDay.isWorkingDay ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-semibold">
                              Worked ({sanitizedActivities.length})
                            </span>
                          ) : activeDay.isFuture ? (
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                              Upcoming
                            </span>
                          ) : !isSaturday ? (
                            <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 font-semibold">
                              No activity
                            </span>
                          ) : null}

                          {!isWriter && totalDurationMin > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {formatWritingTimeDuration(totalDurationMin)}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Timeline */}
                      <div className="p-4 sm:p-5 max-h-[520px] overflow-y-auto space-y-2.5">
                        {sanitizedActivities.length === 0 ? (
                          <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                            {isSaturday
                              ? `Saturday holiday - no work recorded for ${data.targetUser.name}.`
                              : `No work recorded for ${data.targetUser.name} on this date.`}
                          </p>
                        ) : (
                          sanitizedActivities.map((item) => {
                            const meta =
                              CATEGORY_COLORS[item.category] ||
                              CATEGORY_COLORS.ARTICLE;
                            const IconComponent = meta.icon;
                            return (
                              <div
                                key={item.id}
                                className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 space-y-1.5"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span
                                      className={`p-1 rounded-lg border shrink-0 ${meta.bg} ${meta.text} ${meta.border}`}
                                    >
                                      <IconComponent className="w-3.5 h-3.5" />
                                    </span>
                                    <span
                                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${meta.bg} ${meta.text} ${meta.border}`}
                                    >
                                      {item.badge}
                                    </span>
                                  </div>
                                  <span className="text-[10px] font-mono text-slate-400 shrink-0">
                                    {item.rawTimestamp
                                      ? new Date(
                                        item.rawTimestamp
                                      ).toLocaleTimeString("en-US", {
                                        timeZone: "Asia/Kathmandu",
                                        hour: "2-digit",
                                        minute: "2-digit",
                                        hour12: true,
                                      })
                                      : item.time}
                                  </span>
                                </div>

                                <h4 className="text-xs font-bold text-slate-900 dark:text-white break-words">
                                  {item.title}
                                </h4>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {item.subtitle}
                                </p>

                                {item.details &&
                                  !item.details
                                    .toLowerCase()
                                    .includes("writing timer initiated") && (
                                    <p className="text-[11px] text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 p-2 rounded-lg border border-slate-100 dark:border-slate-800">
                                      {sanitizeDetailText(item.details)}
                                    </p>
                                  )}

                                <div className="flex flex-wrap items-center gap-3 text-[11px] pt-0.5">
                                  {!isWriter &&
                                    item.durationMin &&
                                    item.durationMin > 0 && (
                                      <span className="font-semibold text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                                        <Clock className="w-3 h-3" />
                                        {formatWritingTimeDuration(
                                          item.durationMin
                                        )}
                                      </span>
                                    )}
                                  {item.link && (
                                    <a
                                      href={
                                        item.link.startsWith("http")
                                          ? item.link
                                          : `https://${item.link}`
                                      }
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                                    >
                                      View Item{" "}
                                      <ExternalLink className="w-3 h-3" />
                                    </a>
                                  )}
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </motion.div>
                  </AnimatePresence>
                );
              })()
            ) : (
              <div className="p-6 text-center text-xs text-slate-500">
                Select a date to view daily activity.
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

export default function CalendarPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center p-4 sm:p-6 bg-[#F5F7FA] dark:bg-slate-950">
          <LoadingScreen message="Loading Work History Calendar..." size="md" />
        </div>
      }
    >
      <CalendarContent />
    </Suspense>
  );
}
