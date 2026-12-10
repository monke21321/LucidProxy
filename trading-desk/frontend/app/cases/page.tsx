"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ScoreBar, Stance } from "@/components/ui";
import { useApi } from "@/lib/desk";
import { pct, time } from "@/lib/format";

export default function Cases() {
  const router = useRouter();
  const [decision, setDecision] = useState("");
  const { data } = useApi<any[]>(`/api/evaluations?limit=300${decision ? `&decision=${decision}` : ""}`, { events: ["evaluation"], refreshMs: 30000 });
  return (
    <div className="card">
      <div className="filters">
        <select value={decision} onChange={(e) => setDecision(e.target.value)}>
          <option value="">All decisions</option>
          {["buy", "reject", "cancelled", "error"].map((d) => <option key={d}>{d}</option>)}
        </select>
        <span className="dim small">Every opportunity the team evaluated, with each agent&apos;s view and what actually happened afterwards.</span>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Time</th><th>Token</th><th>Popularity</th><th>Risk</th><th>Strategist</th><th>Claude</th><th>Disagreements</th><th className="num">60m later</th><th>Explanation</th></tr>
          </thead>
          <tbody>
            {(data || []).map((e) => (
              <tr key={e.id} className="clickable" onClick={() => router.push(`/cases/${e.id}`)}>
                <td className="mono small">{time(e.ts)}</td>
                <td><b>{e.symbol}</b></td>
                <td style={{ width: 110 }}><ScoreBar value={e.popularity_score} kind="popularity" /></td>
                <td style={{ width: 110 }}><ScoreBar value={e.risk_score} kind="risk" /></td>
                <td><Stance value={e.judge_verdict} /></td>
                <td><Stance value={e.decision} /></td>
                <td className="small">{e.disagreements?.length ? <span className="badge amber">{e.disagreements.length}</span> : <span className="dim">none</span>}</td>
                <td className={`num ${(e.outcome?.ret_60m ?? 0) >= 0 ? "pos" : "neg"}`}>{e.outcome ? pct(e.outcome.ret_60m) : <span className="dim">pending</span>}</td>
                <td className="small" style={{ maxWidth: 420 }}>{e.head_trader_explanation}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {data && !data.length && <div className="empty">No evaluations yet.</div>}
      </div>
    </div>
  );
}
