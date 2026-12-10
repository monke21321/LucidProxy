"use client";
import { useEffect, useState } from "react";
import { useApi, useDesk } from "@/lib/desk";
import { AGENT_META } from "./AgentCard";

/** Central AI status. The status text comes from the backend's real current activity (/api/status + "phase" events). */
export function Orb() {
  const { subscribe } = useDesk();
  const { data, reload } = useApi<any>("/api/status", { refreshMs: 10000, events: ["control", "agent"] });
  const [phase, setPhase] = useState<string | null>(null);
  useEffect(() => subscribe((t, d) => { if (t === "phase") setPhase(d.phase); }), [subscribe]);
  useEffect(() => { if (data) setPhase(data.phase); }, [data]);
  const ph = phase || "…";
  const cls = ph.toLowerCase().split(" ")[0].replace("emergency", "emergency");
  const working: string[] = data?.working_agents || [];
  const color = cls === "emergency" ? "#ff4d7a" : cls === "paused" || cls === "stopped" ? "#ffc24c" : "#00ff9c";
  const ticks = Array.from({ length: 60 }, (_, i) => i);
  return (
    <div className="orb-wrap">
      <div className={`orb ${cls}`} onClick={reload}>
        <svg viewBox="0 0 260 260">
          <defs>
            <radialGradient id="orbcore" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={color} stopOpacity="0.55" />
              <stop offset="55%" stopColor={color} stopOpacity="0.12" />
              <stop offset="100%" stopColor={color} stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle className="core" cx="130" cy="130" r="92" fill="url(#orbcore)" />
          <g className="ring-spin">
            {ticks.map((i) => (
              <line key={i} x1="130" y1="8" x2="130" y2={i % 5 === 0 ? 20 : 14} stroke={color} strokeOpacity={i % 5 === 0 ? 0.9 : 0.35}
                strokeWidth={i % 5 === 0 ? 2 : 1} transform={`rotate(${i * 6} 130 130)`} />
            ))}
          </g>
          <g className="ring-spin-rev">
            <circle cx="130" cy="130" r="104" fill="none" stroke={color} strokeOpacity="0.5" strokeWidth="2" strokeDasharray="60 22 8 22" />
          </g>
          <circle cx="130" cy="130" r="80" fill="none" stroke={color} strokeOpacity="0.25" strokeWidth="1" />
          <g className="ring-spin">
            <circle cx="130" cy="130" r="70" fill="none" stroke={color} strokeOpacity="0.7" strokeWidth="3" strokeDasharray="40 400" strokeLinecap="round" />
          </g>
        </svg>
        <div className="orb-label">
          <div className="dim small mono" style={{ letterSpacing: "0.2em" }}>CLAUDE</div>
          <div className="orb-status">{ph}</div>
          <div className="dim small mono" style={{ marginTop: 4 }}>{data ? `${data.active_agents}/${data.total_agents} agents active` : ""}</div>
        </div>
      </div>
      <div className="flex flex-wrap justify-center gap-1.5 mt-2 min-h-6">
        {working.length ? working.map((w) => (
          <span key={w} className="badge green"><span className="dot live" /> {AGENT_META[w]?.tag || w}</span>
        )) : <span className="dim small">{ph === "IDLE" ? "Agents waiting for the next scan" : ""}</span>}
      </div>
    </div>
  );
}
