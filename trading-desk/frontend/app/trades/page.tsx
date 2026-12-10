"use client";
import Link from "next/link";
import { useState } from "react";
import { post } from "@/lib/api";
import { useApi } from "@/lib/desk";
import { pct, price, signedUsd, time, usd } from "@/lib/format";

export default function Trades() {
  const [status, setStatus] = useState("");
  const { data, reload } = useApi<any[]>(`/api/positions?limit=500${status ? `&status=${status}` : ""}`, { refreshMs: 20000, events: ["trade", "positions"] });
  const [err, setErr] = useState<string | null>(null);
  const close = async (id: number) => {
    if (!confirm("Close this simulated position at the next quote?")) return;
    try { await post(`/api/positions/${id}/close`); reload(); } catch (e: any) { setErr(e.message); }
  };
  return (
    <div className="card">
      {err && <div className="banner red">{err}</div>}
      <div className="filters">
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All positions</option><option value="open">Open</option><option value="closed">Closed</option>
        </select>
        <span className="dim small">Fills include modelled AMM price impact, latency slippage and venue fees.</span>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Token</th><th>Entry</th><th>Exit</th><th className="num">Size</th><th className="num">P&L</th><th>Agent approvals</th><th>Reason</th><th /></tr>
          </thead>
          <tbody>
            {(data || []).map((p) => {
              const buy = p.trades.find((t: any) => t.side === "buy");
              const sell = p.trades.find((t: any) => t.side === "sell");
              const pnl = p.status === "open" ? p.unrealized_pnl_usd : p.pnl_usd;
              return (
                <tr key={p.id}>
                  <td><Link href={`/scanner/${p.token_address}`}><b>{p.symbol}</b></Link><div className="dim small">#{p.id} · {p.status}{p.manual ? " · manual" : ""}</div></td>
                  <td className="small mono">{time(p.opened_at)}<br />{price(p.entry_price)} <span className="dim">(mid {price(p.entry_mid)}, {buy?.slippage_bps?.toFixed(0)} bps, fee {usd(buy?.fee_usd)})</span></td>
                  <td className="small mono">{p.status === "closed" ? <>{time(p.closed_at)}<br />{price(p.exit_price)} <span className="dim">{p.exit_reason}{sell ? `, ${sell.slippage_bps.toFixed(0)} bps` : ""}</span></> :
                    <>open · last {price(p.last_price)}<br /><span className="dim">stop {price(p.stop_loss)} · target {price(p.take_profit)}</span></>}</td>
                  <td className="num">{usd(p.cost_usd)}</td>
                  <td className={`num ${(pnl ?? 0) >= 0 ? "pos" : "neg"}`}>{signedUsd(pnl)}<div className="small">{p.status === "closed" ? pct(p.pnl_pct) : "unrealized"}</div></td>
                  <td>{p.manual ? <span className="badge blue">operator order</span> :
                    <div className="flex flex-wrap gap-1" style={{ maxWidth: 260 }}>{(p.approvals || []).map((a: any) => (
                      <span key={a.agent} className={`badge ${a.approved ? "green" : "red"}`} title={`${a.agent}: ${a.view ?? "n/a"}`}>{a.approved ? "✓" : "✗"} {a.agent}</span>
                    ))}</div>}</td>
                  <td className="small" style={{ maxWidth: 380 }}>{p.manual ? "Manual paper order placed from the Token Terminal." : p.evaluation?.head_trader_explanation}
                    {p.evaluation && <> <Link href={`/cases/${p.evaluation.id}`}>case</Link></>}</td>
                  <td>{p.status === "open" && <button className="btn sm" onClick={() => close(p.id)}>Close</button>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {data && !data.length && <div className="empty">No simulated trades yet.</div>}
      </div>
    </div>
  );
}
