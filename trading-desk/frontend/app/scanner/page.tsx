"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ScoreBar, Stance } from "@/components/ui";
import { Star } from "@/components/Watchlist";
import { useApi } from "@/lib/desk";
import { ago, num, usd } from "@/lib/format";

const COLS: [string, string, boolean][] = [
  ["symbol", "Token", false], ["market_cap", "Market cap", true], ["volume", "Vol 1h", true], ["liquidity", "Liquidity", true],
  ["holders", "Holders", true], ["popularity", "Popularity", true], ["risk", "Risk", true], ["recs", "Agent recommendations", false],
  ["status", "Status", false], ["first_seen", "Seen", true],
];

export default function Scanner() {
  const router = useRouter();
  const { data: wl, reload: reloadWl } = useApi<any[]>("/api/watchlist");
  const starred = new Set((wl || []).map((w) => w.address));
  const [sort, setSort] = useState("first_seen");
  const [order, setOrder] = useState<"desc" | "asc">("desc");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [minLiq, setMinLiq] = useState("");
  const [maxRisk, setMaxRisk] = useState("");
  const [evaluated, setEvaluated] = useState(false);
  const qs = new URLSearchParams({ sort, order, limit: "300" });
  if (q) qs.set("q", q);
  if (status) qs.set("status", status);
  if (minLiq) qs.set("min_liquidity", minLiq);
  if (maxRisk) qs.set("max_risk", maxRisk);
  if (evaluated) qs.set("evaluated_only", "true");
  const { data } = useApi<any[]>(`/api/tokens?${qs}`, { refreshMs: 20000, events: ["scanner", "evaluation"] });

  const click = (k: string, sortable: boolean) => {
    if (!sortable) return;
    if (k === sort) setOrder(order === "desc" ? "asc" : "desc");
    else { setSort(k); setOrder("desc"); }
  };
  return (
    <div className="card">
      <div className="filters">
        <input placeholder="Search symbol, name or address" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 260 }} />
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {["discovered", "queued", "evaluating", "approved", "rejected", "traded", "error"].map((s) => <option key={s}>{s}</option>)}
        </select>
        <input placeholder="Min liquidity $" value={minLiq} onChange={(e) => setMinLiq(e.target.value.replace(/[^0-9.]/g, ""))} style={{ width: 140 }} />
        <input placeholder="Max risk (0-100)" value={maxRisk} onChange={(e) => setMaxRisk(e.target.value.replace(/[^0-9.]/g, ""))} style={{ width: 140 }} />
        <label className="small muted"><input type="checkbox" checked={evaluated} onChange={(e) => setEvaluated(e.target.checked)} /> evaluated only</label>
        <span className="dim small">{data ? `${data.length} tokens` : ""} · Pump.fun bonding curve and PumpSwap pools via GeckoTerminal</span>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th />
              {COLS.map(([k, label, s]) => (
                <th key={k} className={`${s ? "sortable" : ""} ${["market_cap", "volume", "liquidity", "holders"].includes(k) ? "num" : ""}`} onClick={() => click(k, s)}>
                  {label}{sort === k ? (order === "desc" ? " ▾" : " ▴") : ""}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(data || []).map((t) => (
              <tr key={t.address} className="clickable" onClick={() => router.push(`/scanner/${t.address}`)}>
                <td><Star address={t.address} on={starred.has(t.address)} onChange={reloadWl} /></td>
                <td>
                  <b>{t.symbol || "?"}</b> <span className="dim small">{t.name}</span>
                  <div className="dim small mono">{t.platform}</div>
                </td>
                <td className="num">{usd(t.market_cap_usd)}</td>
                <td className="num">{usd(t.volume_h1)}</td>
                <td className="num">{usd(t.liquidity_usd)}</td>
                <td className="num">{num(t.holders)}</td>
                <td style={{ width: 120 }}><ScoreBar value={t.popularity_score} kind="popularity" /></td>
                <td style={{ width: 120 }}><ScoreBar value={t.risk_score} kind="risk" /></td>
                <td>
                  {t.recommendations ? (
                    <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }} title="Scout / Analyst / Sentinel / Strategist / Claude">
                      <Stance value={t.recommendations.trend} /><Stance value={t.recommendations.research} /><Stance value={t.recommendations.risk} />
                      <Stance value={t.recommendations.judge} /><Stance value={t.recommendations.head_trader} />
                    </div>
                  ) : <span className="dim small">not evaluated</span>}
                </td>
                <td><span className="badge">{t.status}</span></td>
                <td className="dim small mono">{ago(t.first_seen)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {data && !data.length && <div className="empty">No tokens yet. Scout adds tokens once the simulation is running.</div>}
      </div>
    </div>
  );
}
