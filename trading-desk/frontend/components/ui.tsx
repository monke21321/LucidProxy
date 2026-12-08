"use client";
import { useRef, useState } from "react";

export function Stat({ label, value, sub, tone }: { label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: "pos" | "neg" | "" }) {
  return (
    <div className="card stat glow">
      <div className="label">{label}</div>
      <div className={`value ${tone || ""}`}>{value}</div>
      {sub !== undefined && <div className="sub">{sub}</div>}
    </div>
  );
}

export function ScoreBar({ value, kind }: { value: number | null | undefined; kind: "risk" | "popularity" | "confidence" }) {
  if (value === null || value === undefined) return <span className="dim small mono">n/a</span>;
  const v = Math.max(0, Math.min(100, value));
  let color = "var(--blue)";
  if (kind === "risk") color = v >= 60 ? "var(--red)" : v >= 35 ? "var(--amber)" : "var(--green)";
  if (kind === "popularity") color = v >= 65 ? "var(--green)" : v >= 40 ? "var(--blue)" : "var(--dim)";
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <span className="mono small" style={{ width: 26, textAlign: "right" }}>{Math.round(v)}</span>
      <div className="scorebar" style={{ flex: 1 }}>
        <div style={{ width: `${v}%`, background: color, boxShadow: `0 0 10px ${color}` }} />
      </div>
    </div>
  );
}

const stanceTone: Record<string, string> = { pursue: "green", buy: "green", approve: "green", caution: "amber", avoid: "red", reject: "red" };
export function Stance({ value }: { value?: string | null }) {
  if (!value) return <span className="dim small">n/a</span>;
  return <span className={`badge ${stanceTone[value] || ""}`}>{value}</span>;
}

export function ModeBadge({ mode }: { mode: string }) {
  const tone = mode === "RUNNING" ? "green" : mode === "EMERGENCY_STOPPED" ? "red" : mode === "PAUSED" ? "amber" : "";
  const dot = mode === "RUNNING" ? "live" : mode === "EMERGENCY_STOPPED" ? "bad" : mode === "PAUSED" ? "warn" : "";
  return (
    <span className={`badge ${tone}`}>
      <span className={`dot ${dot}`} /> {mode.replace("_", " ")}
    </span>
  );
}

/** Single-series line/area chart with a hover crosshair and tooltip. No legend (one series). */
export function LineChart({
  points, height = 220, format = (v: number) => v.toFixed(2), color = "#a879ff", baseline,
}: {
  points: { t: number; v: number }[]; height?: number; format?: (v: number) => string; color?: string; baseline?: number;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  if (points.length < 2) return <div className="empty" style={{ height }}>Not enough data yet. The chart fills in as the desk records real snapshots.</div>;
  const W = 800, H = height, pad = { l: 8, r: 64, t: 10, b: 22 };
  const ts = points.map((p) => p.t), vs = points.map((p) => p.v);
  const t0 = Math.min(...ts), t1 = Math.max(...ts);
  let lo = Math.min(...vs, baseline ?? Infinity), hi = Math.max(...vs, baseline ?? -Infinity);
  if (hi === lo) { hi += Math.abs(hi) * 0.01 || 1; lo -= Math.abs(lo) * 0.01 || 1; }
  const x = (t: number) => pad.l + ((t - t0) / (t1 - t0 || 1)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b);
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");
  const area = `${d} L${x(t1)},${H - pad.b} L${x(t0)},${H - pad.b} Z`;
  const ticks = [lo, (lo + hi) / 2, hi];
  const gid = `g${color.replace("#", "")}`;
  const onMove = (e: React.MouseEvent) => {
    const r = ref.current!.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    let best = 0, bd = Infinity;
    points.forEach((p, i) => { const dd = Math.abs(x(p.t) - px); if (dd < bd) { bd = dd; best = i; } });
    setHover(best);
  };
  const hp = hover !== null ? points[hover] : null;
  return (
    <div style={{ position: "relative" }}>
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} width="100%" height={H} preserveAspectRatio="none" onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
        <defs>
          <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.28" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((tv, i) => (
          <g key={i}>
            <line x1={pad.l} x2={W - pad.r} y1={y(tv)} y2={y(tv)} stroke="rgba(148,120,255,0.1)" />
            <text x={W - pad.r + 6} y={y(tv) + 4} fill="#6a6492" fontSize="11" fontFamily="monospace">{format(tv)}</text>
          </g>
        ))}
        {baseline !== undefined && <line x1={pad.l} x2={W - pad.r} y1={y(baseline)} y2={y(baseline)} stroke="#6a6492" strokeDasharray="4 4" />}
        <path d={area} fill={`url(#${gid})`} />
        <path d={d} fill="none" stroke={color} strokeWidth={2} vectorEffect="non-scaling-stroke" style={{ filter: `drop-shadow(0 0 6px ${color})` }} />
        <text x={pad.l} y={H - 6} fill="#6a6492" fontSize="11" fontFamily="monospace">{new Date(t0).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</text>
        <text x={W - pad.r} y={H - 6} fill="#6a6492" fontSize="11" fontFamily="monospace" textAnchor="end">{new Date(t1).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</text>
        {hp && (
          <g>
            <line x1={x(hp.t)} x2={x(hp.t)} y1={pad.t} y2={H - pad.b} stroke="rgba(233,230,255,0.35)" />
            <circle cx={x(hp.t)} cy={y(hp.v)} r={5} fill={color} stroke="#07060d" strokeWidth={2} />
          </g>
        )}
      </svg>
      {hp && (
        <div className="chart-tip" style={{ left: `${(x(hp.t) / W) * 100}%`, top: (y(hp.v) / H) * H }}>
          {format(hp.v)} · {new Date(hp.t).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
        </div>
      )}
    </div>
  );
}
