"use client";
import Link from "next/link";
import { use } from "react";
import { LineChart, ScoreBar, Stance } from "@/components/ui";
import { useApi } from "@/lib/desk";
import { ago, num, price, short, time, usd } from "@/lib/format";

export default function TokenPage({ params }: { params: Promise<{ address: string }> }) {
  const { address } = use(params);
  const { data } = useApi<any>(`/api/tokens/${address}`, { refreshMs: 30000, events: ["evaluation"] });
  const pool = data?.token?.pool_address;
  const { data: c } = useApi<any>(pool ? `/api/candles/${pool}?minutes=240` : null, { refreshMs: 60000 });
  if (!data) return <div className="empty">Loading…</div>;
  const t = data.token;
  const candles = (c?.candles || []).map((r: number[]) => ({ t: r[0] * 1000, v: r[4] }));
  return (
    <>
      <div className="grid g-main">
        <div className="card">
          <h3>{t.symbol} · {t.name} <span className="badge">{t.status}</span></h3>
          {c && !c.live && <div className="banner amber">Live candles unavailable ({c.error}). Showing stored candles only.</div>}
          <LineChart points={candles} format={(v) => price(v)} color="#4cc9ff" />
          <div className="dim small">1-minute closes from GeckoTerminal (real trades). {candles.length} candles.</div>
        </div>
        <div className="card">
          <h3>Token</h3>
          <div className="kv">
            <div className="k">Address</div><div className="v small">{short(t.address)}</div>
            <div className="k">Platform</div><div className="v">{t.platform} ({t.dex})</div>
            <div className="k">Created</div><div className="v">{ago(t.pool_created_at)}</div>
            <div className="k">Price</div><div className="v">{price(t.price_usd)}</div>
            <div className="k">Market cap</div><div className="v">{usd(t.market_cap_usd)}</div>
            <div className="k">Liquidity</div><div className="v">{usd(t.liquidity_usd)}</div>
            <div className="k">Volume 1h / 24h</div><div className="v">{usd(t.volume_h1)} / {usd(t.volume_h24)}</div>
            <div className="k">Holders</div><div className="v">{num(t.holders)}</div>
            <div className="k">Creator</div><div className="v small">{short(t.creator) || "n/a"}</div>
            <div className="k">Popularity</div><div className="v"><ScoreBar value={t.popularity_score} kind="popularity" /></div>
            <div className="k">Risk</div><div className="v"><ScoreBar value={t.risk_score} kind="risk" /></div>
          </div>
          <div style={{ marginTop: 12, display: "flex", gap: 10 }}>
            <a href={`https://dexscreener.com/solana/${t.address}`} target="_blank" rel="noreferrer">DexScreener</a>
            <a href={`https://rugcheck.xyz/tokens/${t.address}`} target="_blank" rel="noreferrer">RugCheck</a>
            {pool && <a href={`https://www.geckoterminal.com/solana/pools/${pool}`} target="_blank" rel="noreferrer">GeckoTerminal</a>}
          </div>
        </div>
      </div>
      <div className="section-title">Evaluations</div>
      <div className="card">
        {!data.evaluations.length && <div className="empty">Not evaluated yet.</div>}
        <table>
          <tbody>
            {data.evaluations.map((e: any) => (
              <tr key={e.id}>
                <td className="mono small">{time(e.ts)}</td>
                <td><Stance value={e.decision} /></td>
                <td style={{ width: 120 }}><ScoreBar value={e.popularity_score} kind="popularity" /></td>
                <td style={{ width: 120 }}><ScoreBar value={e.risk_score} kind="risk" /></td>
                <td className="small">{e.head_trader_explanation}</td>
                <td><Link href={`/cases/${e.id}`}>case file</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
