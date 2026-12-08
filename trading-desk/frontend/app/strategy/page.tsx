"use client";
import { Fragment, useState } from "react";
import { post } from "@/lib/api";
import { useApi } from "@/lib/desk";
import { pct, signedUsd, time } from "@/lib/format";

const KEYS = ["max_risk_score", "min_popularity", "min_liquidity_usd", "max_top10_pct", "position_size_pct", "stop_loss_pct",
  "take_profit_pct", "trailing_stop_pct", "max_hold_minutes", "min_reward_risk", "max_open_positions", "daily_loss_limit_pct"];

function Metrics({ m }: { m: any }) {
  if (!m) return null;
  return (
    <div className="kv small">
      <div className="k">Trades</div><div className="v">{m.trades}</div>
      <div className="k">Net P&L</div><div className="v">{signedUsd(m.net_pnl)} ({pct(m.return_pct)})</div>
      <div className="k">Max drawdown</div><div className="v">{m.max_drawdown_pct?.toFixed(1)}%</div>
      <div className="k">Profit factor</div><div className="v">{m.profit_factor?.toFixed?.(2) ?? "n/a"}</div>
      <div className="k">Sortino / trade</div><div className="v">{m.sortino_per_trade?.toFixed?.(2) ?? "n/a"}</div>
      <div className="k">Win rate</div><div className="v">{m.win_rate != null ? `${m.win_rate.toFixed(0)}%` : "n/a"}</div>
    </div>
  );
}

export default function Strategy() {
  const { data, reload } = useApi<any>("/api/strategies", { refreshMs: 60000 });
  const { data: lessons, reload: reloadLessons } = useApi<any>("/api/optimizer/lessons", { refreshMs: 60000 });
  const [bt, setBt] = useState<Record<number, any>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const run = async (fn: () => Promise<any>) => {
    setBusy(true); setErr(null);
    try { await fn(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <>
      {err && <div className="banner red">{err}</div>}
      <div className="banner blue">
        The Strategy Optimizer backtests on real 1-minute candles recorded for tokens the desk evaluated, and ranks strategies by return minus
        drawdown plus Sortino, not by win rate. It can only <b>propose</b> changes; you approve them here.
      </div>
      {(data?.proposals || []).filter((p: any) => p.status === "pending").map((p: any) => (
        <div key={p.id} className="card" style={{ marginBottom: 16, borderColor: "var(--purple)" }}>
          <h3>Pending proposal #{p.id}: {p.name}</h3>
          <p className="small">{p.rationale}</p>
          <div className="grid g2">
            <Metrics m={p.backtest?.metrics} />
            <pre>{JSON.stringify(Object.fromEntries(KEYS.map((k) => [k, p.params[k]])), null, 1)}</pre>
          </div>
          <div style={{ display: "flex", gap: 10, marginTop: 10 }}>
            <button className="btn green" disabled={busy} onClick={() => run(async () => { await post(`/api/proposals/${p.id}/approve`); reload(); })}>Approve & activate</button>
            <button className="btn red" disabled={busy} onClick={() => run(async () => { await post(`/api/proposals/${p.id}/reject`); reload(); })}>Reject</button>
          </div>
        </div>
      ))}
      <div className="grid g3">
        {(data?.strategies || []).map((s: any) => (
          <div key={s.id} className="card" style={{ borderColor: s.active ? "var(--green)" : undefined }}>
            <h3>{s.name} {s.active && <span className="badge green">active</span>}</h3>
            <div className="small muted" style={{ marginBottom: 10 }}>{s.description}</div>
            <div className="kv small">
              {KEYS.map((k) => (<Fragment key={k}><div className="k">{k.replace(/_/g, " ")}</div><div className="v">{String(s.params[k] ?? "")}</div></Fragment>))}
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
              <button className="btn sm" disabled={busy} onClick={() => run(async () => { const r = await post("/api/backtest", { strategy_id: s.id }); setBt((b) => ({ ...b, [s.id]: r })); })}>Backtest</button>
              {!s.active && <button className="btn sm green" disabled={busy} onClick={() => run(async () => { await post(`/api/strategies/${s.id}/activate`); reload(); })}>Activate</button>}
            </div>
            {bt[s.id] && (
              <div style={{ marginTop: 12 }}>
                <Metrics m={bt[s.id].metrics} />
                <div className="dim small" style={{ marginTop: 6 }}>{bt[s.id].cases_considered} recorded cases. Skipped: {JSON.stringify(bt[s.id].skipped)}</div>
                <div className="dim small">{bt[s.id].note}</div>
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="grid g2" style={{ marginTop: 16 }}>
        <div className="card">
          <h3>Optimizer lessons {lessons?.mode && <span className={`badge ${lessons.mode === "claude" ? "purple" : ""}`}>{lessons.mode}</span>}</h3>
          {lessons?.lessons?.length ? <ul className="list small">{lessons.lessons.map((l: string, i: number) => <li key={i}>{l}</li>)}</ul> : <div className="empty">No lessons yet. They appear after the first optimizer cycle with recorded outcomes.</div>}
          <div className="dim small">Updated {lessons?.updated ? time(lessons.updated) : "never"}. These lessons are passed to the Head Trader with every decision.</div>
          <button className="btn sm" style={{ marginTop: 10 }} disabled={busy} onClick={() => run(async () => { await post("/api/optimizer/run"); reloadLessons(); reload(); })}>Run optimizer now</button>
        </div>
        <div className="card">
          <h3>Past proposals</h3>
          <table><tbody>
            {(data?.proposals || []).filter((p: any) => p.status !== "pending").map((p: any) => (
              <tr key={p.id}><td className="mono small">{time(p.ts)}</td><td>{p.name}</td><td><span className={`badge ${p.status === "approved" ? "green" : "red"}`}>{p.status}</span></td></tr>
            ))}
          </tbody></table>
          {!(data?.proposals || []).some((p: any) => p.status !== "pending") && <div className="empty">None yet.</div>}
        </div>
      </div>
    </>
  );
}
