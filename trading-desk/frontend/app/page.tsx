"use client";
import Link from "next/link";
import { AgentCard } from "@/components/AgentCard";
import { Feed } from "@/components/Feed";
import { LineChart, ScoreBar, Stat } from "@/components/ui";
import { useApi } from "@/lib/desk";
import { ago, num, pct, price, signedUsd, usd } from "@/lib/format";

export default function Dashboard() {
  const { data: d, error } = useApi("/api/dashboard", { refreshMs: 15000, events: ["trade", "equity", "control", "regime", "evaluation"] });
  const { data: eq } = useApi<any[]>("/api/equity?hours=48", { refreshMs: 60000, events: ["equity"] });
  const { data: agents } = useApi<any[]>("/api/agents", { events: ["agent"] });
  const { data: open } = useApi<any[]>("/api/positions?status=open", { refreshMs: 20000, events: ["trade", "positions"] });

  if (error) return <div className="banner red">Backend unreachable: {error}. Start the Python backend (see README).</div>;
  if (!d) return <div className="empty">Loading desk…</div>;
  const p = d.portfolio, perf = d.performance;
  const reg = d.market_regime || {};
  const down = (d.sources || []).filter((s: any) => s.ok === false && s.configured);

  return (
    <>
      {!d.claude.enabled && (
        <div className="banner amber">
          Claude is not configured (no <span className="mono">ANTHROPIC_API_KEY</span> on the backend). Agents run on their quantitative models only, and every card says so.
        </div>
      )}
      {down.length > 0 && (
        <div className="banner amber">
          Data source unavailable: {down.map((s: any) => s.name).join(", ")}. Affected fields show as n/a; nothing is filled in.{" "}
          <Link href="/control">Details</Link>
        </div>
      )}
      <div className="grid g4">
        <Stat label="Simulated portfolio value" value={usd(p.equity)} sub={`cash ${usd(p.cash)} · positions ${usd(p.positions_value)}`} />
        <Stat label="Simulated daily P&L" value={signedUsd(d.daily_pnl)} tone={(d.daily_pnl ?? 0) >= 0 ? "pos" : "neg"} sub={pct(d.daily_pnl_pct)} />
        <Stat label="Win rate" value={perf.win_rate == null ? "n/a" : `${perf.win_rate.toFixed(0)}%`}
          sub={`profit factor ${perf.profit_factor?.toFixed(2) ?? "n/a"} · expectancy ${signedUsd(perf.expectancy)}`} />
        <Stat label="Total simulated trades" value={num(perf.trades)} sub={`net ${signedUsd(perf.net_pnl)} · max DD ${perf.equity_max_drawdown_pct?.toFixed(1) ?? 0}%`} />
        <Stat label="Active simulated positions" value={d.active_positions} sub={`exposure ${usd(d.portfolio_risk.exposure_usd)} (${d.portfolio_risk.exposure_pct.toFixed(1)}%)`} />
        <Stat label="Best-performing strategy" value={<span style={{ fontSize: 18 }}>{d.best_strategy?.name ?? "n/a"}</span>}
          sub={d.best_strategy ? `${signedUsd(d.best_strategy.net_pnl)} over ${d.best_strategy.trades} trades` : `active: ${d.active_strategy.name}`} />
        <Stat label="Market conditions" value={<span style={{ color: reg.label === "HOT" ? "var(--green)" : reg.label === "COLD" ? "var(--blue)" : "var(--text)" }}>{reg.label}</span>}
          sub={reg.reason} />
        <Stat label="Portfolio risk" value={<span style={{ color: d.portfolio_risk.label === "HIGH" ? "var(--red)" : d.portfolio_risk.label === "MEDIUM" ? "var(--amber)" : "var(--green)" }}>{d.portfolio_risk.label}</span>}
          sub={d.portfolio_risk.weighted_risk_score != null ? `weighted risk score ${d.portfolio_risk.weighted_risk_score.toFixed(0)}` : "no open exposure"} />
      </div>

      <div className="grid g-main" style={{ marginTop: 16 }}>
        <div className="card">
          <h3>Simulated equity (48h)</h3>
          <LineChart points={(eq || []).map((e) => ({ t: new Date(e.ts + (e.ts.includes("+") ? "" : "Z")).getTime(), v: e.equity }))}
            format={(v) => usd(v)} baseline={p.starting_cash} color="#3dffa8" />
          <div className="dim small" style={{ marginTop: 8 }}>
            Sharpe/trade {perf.sharpe_per_trade?.toFixed(2) ?? "n/a"} · Sortino/trade {perf.sortino_per_trade?.toFixed(2) ?? "n/a"} ·
            positive days {perf.consistency?.positive_day_pct?.toFixed(0) ?? "n/a"}% · fees paid {usd(p.fees_paid)}
          </div>
        </div>
        <div className="card">
          <h3>Open simulated positions</h3>
          {!open?.length && <div className="empty">No open positions.</div>}
          {open?.map((o) => (
            <div key={o.id} style={{ padding: "8px 0", borderBottom: "1px solid var(--border)" }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <Link href={`/scanner/${o.token_address}`}><b>{o.symbol}</b></Link>
                <span className={`mono ${(o.unrealized_pnl_usd ?? 0) >= 0 ? "pos" : "neg"}`}>{signedUsd(o.unrealized_pnl_usd)}</span>
              </div>
              <div className="dim small mono">entry {price(o.entry_price)} · last {price(o.last_price)} · marked {ago(o.last_marked)}</div>
            </div>
          ))}
          <div className="dim small" style={{ marginTop: 10 }}>Unrealized P&L is shown after estimated exit slippage and fees.</div>
        </div>
      </div>

      <div className="section-title">AI team</div>
      <div className="grid g3">
        {(agents || []).filter((a) => ["head_trader", "judge", "risk"].includes(a.name)).map((a) => <AgentCard key={a.name} a={a} />)}
      </div>

      <div className="grid g2" style={{ marginTop: 16 }}>
        <div className="card">
          <h3><span className="dot live" /> Live desk conversation</h3>
          <Feed limit={25} />
        </div>
        <div className="card">
          <h3>Data & AI status</h3>
          <div className="kv">
            {(d.sources || []).map((s: any) => (
              <FragmentRow key={s.name} k={s.name} v={
                <span>
                  <span className={`dot ${s.ok ? "live" : s.ok === false ? "bad" : ""}`} />{" "}
                  {s.ok ? `ok · ${ago(new Date(s.last_success * 1000).toISOString())}` : s.configured ? (s.last_error || "not yet called") : "not configured"}
                </span>} />
            ))}
            <FragmentRow k="Claude" v={d.claude.enabled ? `${d.claude.model} · ${d.claude.calls_last_hour}/${d.claude.hourly_budget} calls this hour` : "not configured (quant mode)"} />
            <FragmentRow k="Tokens tracked" v={num(d.counts.tokens_tracked)} />
            <FragmentRow k="Evaluations" v={num(d.counts.evaluations)} />
            <FragmentRow k="Last scan" v={d.last_discovery ? ago(d.last_discovery) : "not yet"} />
          </div>
        </div>
      </div>
    </>
  );
}

function FragmentRow({ k, v }: { k: string; v: React.ReactNode }) {
  return (<><div className="k">{k}</div><div className="v small">{v}</div></>);
}

