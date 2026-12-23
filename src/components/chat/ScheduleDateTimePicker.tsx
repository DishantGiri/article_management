"use client";

import React, { useMemo, useState } from "react";
import { ChevronUp, ChevronDown } from "lucide-react";

interface ScheduleDateTimePickerProps {
  initialDate?: Date;
  sending?: boolean;
  onBack: () => void;
  onConfirm: (date: Date) => void;
}

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];
const HOURS_12 = ["12", "01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11"];
const MINUTES_LIST = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export default function ScheduleDateTimePicker({
  initialDate,
  sending = false,
  onBack,
  onConfirm,
}: ScheduleDateTimePickerProps) {
  const defaultDate = useMemo(() => {
    if (initialDate && !isNaN(initialDate.getTime())) return initialDate;
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(9, 0, 0, 0);
    return d;
  }, [initialDate]);

  const [viewMonth, setViewMonth] = useState<Date>(
    () => new Date(defaultDate.getFullYear(), defaultDate.getMonth(), 1)
  );
  const [selectedDay, setSelectedDay] = useState<Date>(() => startOfDay(defaultDate));
  const [hour12, setHour12] = useState<number>(() => {
    const h = defaultDate.getHours() % 12;
    return h === 0 ? 12 : h;
  });
  const [minute, setMinute] = useState<number>(() => defaultDate.getMinutes());
  const [period, setPeriod] = useState<"AM" | "PM">(() =>
    defaultDate.getHours() >= 12 ? "PM" : "AM"
  );

  const today = useMemo(() => startOfDay(new Date()), []);

  const calendarCells = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstWeekday = new Date(year, month, 1).getDay();
    const gridStart = new Date(year, month, 1 - firstWeekday);
    const cells: Array<{ date: Date; inMonth: boolean; isPast: boolean; isToday: boolean }> = [];
    for (let i = 0; i < 42; i++) {
      const cellDate = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
      cells.push({
        date: cellDate,
        inMonth: cellDate.getMonth() === month,
        isPast: cellDate.getTime() < today.getTime(),
        isToday: cellDate.getTime() === today.getTime(),
      });
    }
    return cells;
  }, [viewMonth, today]);

  const composedDate = useMemo(() => {
    let h24 = hour12 % 12;
    if (period === "PM") h24 += 12;
    return new Date(
      selectedDay.getFullYear(),
      selectedDay.getMonth(),
      selectedDay.getDate(),
      h24,
      minute,
      0,
      0
    );
  }, [selectedDay, hour12, minute, period]);

  const isPastTime = composedDate.getTime() <= Date.now() + 5000;

  const monthLabel = viewMonth.toLocaleString(undefined, {
    month: "long",
    year: "numeric",
  });

  const summaryLabel = composedDate.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });

  return (
    <div className="w-full select-none">
      <div className="flex flex-col sm:flex-row">
        {/* Left: Custom Calendar */}
        <div className="flex-1 p-3">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-[13px] font-semibold" style={{ color: "var(--chat-text)" }}>
              {monthLabel}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  setViewMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1))
                }
                className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer transition"
                style={{ color: "var(--chat-muted)" }}
                aria-label="Previous month"
              >
                <ChevronUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setViewMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1))
                }
                className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer transition"
                style={{ color: "var(--chat-muted)" }}
                aria-label="Next month"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-0.5 text-center mb-1">
            {WEEKDAYS.map((w, idx) => (
              <span
                key={idx}
                className="text-[10.5px] font-semibold py-0.5"
                style={{ color: "var(--chat-muted)" }}
              >
                {w}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-0.5 text-center">
            {calendarCells.map((cell) => {
              const isSelected = cell.date.getTime() === selectedDay.getTime();
              return (
                <button
                  key={cell.date.toISOString()}
                  type="button"
                  disabled={cell.isPast}
                  onClick={() => {
                    setSelectedDay(cell.date);
                    if (!cell.inMonth) {
                      setViewMonth(new Date(cell.date.getFullYear(), cell.date.getMonth(), 1));
                    }
                  }}
                  className={`h-7 w-7 mx-auto rounded-md text-[11.5px] font-medium flex items-center justify-center transition ${
                    cell.isPast
                      ? "opacity-30 cursor-not-allowed"
                      : "cursor-pointer hover:bg-black/10 dark:hover:bg-white/10"
                  }`}
                  style={{
                    backgroundColor: isSelected ? "var(--chat-accent, #8B7CFF)" : "transparent",
                    color: isSelected
                      ? "var(--chat-on-accent, #ffffff)"
                      : cell.inMonth
                      ? "var(--chat-text)"
                      : "var(--chat-muted)",
                    outline:
                      cell.isToday && !isSelected
                        ? "1px solid var(--chat-line, #2A313B)"
                        : "none",
                    opacity: !cell.inMonth && !isSelected && !cell.isPast ? 0.55 : undefined,
                  }}
                >
                  {cell.date.getDate()}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between mt-2 pt-1.5">
            <button
              type="button"
              onClick={() => {
                setSelectedDay(today);
                setViewMonth(new Date(today.getFullYear(), today.getMonth(), 1));
              }}
              className="text-[11px] font-semibold cursor-pointer hover:underline"
              style={{ color: "var(--chat-accent, #8B7CFF)" }}
            >
              Today
            </button>
            <span className="text-[11px] font-medium tabular-nums" style={{ color: "var(--chat-muted)" }}>
              {summaryLabel}
            </span>
          </div>
        </div>

        {/* Right: 3-column Hour / Minute / AM-PM picker */}
        <div
          className="border-t sm:border-t-0 sm:border-l p-2.5 flex items-stretch gap-1.5 justify-center"
          style={{ borderColor: "var(--chat-line, #2A313B)" }}
        >
          {/* Hours */}
          <div
            className="h-[196px] w-11 overflow-y-auto space-y-0.5 pr-0.5"
            style={{ scrollbarWidth: "thin" }}
            aria-label="Hour"
          >
            {HOURS_12.map((hStr) => {
              const hNum = Number(hStr);
              const active = hNum === hour12;
              return (
                <button
                  key={hStr}
                  type="button"
                  onClick={() => setHour12(hNum)}
                  className="w-full h-7 rounded-md text-xs font-semibold tabular-nums flex items-center justify-center cursor-pointer transition hover:bg-black/10 dark:hover:bg-white/10"
                  style={{
                    backgroundColor: active ? "var(--chat-accent, #8B7CFF)" : "transparent",
                    color: active ? "var(--chat-on-accent, #ffffff)" : "var(--chat-text)",
                  }}
                >
                  {hStr}
                </button>
              );
            })}
          </div>

          {/* Minutes */}
          <div
            className="h-[196px] w-11 overflow-y-auto space-y-0.5 pr-0.5"
            style={{ scrollbarWidth: "thin" }}
            aria-label="Minute"
          >
            {MINUTES_LIST.map((mStr) => {
              const mNum = Number(mStr);
              const active = mNum === minute;
              return (
                <button
                  key={mStr}
                  type="button"
                  onClick={() => setMinute(mNum)}
                  className="w-full h-7 rounded-md text-xs font-semibold tabular-nums flex items-center justify-center cursor-pointer transition hover:bg-black/10 dark:hover:bg-white/10"
                  style={{
                    backgroundColor: active ? "var(--chat-accent, #8B7CFF)" : "transparent",
                    color: active ? "var(--chat-on-accent, #ffffff)" : "var(--chat-text)",
                  }}
                >
                  {mStr}
                </button>
              );
            })}
          </div>

          {/* AM / PM */}
          <div className="w-11 space-y-1 pt-0.5" aria-label="AM or PM">
            {(["AM", "PM"] as const).map((p) => {
              const active = p === period;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriod(p)}
                  className="w-full h-7 rounded-md text-xs font-semibold flex items-center justify-center cursor-pointer transition hover:bg-black/10 dark:hover:bg-white/10"
                  style={{
                    backgroundColor: active ? "var(--chat-accent, #8B7CFF)" : "transparent",
                    color: active ? "var(--chat-on-accent, #ffffff)" : "var(--chat-text)",
                  }}
                >
                  {p}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Footer actions */}
      <div
        className="flex items-center justify-between gap-2 px-3 py-2.5 border-t"
        style={{ borderColor: "var(--chat-line, #2A313B)" }}
      >
        <span className="text-[11px] text-rose-400 font-medium">
          {isPastTime ? "Pick a future time" : ""}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            className="px-3 py-1.5 rounded-xl text-xs font-medium hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            style={{ color: "var(--chat-muted)" }}
          >
            Back
          </button>
          <button
            type="button"
            disabled={sending || isPastTime}
            onClick={() => onConfirm(composedDate)}
            className="px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-45 hover:opacity-90 transition"
            style={{
              backgroundColor: "var(--chat-accent, #8B7CFF)",
              color: "var(--chat-on-accent, #ffffff)",
            }}
          >
            {sending ? "Scheduling..." : "Schedule"}
          </button>
        </div>
      </div>
    </div>
  );
}
