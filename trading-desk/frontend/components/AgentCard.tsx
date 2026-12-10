"use client";
import { ago } from "@/lib/format";
import { ScoreBar } from "./ui";

export const AGENT_META: Record<string, { icon: string; color: string; role: string; tag: string }> = {
  head_trader: { icon: "◆", color: "#00ff9c", tag: "CLAUDE", role: "Central coordinator: weighs every agent and records the simulated decision" },
  trend: { icon: "⌖", color: "#4cc9ff", tag: "SCOUT", role: "Finds emerging meme coins, new launches, unusual activity and volume" },
  research: { icon: "◫", color: "#7dd3fc", tag: "ANALYST", role: "Charts, price structure, liquidity, market cap, suspicious behaviour" },
  risk: { icon: "⛨", color: "#fbbf24", tag: "SENTINEL", role: "Scam indicators, honeypot warnings, liquidity pulls, token risk" },
  judge: { icon: "♞", color: "#a3e635", tag: "STRATEGIST", role: "Combines findings into a trade plan and explains the opportunity" },
  risk_manager: { icon: "⚖", color: "#f472b6", tag: "RISK MANAGER", role: "Enforces your risk limits and pauses the simulation when hit" },
  execution: { icon: "⇄", color: "#34d399", tag: "EXECUTION", role: "Simulated fills with fees and slippage; stops and targets" },
  optimizer: { icon: "∿", color: "#86efac", tag: "OPTIMIZER", role: "Backtests and proposes strategy changes for your approval" },
};

export function AgentCard({ a }: { a: any }) {
  const meta = AGENT_META[a.name] || { icon: "•", color: "#34d399", role: "", tag: a.name };
  const working = a.status === "working";
  const kind = a.score_label === "risk" ? "risk" : a.score_label === "popularity" ? "popularity" : "confidence";
  return (
    <div className="card agent-card glow" style={{ borderColor: working ? `${meta.color}66` : undefined }}>
      <div className="head">
        <div className={`agent-avatar ${working ? "working" : ""}`} style={{ color: meta.color, borderColor: `${meta.color}55` }}>{meta.icon}</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="name">{a.title}</div>
          <div className="dim small">{meta.role}</div>
        </div>
        <div style={{ textAlign: "right" }}>
          <span className={`badge ${working ? "green" : a.status === "emergency_stopped" ? "red" : a.status === "paused" ? "amber" : ""}`}>
            <span className={`dot ${working ? "live" : a.status === "emergency_stopped" ? "bad" : ""}`} /> {a.status.replace("_", " ")}
          </span>
          <div style={{ marginTop: 6 }}>
            <span className={`badge ${a.llm_mode === "claude" ? "purple" : ""}`} title={a.llm_mode === "claude" ? "Last task used Claude" : "Last task used the quantitative model only"}>
              {a.llm_mode === "claude" ? "Claude" : "quant"}
            </span>
          </div>
        </div>
      </div>
      <div className="assignment">
        {working && <span className="typing" style={{ marginRight: 6 }}><span /><span /><span /></span>}
        {a.assignment || "Awaiting assignment"}
      </div>
      <div className="finding">{a.latest_finding || <span className="dim">No findings yet.</span>}</div>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span className="dim small" style={{ width: 90, textTransform: "capitalize" }}>{a.score_label || "score"}</span>
        <div style={{ flex: 1 }}>
          {a.score_label === "reward/risk" || a.score_label === "exposure %" ? <span className="mono small">{a.score?.toFixed(2) ?? "n/a"}{a.score_label === "exposure %" ? "%" : ""}</span> : <ScoreBar value={a.score} kind={kind as any} />}
        </div>
      </div>
      <div className="dim small mono">{a.tasks_completed} tasks · updated {ago(a.updated_at)}</div>
    </div>
  );
}
