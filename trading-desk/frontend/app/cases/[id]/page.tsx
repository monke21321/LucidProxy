"use client";
import Link from "next/link";
import { use } from "react";
import { Feed } from "@/components/Feed";
import { ScoreBar, Stance } from "@/components/ui";
import { useApi } from "@/lib/desk";
import { pct, price, time, usd } from "@/lib/format";

function ModeTag({ r }: { r: any }) {
  if (!r) return null;
  return (
    <span className={`badge ${r.mode === "claude" ? "purple" : ""}`} title={r.llm_unavailable || ""}>
      {r.mode === "claude" ? "Claude" : r.mode === "rule" ? "rule" : "quant"}{r.llm_unavailable ? " · Claude unavailable" : ""}
    </span>
  );
}

export default function CaseFile({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data: e } = useApi<any>(`/api/evaluations/${id}`);
  if (!e) return <div className="empty">Loading case…</div>;
  const f = e.features || {};
  return (
    <>
      <div className="card" style={{ marginBottom: 16 }}>
        <h3>Case #{e.id} · <Link href={`/scanner/${e.token_address}`}>{e.symbol}</Link> · {time(e.ts)}</h3>
        <div style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
          <span className="muted small">Final decision</span> <Stance value={e.decision} />
          <span className="muted small">Strategist</span> <Stance value={e.judge?.verdict} />
          {e.outcome && <span className="small">What happened next: 15m {pct(e.outcome.ret_15m)} · 60m {pct(e.outcome.ret_60m)} · 4h {pct(e.outcome.ret_240m)} · peak {pct(e.outcome.max_up_pct)} · trough {pct(e.outcome.max_down_pct)}</span>}
        </div>
        <div className="banner blue" style={{ marginTop: 12, marginBottom: 0 }}>
          <b>Claude:</b> {e.head_trader?.explanation} <ModeTag r={e.head_trader} />
        </div>
      </div>

      {e.disagreements?.length > 0 && (
        <div className="banner amber">
          <b>Agents disagreed.</b>
          <ul className="list">{e.disagreements.map((d: any, i: number) => <li key={i}><b>{d.type}</b>: {d.detail}</li>)}</ul>
        </div>
      )}

      <div className="grid g3">
        <div className="card">
          <h3>Scout AI <ModeTag r={e.trend} /></h3>
          <ScoreBar value={e.trend?.score} kind="popularity" />
          <p className="small">{e.trend?.summary}</p>
          <div className="small muted">Organic attention: {e.trend?.organic_score?.toFixed?.(0)} / 100</div>
          {e.trend?.manipulation_flags?.length > 0 && <ul className="list small">{e.trend.manipulation_flags.map((x: string) => <li key={x}>{x}</li>)}</ul>}
          <div className="dim small">Social mentions: {e.trend?.social_mentions?.note}</div>
          <details><summary>Score components</summary><pre>{JSON.stringify(e.trend?.components, null, 2)}</pre></details>
        </div>
        <div className="card">
          <h3>Analyst AI <ModeTag r={e.research} /></h3>
          <ScoreBar value={e.research?.confidence} kind="confidence" />
          <p className="small"><b>{e.research?.headline}</b></p>
          <p className="small">{e.research?.token_history}</p>
          <p className="small"><b>Creator:</b> {e.research?.creator_history}</p>
          <p className="small"><b>Peers:</b> {e.research?.peer_comparison}</p>
          {e.research?.open_questions?.length > 0 && <><div className="muted small">Open questions</div><ul className="list small">{e.research.open_questions.map((x: string) => <li key={x}>{x}</li>)}</ul></>}
        </div>
        <div className="card">
          <h3>Sentinel AI <ModeTag r={e.risk} /></h3>
          <ScoreBar value={e.risk?.score} kind="risk" />
          <p className="small">{e.risk?.summary}</p>
          <ul className="list small">
            {(e.risk?.flags || []).map((x: any, i: number) => (
              <li key={i}><span className={`badge ${x.severity === "critical" || x.severity === "high" ? "red" : x.severity === "medium" ? "amber" : ""}`}>+{x.points}</span> {x.text}</li>
            ))}
          </ul>
        </div>
      </div>

      <div className="grid g2" style={{ marginTop: 16 }}>
        <div className="card">
          <h3>Strategist AI <ModeTag r={e.judge} /></h3>
          {e.judge?.thesis && <p className="small"><b>Thesis:</b> {e.judge.thesis}</p>}
          <p className="small">{e.judge?.reasoning}</p>
          {e.judge?.vetoes?.length > 0 && <><div className="muted small">Vetoes</div><ul className="list small">{e.judge.vetoes.map((x: string) => <li key={x}>{x}</li>)}</ul></>}
          {e.judge?.challenges?.length > 0 && <><div className="muted small">Challenges</div><ul className="list small">{e.judge.challenges.map((x: string) => <li key={x}>{x}</li>)}</ul></>}
          <div className="kv" style={{ marginTop: 10 }}>
            <div className="k">Planned size</div><div className="v">{usd(e.judge?.economics?.size_usd)}</div>
            <div className="k">Round-trip costs</div><div className="v">{e.judge?.economics?.round_trip_cost_pct}%</div>
            <div className="k">Reward / risk</div><div className="v">{e.judge?.economics?.reward_risk}</div>
            {e.judge?.plan && <>
              <div className="k">Stop / target</div><div className="v">{price(e.judge.plan.stop_loss_price)} / {price(e.judge.plan.take_profit_price)}</div>
              <div className="k">Trailing / max hold</div><div className="v">{e.judge.plan.trailing_stop_pct ?? "n/a"}% / {e.judge.plan.max_hold_minutes ?? "n/a"} min</div>
            </>}
            {e.head_trader?.risk_manager && <>
              <div className="k">Risk Manager</div><div className="v">{e.head_trader.risk_manager.passed ? "passed" : (e.head_trader.risk_manager.reason || "blocked")}</div>
            </>}
          </div>
        </div>
        <div className="card">
          <h3>Key data at decision time</h3>
          <div className="kv">
            <div className="k">Age</div><div className="v">{f.age_minutes?.toFixed?.(0)} min</div>
            <div className="k">Liquidity / mcap</div><div className="v">{usd(f.liquidity_usd)} / {usd(f.market_cap_usd)}</div>
            <div className="k">Trades 1h</div><div className="v">{f.buys_h1} buys / {f.sells_h1} sells, {f.buyers_h1 ?? "?"} buyers</div>
            <div className="k">Holders</div><div className="v">{f.holders ?? "n/a"} {f.holder_growth_per_hour != null ? `(+${f.holder_growth_per_hour.toFixed(0)}/h)` : ""}</div>
            <div className="k">Top-10 holders</div><div className="v">{f.top10_pct != null ? `${f.top10_pct.toFixed(1)}%` : "n/a"}</div>
            <div className="k">Creator holds</div><div className="v">{f.creator_pct != null ? `${f.creator_pct.toFixed(1)}%` : "n/a"}</div>
            <div className="k">Mint / freeze auth</div><div className="v">{f.mint_authority ? "ENABLED" : "none"} / {f.freeze_authority ? "ENABLED" : "none"}</div>
            <div className="k">Data gaps</div><div className="v">{f.data_gaps?.length ? f.data_gaps.join(", ") : "none"}</div>
          </div>
          <details style={{ marginTop: 10 }}><summary>All features</summary><pre>{JSON.stringify(f, null, 2)}</pre></details>
        </div>
      </div>

      <div className="section-title">Team conversation on this case</div>
      <div className="card"><Feed evaluationId={e.id} limit={100} /></div>
    </>
  );
}
