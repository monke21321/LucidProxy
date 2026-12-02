"use client";

import { BarChart, SERIES_COLORS } from "@/components/dashboard/bar-chart";
import type { Breakdown } from "@/lib/types";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function hourLabel(h: number) {
  const suffix = h < 12 ? "am" : "pm";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}${suffix}`;
}

export function WeekdayChart({ weekdays }: { weekdays: Breakdown["weekdays"] }) {
  const values = WEEKDAYS.map((_, i) => Number(weekdays[String(i + 1)] ?? 0));
  return (
    <BarChart
      labels={WEEKDAYS}
      tooltipLabels={WEEKDAY_NAMES}
      series={[{ key: "visits", label: "visits", color: SERIES_COLORS.qr, values }]}
      height={200}
      ariaLabel="Visits by day of the week. Use the arrow keys to read each day."
      emptyMessage="No visits yet"
      maxXLabels={7}
    />
  );
}

export function HourChart({ hours }: { hours: Breakdown["hours"] }) {
  const values = Array.from({ length: 24 }, (_, h) => Number(hours[String(h)] ?? 0));
  return (
    <BarChart
      labels={Array.from({ length: 24 }, (_, h) => hourLabel(h))}
      tooltipLabels={Array.from({ length: 24 }, (_, h) => `${hourLabel(h)} – ${hourLabel((h + 1) % 24)}`)}
      series={[{ key: "visits", label: "visits", color: SERIES_COLORS.qr, values }]}
      height={200}
      ariaLabel="Visits by hour of day in your time zone. Use the arrow keys to read each hour."
      emptyMessage="No visits yet"
      maxXLabels={6}
    />
  );
}
