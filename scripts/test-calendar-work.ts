import assert from "node:assert/strict";
import {
  buildMonthGridWeeks,
  getDayAttendanceStatus,
  getDayCellCountDisplay,
  getMonthKeysForAdDate,
  resolveBsDayToAdYmd,
  resolveDayVisualMoments,
  splitMonthYearLabel,
  type CalendarDayRecord,
} from "../src/lib/calendar-work-helpers";

function runTests() {
  // 1. 16 Poush 2083 BS -> December 31, 2026 -> fireworks (New Year's Eve)
  const dec31Ad = resolveBsDayToAdYmd(2083, 9, 16);
  assert.equal(dec31Ad, "2026-12-31", "16 Poush 2083 BS must be 2026-12-31 AD");
  const dec31Moments = resolveDayVisualMoments(dec31Ad!);
  assert.equal(dec31Moments.length, 1);
  assert.equal(dec31Moments[0].effect, "fireworks");
  assert.equal(dec31Moments[0].title, "New Year's Eve");

  // 2. 17 Poush 2083 BS -> January 1, 2027 -> confetti (New Year's Day)
  const jan1Ad = resolveBsDayToAdYmd(2083, 9, 17);
  assert.equal(jan1Ad, "2027-01-01", "17 Poush 2083 BS must be 2027-01-01 AD");
  const jan1Moments = resolveDayVisualMoments(jan1Ad!);
  assert.equal(jan1Moments.length, 1);
  assert.equal(jan1Moments[0].effect, "confetti");

  // 3. Dec 25 -> snow (Christmas Day)
  const dec25Moments = resolveDayVisualMoments("2026-12-25");
  assert.equal(dec25Moments[0].effect, "snow");

  // 4. Switching BS <-> AD keeps exact physical day
  assert.deepEqual(getMonthKeysForAdDate("2026-12-31"), {
    bsMonthKey: "2083-09",
    adMonthKey: "2026-12",
  });

  // 5. Count bubble formatting (0 -> empty, 1..99 -> num, 100+ -> 99+)
  assert.equal(getDayCellCountDisplay(0), "");
  assert.equal(getDayCellCountDisplay(4), "4");
  assert.equal(getDayCellCountDisplay(99), "99");
  assert.equal(getDayCellCountDisplay(100), "99+");

  // 6. Attendance status preserves Saturday with activity + upcoming day
  assert.equal(
    getDayAttendanceStatus({ isFuture: false, isWorkingDay: true, dayOfWeek: 6 }),
    "worked_holiday"
  );
  assert.equal(
    getDayAttendanceStatus({ isFuture: false, isWorkingDay: false, dayOfWeek: 6 }),
    "holiday"
  );
  assert.equal(
    getDayAttendanceStatus({ isFuture: false, isWorkingDay: false, dayOfWeek: 2 }),
    "inactive"
  );
  assert.equal(
    getDayAttendanceStatus({ isFuture: true, isWorkingDay: false, dayOfWeek: 2 }),
    "upcoming"
  );

  // 7. Split month/year label
  assert.deepEqual(splitMonthYearLabel("Poush 2083"), {
    monthName: "POUSH",
    year: "2083",
  });

  // 8. Month grid weeks starts Sunday and pads trailing blanks cleanly
  const sampleDays: CalendarDayRecord[] = [
    {
      date: "2026-12-29",
      dayNumber: 29,
      dayOfWeek: 2, // Tuesday -> 2 leading nulls
      isToday: false,
      isPast: true,
      isFuture: false,
      isWorkingDay: true,
      activityCount: 3,
      activities: [],
    },
    {
      date: "2026-12-30",
      dayNumber: 30,
      dayOfWeek: 3,
      isToday: false,
      isPast: true,
      isFuture: false,
      isWorkingDay: false,
      activityCount: 0,
      activities: [],
    },
  ];
  const weeks = buildMonthGridWeeks(sampleDays);
  assert.equal(weeks.length, 1);
  assert.equal(weeks[0].length, 7);
  assert.equal(weeks[0][0], null);
  assert.equal(weeks[0][1], null);
  assert.equal(weeks[0][2]?.date, "2026-12-29");
  assert.equal(weeks[0][6], null);

  console.log("All Work History Calendar helper & BS/AD conversion tests passed!");
}

runTests();
