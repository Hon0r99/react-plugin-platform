"use client";

import { addDays, toDateKey, todayKey, type DateKey } from "./streaks";

const WEEKS = 12;

function startOfWeek(date: Date): Date {
  return addDays(date, -date.getUTCDay());
}

function buildWeeks(): { key: DateKey; future: boolean }[][] {
  const gridStart = addDays(startOfWeek(new Date()), -(WEEKS - 1) * 7);
  const today = todayKey();

  return Array.from({ length: WEEKS }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => {
      const key = toDateKey(addDays(gridStart, week * 7 + day));
      return { key, future: key > today };
    })
  );
}

export function HeatmapGrid({
  checkinDates,
  onToggle,
  disabled = false,
}: {
  checkinDates: Set<DateKey>;
  onToggle: (date: DateKey) => void;
  disabled?: boolean;
}) {
  const weeks = buildWeeks();

  return (
    <div className="flex gap-0.5">
      {weeks.map((week, i) => (
        <div key={i} className="flex flex-col gap-0.5">
          {week.map(cell => {
            const checked = checkinDates.has(cell.key);
            const cellClass = cell.future
              ? "bg-transparent"
              : checked
                ? "bg-primary"
                : "bg-muted hover:bg-muted-foreground/40";
            return (
              <button
                key={cell.key}
                type="button"
                disabled={cell.future || disabled}
                title={`${cell.key}${checked ? " — done" : ""}`}
                aria-label={`${cell.key}${checked ? ", done" : ", not done"}`}
                onClick={() => onToggle(cell.key)}
                className={`size-3 rounded-sm transition-colors disabled:cursor-not-allowed ${cellClass}`}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}
