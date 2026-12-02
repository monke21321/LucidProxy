"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { cn } from "@/lib/utils";

// Validated with the dataviz palette checker (light surface #ffffff):
// lightness band, chroma floor, CVD separation and 3:1 contrast all pass.
export const SERIES_COLORS = {
  qr: "#3f58e8",
  link: "#e0701f",
} as const;

export type Series = { key: string; label: string; color: string; values: number[] };

const GRID = "#e8ecf6";
const AXIS_TEXT = "#4f6298";

function niceTicks(max: number) {
  if (max <= 0) return [0, 1, 2, 3, 4];
  const raw = max / 4;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const residual = raw / magnitude;
  const step = Math.max(1, (residual <= 1 ? 1 : residual <= 2 ? 2 : residual <= 5 ? 5 : 10) * magnitude);
  const top = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= top + step / 2; v += step) ticks.push(v);
  return ticks;
}

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const full = new Intl.NumberFormat("en-US");
const formatTick = (v: number, top: number) => (top >= 10000 ? compact.format(v) : full.format(v));

/** Column path with a 4px rounded data-end and a square baseline. */
function columnPath(x: number, yTop: number, w: number, yBottom: number, roundTop: boolean) {
  const h = yBottom - yTop;
  const r = roundTop ? Math.min(4, w / 2, h) : 0;
  return `M${x},${yBottom}V${yTop + r}${r ? `Q${x},${yTop} ${x + r},${yTop}` : ""}H${x + w - r}${
    r ? `Q${x + w},${yTop} ${x + w},${yTop + r}` : ""
  }V${yBottom}Z`;
}

/**
 * Stacked (or single-series) column chart rendered as SVG.
 * - one y-axis, hairline solid gridlines, columns capped at 24px
 * - 2px surface gap between stacked segments
 * - per-column hover/focus tooltip; arrow keys move between columns
 */
