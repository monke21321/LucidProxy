"use client";
import Link from "next/link";
import { use, useEffect, useMemo, useState } from "react";
import { CandleChart, TradeMark } from "@/components/Charts";
import { DataTag, ScoreBar, Stance } from "@/components/ui";
import { Star } from "@/components/Watchlist";
import { api, post } from "@/lib/api";
import { useApi } from "@/lib/desk";
import { ago, num, pct, price, short, signedUsd, time, usd } from "@/lib/format";

const TFS = ["1m", "5m", "15m", "1h", "4h", "1d"];
const toMs = (ts: string) => new Date(ts.endsWith("Z") || ts.includes("+") ? ts : ts + "Z").getTime();

export default function TokenTerminal({ params }: { params: Promise<{ address: string }> }) {
  const { address } = use(params);
  const { data, error, reload } = useApi<any>(`/api/tokens/${address}`, { refreshMs: 30000, events: ["evaluation", "scanner"] });
  const { data: ui } = useApi<any>("/api/settings/ui");
  const [tf, setTf] = useState<string | null>(null);
  const [showMA, setShowMA] = useState(true);
  const [showVol, setShowVol] = useState(true);
  useEffect(() => {
    if (ui?.value && tf === null) { setTf(ui.value.default_timeframe); setShowMA(ui.value.show_ma); setShowVol(ui.value.show_volume); }
  }, [ui, tf]);
  const timeframe = tf || "1m";
  const pool = data?.token?.pool_address;
  const { data: c, error: cErr } = useApi<any>(pool ? `/api/candles/${pool}?tf=${timeframe}&limit=300` : null, { refreshMs: 60000 });
  const { data: pos, reload: reloadPos } = useApi<any[]>(`/api/positions?token=${address}`, { refreshMs: 20000, events: ["trade", "positions"] });
  const { data: wl, reload: reloadWl } = useApi<any[]>("/api/watchlist");
  const [amount, setAmount] = useState("100");
  const [msg, setMsg] = useState<{ tone: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const marks: TradeMark[] = useMemo(() => (pos || []).flatMap((p) => p.trades.map((t: any) => ({
    time: Math.floor(toMs(t.ts) / 1000), side: t.side, price: t.fill_price, label: `${t.side === "buy" ? "BUY" : "SELL"} ${usd(t.notional_usd)}`,
  }))), [pos]);

  if (error) return <div className="banner red">{error.includes("404") || error.includes("Not Found") ? "This token is not tracked yet. Add it to the watchlist by address from the dashboard." : error}</div>;
  if (!data) return <div className="empty">Loading token terminal…</div>;
  const t = data.token;
  const ev = data.evaluations[0];
  const m = t.market || {};
  const ch = m.price_change || {};
  const watched = !!wl?.some((w) => w.address === address);
  const open = (pos || []).find((p) => p.status === "open");
  const ageS = t.last_updated ? (Date.now() - toMs(t.last_updated)) / 1000 : null;

  const buy = async () => {
    setBusy(true); setMsg(null);
    try {
      const r = await post("/api/orders", { token_address: address, usd: Number(amount) });
      setMsg({ tone: "green", text: `Simulated buy filled for ${usd(r.usd)}${r.capped ? " (reduced by the Risk Manager's limits)" : ""}.` });
      reloadPos(); reload();
    } catch (e: any) { setMsg({ tone: "red", text: e.message }); } finally { setBusy(false); }
  };
  const close = async (id: number) => {
    if (!confirm("Close this simulated position at the next live quote?")) return;
    try { await post(`/api/positions/${id}/close`); setMsg({ tone: "blue", text: "Simulated close submitted." }); reloadPos(); }
    catch (e: any) { setMsg({ tone: "red", text: e.message }); }
  };
  const saveView = async (patch: any) => {
    try { await api("/api/settings/ui", { method: "PUT", body: JSON.stringify({ ...(ui?.value || {}), ...patch }) }); } catch { /* view prefs need operator token when one is set */ }
  };

  return (
    <>
      <div className="card glass mb-4">
        <div className="flex flex-wrap items-center gap-3">
          <Star address={address} on={watched} onChange={reloadWl} />
          <div>
            <div className="text-2xl font-bold" style={{ color: "var(--accent)" }}>${t.symbol}</div>
            <div className="dim small">{t.name} · {t.platform} ({t.dex}) · <span className="mono">{short(t.address)}</span></div>
          </div>
          <div className="flex-1" />
          <div className="text-right">
            <div className="mono text-2xl">{price(t.price_usd)}</div>
            <div className="flex gap-3 small mono justify-end">
              {(["m5", "h1", "h6", "h24"] as const).map((k) => (
                <span key={k} className={(ch[k] ?? 0) >= 0 ? "pos" : "neg"}>{k} {ch[k] == null ? "n/a" : pct(ch[k])}</span>
              ))}
            </div>
          </div>
          {t.price_usd == null ? <DataTag off /> : <DataTag ageSeconds={ageS} />}
        </div>
        <div className="grid gap-3 mt-3 grid-cols-2 md:grid-cols-6 small">
          <div><div className="dim">Market cap</div><b className="mono">{usd(t.market_cap_usd)}</b></div>
          <div><div className="dim">Liquidity</div><b className="mono">{t.liquidity_usd == null ? "bonding curve" : usd(t.liquidity_usd)}</b></div>
          <div><div className="dim">Volume 1h / 24h</div><b className="mono">{usd(t.volume_h1)} / {usd(t.volume_h24)}</b></div>
          <div><div className="dim">Holders</div><b className="mono">{num(t.holders)}</b></div>
          <div><div className="dim">Pool age</div><b className="mono">{ago(t.pool_created_at)}</b></div>
          <div><div className="dim">Creator</div><b className="mono">{short(t.creator) || "n/a"}</b></div>
        </div>
      </div>

      <div className="grid gap-4 grid-cols-1 xl:grid-cols-[1fr_360px]">
        <div className="card">
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <div className="seg">
              {TFS.map((x) => <button key={x} className={x === timeframe ? "on" : ""} onClick={() => setTf(x)}>{x}</button>)}
            </div>
            <label className="small dim flex items-center gap-1"><input type="checkbox" checked={showMA} onChange={(e) => { setShowMA(e.target.checked); saveView({ show_ma: e.target.checked }); }} /> MA 7/25</label>
            <label className="small dim flex items-center gap-1"><input type="checkbox" checked={showVol} onChange={(e) => { setShowVol(e.target.checked); saveView({ show_volume: e.target.checked }); }} /> Volume</label>
            <button className="btn sm" onClick={() => saveView({ default_timeframe: timeframe })} title="Use this timeframe by default">Save as default</button>
            <div className="flex-1" />
            {c && (c.live ? <DataTag ageSeconds={c.last_candle_age_seconds} /> : <DataTag off />)}
          </div>
          {!pool && <div className="empty">No trading pool known for this token yet.</div>}
          {pool && !c && !cErr && <div className="empty" style={{ height: 420 }}>Loading candles…</div>}
          {cErr && <div className="banner red">Candles failed to load: {cErr}</div>}
          {c && !c.live && <div className="banner amber">Live candles unavailable ({c.error}). {c.candles.length ? "Showing candles stored earlier by the desk." : "No stored candles for this timeframe."}</div>}
          {c && c.candles.length > 0 && <CandleChart candles={c.candles} marks={marks} showMA={showMA} showVolume={showVol} />}
          <div className="dim small mt-2">
            OHLCV from GeckoTerminal (real on-chain trades, {timeframe} candles). ▲/▼ markers are this desk&apos;s simulated entries and exits.
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <div className="card">
            <h3>Paper order <DataTag sim /></h3>
            {msg && <div className={`banner ${msg.tone}`}>{msg.text}</div>}
            {open ? (
              <div>
                <div className="small">Open simulated position #{open.id}: {usd(open.cost_usd)} at {price(open.entry_price)}</div>
                <div className={`mono ${(open.unrealized_pnl_usd ?? 0) >= 0 ? "pos" : "neg"}`}>{signedUsd(open.unrealized_pnl_usd)} unrealized</div>
                <button className="btn mt-2" onClick={() => close(open.id)}>Close position</button>
              </div>
            ) : (
              <form onSubmit={(e) => { e.preventDefault(); buy(); }} className="flex gap-2">
                <input type="number" min={1} step="any" value={amount} onChange={(e) => setAmount(e.target.value)} className="flex-1 min-w-0" aria-label="Amount in USD" />
                <button className="btn green" disabled={busy || !(Number(amount) >= 1)}>Simulate buy</button>
              </form>
            )}
            <div className="dim small mt-2">
              Virtual funds only. The Risk Manager checks your limits first and fills use the next live quote with modelled slippage and fees. Exits use the active strategy&apos;s stop, target and trailing stop.
            </div>
          </div>

          <div className="card">
            <h3>Agent confidence</h3>
            {!ev && <div className="dim small">Not evaluated yet. The agents evaluate a token once it has enough trading history.</div>}
            {ev && (
              <div className="kv">
                <div className="k">Scout popularity</div><div className="v"><ScoreBar value={ev.popularity_score} kind="popularity" /></div>
                <div className="k">Sentinel risk</div><div className="v"><ScoreBar value={ev.risk_score} kind="risk" /></div>
                <div className="k">Analyst confidence</div><div className="v"><ScoreBar value={ev.research?.confidence} kind="confidence" /></div>
                <div className="k">Claude confidence</div><div className="v"><ScoreBar value={ev.head_trader?.confidence} kind="confidence" /></div>
                <div className="k">Strategist</div><div className="v"><Stance value={ev.judge_verdict} /></div>
                <div className="k">Decision</div><div className="v"><Stance value={ev.decision} /> <span className="dim small">{ago(ev.ts)}</span></div>
              </div>
            )}
          </div>

          <div className="card">
            <h3>Links</h3>
            <div className="flex flex-wrap gap-3 small">
              <a href={`https://dexscreener.com/solana/${t.address}`} target="_blank" rel="noreferrer">DexScreener</a>
              <a href={`https://rugcheck.xyz/tokens/${t.address}`} target="_blank" rel="noreferrer">RugCheck</a>
              {pool && <a href={`https://www.geckoterminal.com/solana/pools/${pool}`} target="_blank" rel="noreferrer">GeckoTerminal</a>}
            </div>
          </div>
        </div>
      </div>

      {ev && (
        <div className="grid gap-4 mt-4 grid-cols-1 lg:grid-cols-2">
          <div className="card">
            <h3>AI analysis <span className="dim small">({ev.research?.mode === "claude" ? "Claude" : "quant model"})</span></h3>
            <p className="small"><b>Analyst:</b> {ev.research?.headline}</p>
            <p className="small"><b>Chart:</b> {ev.research?.chart_analysis || "n/a"}</p>
            <p className="small"><b>Scout:</b> {ev.trend?.summary || "n/a"}</p>
            <p className="small"><b>Sentinel:</b> {ev.risk?.summary || (ev.risk?.flags || []).slice(0, 3).map((f: any) => f.text).join("; ") || "no specific red flags"}</p>
            <p className="small"><b>Claude:</b> {ev.head_trader_explanation}</p>
            <Link className="small" href={`/cases/${ev.id}`}>Full case file →</Link>
          </div>
          <div className="card">
            <h3>Strategist thesis & plan</h3>
            <p className="small">{ev.judge?.thesis || "n/a"}</p>
            {ev.judge?.plan && (
              <div className="kv small">
                <div className="k">Entry reference</div><div className="v mono">{price(ev.judge.plan.entry_reference_price)}</div>
                <div className="k">Size</div><div className="v mono">{usd(ev.judge.plan.size_usd)}</div>
                <div className="k">Stop loss</div><div className="v mono">{price(ev.judge.plan.stop_loss_price)} (−{ev.judge.plan.stop_loss_pct}%)</div>
                <div className="k">Take profit</div><div className="v mono">{price(ev.judge.plan.take_profit_price)} (+{ev.judge.plan.take_profit_pct}%)</div>
                <div className="k">Trailing / max hold</div><div className="v mono">{ev.judge.plan.trailing_stop_pct ?? "n/a"}% / {ev.judge.plan.max_hold_minutes ?? "n/a"} min</div>
                <div className="k">Reward : risk</div><div className="v mono">{ev.judge.plan.reward_risk?.toFixed?.(2) ?? "n/a"}</div>
                <div className="k">Round-trip cost</div><div className="v mono">{ev.judge.plan.round_trip_cost_pct?.toFixed?.(2) ?? "n/a"}%</div>
              </div>
            )}
            {!!ev.judge_vetoes?.length && <div className="banner red mt-2">Vetoes: {ev.judge_vetoes.join("; ")}</div>}
          </div>
        </div>
      )}

      <div className="section-title">Evaluation history</div>
      <div className="card table-wrap">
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
