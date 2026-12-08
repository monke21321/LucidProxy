"use client";
import { ago } from "@/lib/format";
import { ScoreBar } from "./ui";

export const AGENT_META: Record<string, { icon: string; color: string; role: string }> = {
  head_trader: { icon: "◆", color: "#a879ff", role: "Coordinates the team and makes the final simulated call" },
  trend: { icon: "↗", color: "#4cc9ff", role: "Finds tokens gaining real attention; flags manufactured hype" },
  research: { icon: "⌕", color: "#7aa2ff", role: "Investigates token, creator and peer history" },
  risk: { icon: "⚠", color: "#ffc24c", role: "Hunts rug pulls, insiders and contract dangers" },
  judge: { icon: "⚖", color: "#ff7ad9", role: "Independent reviewer with veto power" },
  execution: { icon: "⇄", color: "#3dffa8", role: "Simulated fills, stops, targets and P&L" },
  optimizer: { icon: "∿", color: "#b6ff5c", role: "Backtests and proposes strategy changes for approval" },
};

export function AgentCard({ a }: { a: any }) {
  const meta = AGENT_META[a.name] || { icon: "•", color: "#a879ff", role: "" };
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
          {a.score_label === "reward/risk" ? <span className="mono small">{a.score?.toFixed(2) ?? "n/a"}</span> : <ScoreBar value={a.score} kind={kind as any} />}
        </div>
      </div>
      <div className="dim small mono">{a.tasks_completed} tasks · updated {ago(a.updated_at)}</div>
    </div>
  );
}