export function BarChart({
  labels,
  tooltipLabels,
  series,
  height = 260,
  ariaLabel,
  emptyMessage,
  showTotal = true,
  maxXLabels = 7,
}: {
  labels: string[];
  tooltipLabels?: string[];
  series: Series[];
  height?: number;
  ariaLabel: string;
  emptyMessage?: string;
  showTotal?: boolean;
  maxXLabels?: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const tooltipId = useId();

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const n = labels.length;
  const totals = useMemo(
    () => labels.map((_, i) => series.reduce((sum, s) => sum + (s.values[i] ?? 0), 0)),
    [labels, series],
  );
  const max = Math.max(0, ...totals);
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1];
  const isEmpty = max === 0;

  const tickWidth = Math.max(...ticks.map((t) => formatTick(t, top).length)) * 7 + 12;
  const margin = { top: 12, right: 4, bottom: 28, left: tickWidth };
  const plotW = Math.max(0, width - margin.left - margin.right);
  const plotH = height - margin.top - margin.bottom;
  const band = n ? plotW / n : 0;
  const barW = Math.max(2, Math.min(24, band * 0.62));
  const y = (v: number) => margin.top + plotH - (v / top) * plotH;
  const xCenter = (i: number) => margin.left + band * i + band / 2;

  const labelStep = Math.max(1, Math.ceil(n / maxXLabels));
  const showLabel = (i: number) => (n - 1 - i) % labelStep === 0;

  function onKeyDown(e: KeyboardEvent<SVGSVGElement>) {
    if (!n) return;
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const delta = e.key === "ArrowRight" ? 1 : -1;
      setActive((prev) => Math.min(n - 1, Math.max(0, (prev ?? (delta > 0 ? -1 : n)) + delta)));
    } else if (e.key === "Home") {
      setActive(0);
    } else if (e.key === "End") {
      setActive(n - 1);
    } else if (e.key === "Escape") {
      setActive(null);
    }
  }

  const tooltipLeft = active !== null ? Math.min(Math.max(xCenter(active), 80), Math.max(80, width - 80)) : 0;

  return (
    <div ref={containerRef} className="relative w-full select-none" style={{ height }}>
      {width > 0 && (
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={ariaLabel}
          aria-describedby={active !== null ? tooltipId : undefined}
          tabIndex={0}
          onKeyDown={onKeyDown}
          onBlur={() => setActive(null)}
          onMouseLeave={() => setActive(null)}
          className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-accent-500/40"
        >
          {/* gridlines + y ticks */}
          {ticks.map((t) => (
            <g key={t}>
              <line x1={margin.left} x2={width - margin.right} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth={1} />
              <text
                x={margin.left - 8}
                y={y(t)}
                dy="0.32em"
                textAnchor="end"
                fontSize={11}
                fill={AXIS_TEXT}
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {formatTick(t, top)}
              </text>
            </g>
          ))}

          {/* columns */}
          {labels.map((label, i) => {
            const x = xCenter(i) - barW / 2;
            let cumulative = 0;
            const lastNonZero = series.reduce((acc, s, si) => ((s.values[i] ?? 0) > 0 ? si : acc), -1);
            const dimmed = active !== null && active !== i;
            return (
              <g key={label + i} opacity={dimmed ? 0.45 : 1} style={{ transition: "opacity 150ms" }}>
                {series.map((s, si) => {
                  const value = s.values[i] ?? 0;
                  if (value <= 0) return null;
                  const hasBelow = cumulative > 0;
                  const yBottom = y(cumulative) - (hasBelow ? 2 : 0);
                  cumulative += value;
                  let yTop = y(cumulative);
                  if (yBottom - yTop < 2) yTop = yBottom - 2; // keep tiny values visible
                  return (
                    <path
                      key={s.key}
                      d={columnPath(x, yTop, barW, yBottom, si === lastNonZero)}
                      fill={s.color}
                    />
                  );
                })}
              </g>
            );
          })}

          {/* x labels */}
          {labels.map((label, i) => {
            if (!showLabel(i)) return null;
            // Keep edge labels inside the chart instead of clipping them.
            const half = label.length * 3.2;
            const cx = xCenter(i);
            const anchor = cx + half > width ? "end" : cx - half < margin.left - 8 ? "start" : "middle";
            const x = anchor === "end" ? width - 1 : anchor === "start" ? cx - band / 2 : cx;
            return (
              <text key={`x-${i}`} x={x} y={height - 8} textAnchor={anchor} fontSize={11} fill={AXIS_TEXT}>
                {label}
              </text>
            );
          })}

          {/* baseline */}
          <line
            x1={margin.left}
            x2={width - margin.right}
            y1={y(0)}
            y2={y(0)}
            stroke="#ced6ea"
            strokeWidth={1}
          />

          {/* hover hit targets (full band, bigger than the mark) */}
          {labels.map((label, i) => (
            <rect
              key={`hit-${i}`}
              x={margin.left + band * i}
              y={margin.top}
              width={band}
              height={plotH}
              fill="transparent"
              onMouseEnter={() => setActive(i)}
              onMouseMove={() => setActive(i)}
              onClick={() => setActive(i)}
            />
          ))}
        </svg>
      )}

      {isEmpty && emptyMessage && (
        <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 px-6 text-center">
          <p className="mx-auto inline-block rounded-lg bg-white/90 px-3 py-2 text-sm text-navy-500">{emptyMessage}</p>
        </div>
      )}

      {active !== null && width > 0 && (
        <div
          id={tooltipId}
          role="status"
          className="pointer-events-none absolute top-0 z-10 min-w-36 -translate-x-1/2 animate-fade-in rounded-lg border border-navy-100 bg-white px-3 py-2.5 text-[13px] shadow-lift"
          style={{ left: tooltipLeft }}
        >
          <p className="mb-1.5 font-medium text-navy-500">{tooltipLabels?.[active] ?? labels[active]}</p>
          <ul className="space-y-1">
            {series.map((s) => (
              <li key={s.key} className="flex items-center gap-2">
                <span className="h-0.5 w-3 rounded-full" style={{ background: s.color }} aria-hidden="true" />
                <span className="font-semibold tabular-nums text-navy-950">{full.format(s.values[active] ?? 0)}</span>
                <span className="text-navy-500">{s.label}</span>
              </li>
            ))}
            {showTotal && series.length > 1 && (
              <li className="mt-1 flex items-center gap-2 border-t border-navy-100 pt-1">
                <span className="w-3" aria-hidden="true" />
                <span className="font-semibold tabular-nums text-navy-950">{full.format(totals[active])}</span>
                <span className="text-navy-500">total</span>
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

export function ChartLegend({ series, className }: { series: Pick<Series, "key" | "label" | "color">[]; className?: string }) {
  if (series.length < 2) return null;
  return (
    <ul className={cn("flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-navy-600", className)}>
      {series.map((s) => (
        <li key={s.key} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px]" style={{ background: s.color }} aria-hidden="true" />
          {s.label}
        </li>
      ))}
    </ul>
  );
}
