"use client";

import { useState } from "react";
import { BarChart3, Table2 } from "lucide-react";
import { BarChart, ChartLegend, SERIES_COLORS } from "@/components/dashboard/bar-chart";
import { cn } from "@/lib/utils";
import type { DailyStat } from "@/lib/types";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Format a YYYY-MM-DD calendar day without shifting it through a time zone. */
function dayLabel(day: string, withWeekday = false) {
  const [y, m, d] = day.split("-").map(Number);
  const base = `${MONTHS[m - 1]} ${d}`;
  if (!withWeekday) return base;
  const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${weekday}, ${base}, ${y}`;
}

const SERIES_META = [
  { key: "qr", label: "QR scans", color: SERIES_COLORS.qr },
  { key: "link", label: "Link clicks", color: SERIES_COLORS.link },
];

export function DailyChart({ data, height = 260 }: { data: DailyStat[]; height?: number }) {
  const [view, setView] = useState<"chart" | "table">("chart");

  const series = [
    { ...SERIES_META[0], values: data.map((d) => d.qr_scans) },
    { ...SERIES_META[1], values: data.map((d) => d.link_clicks) },
  ];

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <ChartLegend series={SERIES_META} />
        <div className="inline-flex rounded-lg border border-navy-100 p-0.5" role="group" aria-label="Display as">
          {(
            [
              { id: "chart", label: "Chart", Icon: BarChart3 },
              { id: "table", label: "Table", Icon: Table2 },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setView(id)}
              aria-pressed={view === id}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                view === id ? "bg-navy-950 text-white" : "text-navy-600 hover:text-navy-950",
              )}
            >
              <Icon className="size-3.5" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {view === "chart" ? (
        <BarChart
          labels={data.map((d) => dayLabel(d.day))}
          tooltipLabels={data.map((d) => dayLabel(d.day, true))}
          series={series}
          height={height}
          ariaLabel={`Daily QR scans and link clicks for the last ${data.length} days. Use the arrow keys to read each day, or switch to the table view.`}
          emptyMessage="No visits in this period yet. Scans and clicks will appear here as they happen."
        />
      ) : (
        <div className="max-h-[320px] overflow-auto rounded-lg border border-navy-100">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-navy-50 text-left text-xs text-navy-600">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">
                  Date
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  QR scans
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Link clicks
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Total
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-navy-100 tabular-nums">
              {[...data].reverse().map((d) => (
                <tr key={d.day}>
                  <td className="px-3 py-2 text-navy-700">{dayLabel(d.day, true)}</td>
                  <td className="px-3 py-2 text-right text-navy-950">{d.qr_scans}</td>
                  <td className="px-3 py-2 text-right text-navy-950">{d.link_clicks}</td>
                  <td className="px-3 py-2 text-right font-medium text-navy-950">{d.qr_scans + d.link_clicks}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
