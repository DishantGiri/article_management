import { adYmdToDual, getBsMonthDetails, getCurrentNptYmd } from "@/lib/bs-date";

export interface CalendarActivityItem {
  id: string;
  time: string;
  category: "ARTICLE" | "LINK" | "PRODUCT" | "REVIEW";
  badge: string;
  title: string;
  subtitle: string;
  details?: string | null;
  status?: string | null;
  link?: string | null;
  durationMin?: number | null;
  rawTimestamp?: string;
}

export interface CalendarDayRecord {
  date: string; // YYYY-MM-DD (AD in NPT)
  dayNumber: number;
  adShortLabel?: string;
  bsDate?: string;
  bsDay?: number;
  bsMonth?: number;
  bsMonthName?: string;
  bsYear?: number;
  dayOfWeek: number; // 0=Sun..6=Sat
  isToday: boolean;
  isPast: boolean;
  isFuture: boolean;
  isWorkingDay: boolean;
  activityCount: number;
  activities: CalendarActivityItem[];
}

export type DayAttendanceStatus =
  | "worked"
  | "worked_holiday"
  | "holiday"
  | "inactive"
  | "upcoming";

export function splitMonthYearLabel(monthLabel?: string | null): {
  monthName: string;
  year: string;
} {
  const trimmed = (monthLabel || "").trim();
  if (!trimmed) return { monthName: "", year: "" };
  const parts = trimmed.split(/\s+/);
  if (parts.length === 1) return { monthName: parts[0].toUpperCase(), year: "" };
  const year = parts[parts.length - 1];
  const monthName = parts.slice(0, -1).join(" ").toUpperCase();
  return { monthName, year };
}

export function getDayCellCountDisplay(activityCount: number): string {
  if (!activityCount || activityCount <= 0) return "";
  if (activityCount > 99) return "99+";
  return String(activityCount);
}

export function getDayAttendanceStatus(
  day: Pick<CalendarDayRecord, "isFuture" | "isWorkingDay" | "dayOfWeek">
): DayAttendanceStatus {
  if (day.isFuture) return "upcoming";
  const isSaturday = day.dayOfWeek === 6;
  if (day.isWorkingDay) {
    return isSaturday ? "worked_holiday" : "worked";
  }
  return isSaturday ? "holiday" : "inactive";
}

export function deduplicateDayActivities(
  activities: CalendarActivityItem[] | undefined
): CalendarActivityItem[] {
  if (!activities || activities.length === 0) return [];
  const reviews = activities.filter((a) => a.category === "REVIEW");
  return activities.filter((a) => {
    if (
      a.category === "ARTICLE" &&
      (a.status === "REDO" ||
        a.status === "APPROVED" ||
        a.badge === "Revision Required")
    ) {
      const hasMatchingReview = reviews.some((rev) => {
        if (rev.title !== a.title) return false;
        const timeMatch = rev.time === a.time;
        const rawTimeDiff =
          rev.rawTimestamp && a.rawTimestamp
            ? Math.abs(
                new Date(rev.rawTimestamp).getTime() -
                  new Date(a.rawTimestamp).getTime()
              ) <
              5 * 60 * 1000
            : false;
        const detailsMatch =
          rev.details &&
          a.details &&
          (a.details.includes(rev.details) || rev.details.includes(a.details));
        return (
          (timeMatch || rawTimeDiff) &&
          (Boolean(detailsMatch) || rev.status === a.status)
        );
      });
      if (hasMatchingReview) return false;
    }
    return true;
  });
}

/**
 * Given an AD YYYY-MM-DD civil date key, returns the corresponding BS month key ("YYYY-MM")
 * and AD month key ("YYYY-MM") so switching BS <-> AD keeps the exact same physical day selected.
 */
export function getMonthKeysForAdDate(adYmd: string): {
  bsMonthKey: string;
  adMonthKey: string;
} {
  const dual = adYmdToDual(adYmd);
  return {
    bsMonthKey: `${dual.bsYear}-${String(dual.bsMonth).padStart(2, "0")}`,
    adMonthKey: adYmd.slice(0, 7),
  };
}

/**
 * Builds complete calendar weeks (rows of 7) starting on Sunday, with null for leading/trailing blanks.
 * Renders only the complete weeks needed for the month (4, 5, or 6 rows).
 */
export function buildMonthGridWeeks(
  days: CalendarDayRecord[]
): Array<Array<CalendarDayRecord | null>> {
  if (days.length === 0) return [];
  const firstDow = days[0].dayOfWeek; // 0 (Sun) .. 6 (Sat)
  const cells: Array<CalendarDayRecord | null> = [];
  for (let i = 0; i < firstDow; i++) cells.push(null);
  for (const d of days) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);

  const weeks: Array<Array<CalendarDayRecord | null>> = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7));
  }
  return weeks;
}

export function getDefaultSelectedDayKey(
  days: CalendarDayRecord[],
  preferredAdYmd?: string | null
): string | null {
  if (days.length === 0) return null;
  if (preferredAdYmd && days.some((d) => d.date === preferredAdYmd)) {
    return preferredAdYmd;
  }
  const today = days.find((d) => d.isToday);
  if (today) return today.date;
  const nptToday = getCurrentNptYmd();
  if (days.some((d) => d.date === nptToday)) return nptToday;
  return days[0].date;
}

export function formatWritingTimeDuration(mins: number): string {
  if (!mins || mins <= 0) return "0m";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

/**
 * Resolves recurring visual moments against an AD YYYY-MM-DD date.
 * CalendarMoment uses 1-12 months; normalized cleanly here.
 */
export interface VisualCalendarMoment {
  month: number; // 1-12
  day: number; // 1-31
  year?: number;
  title: string;
  effect:
    | "snow"
    | "fireworks"
    | "confetti"
    | "hearts"
    | "bats"
    | "lights"
    | "colours"
    | "petals"
    | "balloons"
    | "lanterns"
    | "crescent"
    | "candles"
    | "kites"
    | "eggs"
    | "bonfire"
    | "splash"
    | "glitter";
  color?: string;
}

export const BUILTIN_VISUAL_MOMENTS: VisualCalendarMoment[] = [
  {
    month: 12,
    day: 25,
    title: "Christmas Day",
    effect: "snow",
    color: "#34c759",
  },
  {
    month: 12,
    day: 31,
    title: "New Year's Eve",
    effect: "fireworks",
    color: "#bf5af2",
  },
  {
    month: 1,
    day: 1,
    title: "New Year's Day",
    effect: "confetti",
    color: "#d4a017",
  },
];

export function resolveDayVisualMoments(
  adYmd: string,
  extraMoments: VisualCalendarMoment[] = []
): VisualCalendarMoment[] {
  const [yStr, mStr, dStr] = adYmd.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (!y || !m || !d) return [];

  const all = [...BUILTIN_VISUAL_MOMENTS, ...extraMoments];
  return all.filter(
    (mo) => mo.month === m && mo.day === d && (mo.year == null || mo.year === y)
  );
}

/**
 * Helper used in tests to confirm BS <-> AD conversion (e.g. 16 Poush 2083 BS -> 2026-12-31 AD).
 */
export function resolveBsDayToAdYmd(bsYear: number, bsMonth: number, bsDay: number): string | null {
  const details = getBsMonthDetails(`${bsYear}-${String(bsMonth).padStart(2, "0")}`);
  const match = details.days.find((d) => d.bsDay === bsDay);
  return match ? match.adYmd : null;
}
