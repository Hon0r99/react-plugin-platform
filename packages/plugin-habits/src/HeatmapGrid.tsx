"use client";

import type { DateKey } from "./streaks";
import { addLocalDays } from "./localDate";

const WEEKS = 12;

function startOfWeek(dateKey: DateKey): DateKey {
  const [y, m, d] = dateKey.split("-").map(Number) as [number, number, number];
  const weekday = new Date(y, m - 1, d).getDay();
  return addLocalDays(dateKey, -weekday);
}

function buildWeeks(today: DateKey): { key: DateKey; future: boolean }[][] {
  const gridStart = addLocalDays(startOfWeek(today), -(WEEKS - 1) * 7);

  return Array.from({ length: WEEKS }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => {
      const key = addLocalDays(gridStart, week * 7 + day);
      return { key, future: key > today };
    })
  );
}

export function HeatmapGrid({
  checkinDates,
  today,
  onToggle,
  disabled = false,
}: {
  checkinDates: Set<DateKey>;
  today: DateKey;
  onToggle: (date: DateKey) => void;
  disabled?: boolean;
}) {
  const weeks = buildWeeks(today);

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
