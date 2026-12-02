import type { ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { formatNumber } from "@/lib/utils";

export function StatTile({
  label,
  value,
  icon,
  footer,
}: {
  label: string;
  value: number;
  icon?: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-navy-100 bg-white p-5 shadow-card">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[13px] font-medium text-navy-500">{label}</p>
        {icon && <span className="text-navy-300">{icon}</span>}
      </div>
      <p className="mt-2 text-3xl font-semibold tracking-tight text-navy-950">{formatNumber(value)}</p>
      {footer && <div className="mt-2 text-[13px] text-navy-500">{footer}</div>}
    </div>
  );
}

/** Signed change vs a named period, with icon + text (never color alone). */
export function Delta({ current, previous, period }: { current: number; previous: number; period: string }) {
  if (previous === 0) {
    return <span className="text-navy-500">{current > 0 ? `New activity vs ${period}` : `No change vs ${period}`}</span>;
  }
  const change = ((current - previous) / previous) * 100;
  const rounded = Math.round(change);
  if (rounded === 0) {
    return (
      <span className="inline-flex items-center gap-1 text-navy-500">
        <Minus className="size-3.5" aria-hidden="true" /> No change vs {period}
      </span>
    );
  }
  const up = rounded > 0;
  return (
    <span className={`inline-flex items-center gap-1 ${up ? "text-emerald-700" : "text-red-700"}`}>
      {up ? (
        <ArrowUpRight className="size-3.5" aria-hidden="true" />
      ) : (
        <ArrowDownRight className="size-3.5" aria-hidden="true" />
      )}
      <span className="font-medium">
        {up ? "Up" : "Down"} {Math.abs(rounded)}%
      </span>
      <span className="text-navy-500">vs {period}</span>
    </span>
  );
}
