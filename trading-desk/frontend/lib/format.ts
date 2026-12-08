export const usd = (x: number | null | undefined, digits = 2) =>
  x === null || x === undefined || Number.isNaN(x)
    ? "n/a"
    : Math.abs(x) >= 1e6
    ? `$${(x / 1e6).toFixed(2)}M`
    : Math.abs(x) >= 1e4
    ? `$${(x / 1e3).toFixed(1)}K`
    : `$${x.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;

export const signedUsd = (x: number | null | undefined) =>
  x === null || x === undefined ? "n/a" : `${x >= 0 ? "+" : "-"}${usd(Math.abs(x))}`;

export const pct = (x: number | null | undefined, digits = 1) =>
  x === null || x === undefined || Number.isNaN(x) ? "n/a" : `${x >= 0 ? "+" : ""}${x.toFixed(digits)}%`;

export const num = (x: number | null | undefined, digits = 0) =>
  x === null || x === undefined ? "n/a" : x.toLocaleString(undefined, { maximumFractionDigits: digits });

export const price = (x: number | null | undefined) => {
  if (x === null || x === undefined) return "n/a";
  if (x === 0) return "$0";
  if (x < 0.0001) return `$${x.toExponential(3)}`;
  return `$${x.toPrecision(4)}`;
};

export function ago(ts: string | null | undefined): string {
  if (!ts) return "n/a";
  const t = new Date(ts.endsWith("Z") || ts.includes("+") ? ts : ts + "Z").getTime();
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return `${Math.floor(s)}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export function time(ts: string | null | undefined): string {
  if (!ts) return "";
  const d = new Date(ts.endsWith("Z") || ts.includes("+") ? ts : ts + "Z");
  return d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export const short = (a: string | null | undefined) => (a ? `${a.slice(0, 4)}…${a.slice(-4)}` : "");
