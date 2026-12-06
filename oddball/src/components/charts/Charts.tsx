'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { clsx } from 'clsx';
import { useId, useState, type ReactNode } from 'react';
import { Segmented } from '@/components/ui/Controls';

/* ------------------------------------------------------------------ */
/* Chart frame with a chart/table toggle                               */
/* ------------------------------------------------------------------ */

export function ChartFrame({
  title,
  subtitle,
  legend,
  chart,
  table,
  className,
}: {
  title: string;
  subtitle?: ReactNode;
  legend?: ReactNode;
  chart: ReactNode;
  table: ReactNode;
  className?: string;
}) {
  const [view, setView] = useState<'chart' | 'table'>('chart');
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className={clsx('rounded-2xl border-2 border-line bg-card p-5 shadow-hard sm:p-6', className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id={headingId} className="font-display text-xl font-extrabold">
            {title}
          </h2>
          {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
        </div>
        <Segmented
          size="sm"
          label={`${title} view`}
          value={view}
          onChange={setView}
          options={[
            { value: 'chart', label: 'Chart' },
            { value: 'table', label: 'Table' },
          ]}
        />
      </div>
      {legend && view === 'chart' && <div className="mt-3">{legend}</div>}
      <div className="mt-5">{view === 'chart' ? chart : table}</div>
    </section>
  );
}

export function DataTable({
  caption,
  columns,
  rows,
}: {
  caption: string;
  columns: { label: string; align?: 'left' | 'right' }[];
  rows: ReactNode[][];
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[280px] text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b-2 border-line">
            {columns.map((c) => (
              <th
                key={c.label}
                scope="col"
                className={clsx('py-2 pr-3 font-mono text-[11px] font-semibold tracking-wider text-muted uppercase', c.align === 'right' ? 'text-right' : 'text-left')}
              >
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-hairline last:border-0">
              {r.map((cell, j) => (
                <td key={j} className={clsx('py-2 pr-3 tabular', columns[j]?.align === 'right' ? 'text-right' : 'text-left')}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Horizontal bar list (one bar per category, direct-labelled)         */
/* ------------------------------------------------------------------ */

export interface BarDatum {
  id: string;
  label: ReactNode;
  /** Plain text used for tooltips and accessible names. */
  text: string;
  value: number;
  color: string;
  detail?: string;
}

export function HBarChart({ data, unit = '' }: { data: BarDatum[]; unit?: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const total = data.reduce((sum, d) => sum + d.value, 0);
  const [hover, setHover] = useState<string | null>(null);
  return (
    <ul className="space-y-[2px]" role="list">
      {data.map((d, i) => {
        const pct = (d.value / max) * 100;
        const share = total ? Math.round((d.value / total) * 100) : 0;
        const tip = `${d.text}: ${d.value}${unit} (${share}%)${d.detail ? ` · ${d.detail}` : ''}`;
        return (
          <li
            key={d.id}
            className="group relative grid grid-cols-[7.5rem_1fr_auto] items-center gap-3 rounded-lg px-1 py-1.5 outline-none focus-visible:bg-ink/[0.05] sm:grid-cols-[9rem_1fr_auto]"
            tabIndex={0}
            aria-label={tip}
            onMouseEnter={() => setHover(d.id)}
            onMouseLeave={() => setHover((h) => (h === d.id ? null : h))}
            onFocus={() => setHover(d.id)}
            onBlur={() => setHover((h) => (h === d.id ? null : h))}
          >
            <span className="truncate text-sm font-semibold">{d.label}</span>
            <span className="relative h-5">
              <span className="absolute inset-y-0 left-0 w-full border-l-2 border-line/60" aria-hidden />
              <motion.span
                className="absolute inset-y-[2px] left-0 rounded-r-[4px]"
                style={{ background: d.color }}
                initial={{ width: 0 }}
                animate={{ width: `${Math.max(d.value ? 1.5 : 0, pct)}%` }}
                transition={{ type: 'spring', stiffness: 140, damping: 22, delay: i * 0.04 }}
                aria-hidden
              />
              <AnimatePresence>
                {hover === d.id && (
                  <motion.span
                    role="tooltip"
                    className="pointer-events-none absolute -top-9 z-10 rounded-lg border-2 border-line bg-ink px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-paper shadow-hard-sm"
                    style={{ left: `min(${pct}%, calc(100% - 4rem))` }}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.12 }}
                  >
                    {tip}
                  </motion.span>
                )}
              </AnimatePresence>
            </span>
            <span className="w-16 text-right font-mono text-sm font-semibold tabular">
              {d.value}
              <span className="ml-1 text-xs text-muted">{share}%</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/* ------------------------------------------------------------------ */
/* Column chart (single series over time, gaps for missing values)     */
/* ------------------------------------------------------------------ */

export interface ColumnDatum {
  id: string;
  /** Short axis label. */
  label: string;
  value: number | null;
  /** Tooltip text. */
  tip: string;
  href?: string;
  highlight?: boolean;
}

export function ColumnChart({
  data,
  max,
  color,
  height = 180,
  gridLines = [0.5, 1],
  formatTick = (v: number) => String(v),
  onSelect,
}: {
  data: ColumnDatum[];
  max: number;
  color: string;
  height?: number;
  gridLines?: number[];
  formatTick?: (v: number) => string;
  onSelect?: (d: ColumnDatum) => void;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const safeMax = Math.max(1, max);
  return (
    <div className="relative">
      <div className="flex">
        {/* y-axis ticks */}
        <div className="relative w-10 shrink-0" style={{ height }} aria-hidden>
          {[0, ...gridLines].map((g) => (
            <span
              key={g}
              className="absolute right-2 -translate-y-1/2 font-mono text-[10px] text-muted tabular"
              style={{ top: `${(1 - g) * 100}%` }}
            >
              {formatTick(Math.round(g * safeMax))}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1" style={{ height }}>
          {gridLines.map((g) => (
            <span
              key={g}
              className="absolute inset-x-0 border-t border-dashed border-hairline"
              style={{ top: `${(1 - g) * 100}%` }}
              aria-hidden
            />
          ))}
          <span className="absolute inset-x-0 bottom-0 border-t-2 border-line" aria-hidden />
          <ol className="absolute inset-0 flex items-end justify-between gap-[2px]">
            {data.map((d, i) => {
              const h = d.value === null ? 0 : (d.value / safeMax) * 100;
              const isHover = hover === d.id;
              const content = (
                <>
                  {d.value === null ? (
                    <span className="mb-1 size-1.5 rounded-full bg-ink/25" aria-hidden />
                  ) : (
                    <motion.span
                      className={clsx('w-full max-w-[22px] rounded-t-[4px]', isHover && 'ring-2 ring-line')}
                      style={{ background: color }}
                      initial={{ height: 0 }}
                      animate={{ height: `${Math.max(d.value > 0 ? 2 : 0.5, h)}%` }}
                      transition={{ type: 'spring', stiffness: 160, damping: 24, delay: i * 0.02 }}
                      aria-hidden
                    />
                  )}
                  <AnimatePresence>
                    {isHover && (
                      <motion.span
                        role="tooltip"
                        className={clsx(
                          'pointer-events-none absolute z-10 rounded-lg border-2 border-line bg-ink px-2.5 py-1 text-left text-xs font-semibold whitespace-nowrap text-paper shadow-hard-sm',
                          i > data.length / 2 ? 'right-0' : 'left-0',
                        )}
                        style={{ bottom: `calc(${Math.min(h, 100)}% + 10px)` }}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.12 }}
                      >
                        {d.tip}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </>
              );
              const common = {
                className:
                  'relative flex h-full flex-1 flex-col items-center justify-end rounded-md outline-none hover:bg-ink/[0.04] focus-visible:bg-ink/[0.06]',
                onMouseEnter: () => setHover(d.id),
                onMouseLeave: () => setHover((x) => (x === d.id ? null : x)),
                onFocus: () => setHover(d.id),
                onBlur: () => setHover((x) => (x === d.id ? null : x)),
                'aria-label': d.tip,
              };
              return (
                <li key={d.id} className="flex h-full flex-1">
                  {onSelect && d.value !== null ? (
                    <button type="button" {...common} onClick={() => onSelect(d)}>
                      {content}
                    </button>
                  ) : (
                    <span tabIndex={0} {...common}>
                      {content}
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      </div>
      <div className="ml-10 flex justify-between gap-[2px]" aria-hidden>
        {data.map((d, i) => (
          <span
            key={d.id}
            className={clsx(
              'flex-1 pt-1.5 text-center font-mono text-[10px] text-muted tabular',
              d.highlight && 'font-bold text-ink',
              // Thin the axis labels on narrow screens: keep first, last and every third.
              i !== 0 && i !== data.length - 1 && i % 3 !== 0 && 'max-sm:invisible',
            )}
          >
            {d.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Stat tile                                                           */
/* ------------------------------------------------------------------ */

export function StatTile({
  label,
  value,
  sub,
  icon,
  className,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <div className={clsx('rounded-2xl border-2 border-line bg-card p-4 shadow-hard-sm sm:p-5', className)}>
      <p className="flex items-center gap-1.5 font-mono text-[11px] font-semibold tracking-[0.14em] text-muted uppercase">
        {icon}
        {label}
      </p>
      <p className="mt-2 font-display text-3xl leading-none font-extrabold tabular sm:text-4xl">{value}</p>
      {sub && <p className="mt-1.5 text-sm text-muted">{sub}</p>}
    </div>
  );
}
