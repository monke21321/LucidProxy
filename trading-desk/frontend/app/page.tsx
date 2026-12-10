"use client";
import Link from "next/link";
import { AgentCard } from "@/components/AgentCard";
import { EquityChart } from "@/components/Charts";
import { Controls } from "@/components/Controls";
import { Feed } from "@/components/Feed";
import { Orb } from "@/components/Orb";
import { DataTag, Stat } from "@/components/ui";
import { Watchlist } from "@/components/Watchlist";
import { useApi } from "@/lib/desk";
import { ago, pct, price, signedUsd, usd } from "@/lib/format";

const SENTIMENT: Record<string, [string, string]> = {
  HOT: ["RISK-ON", "var(--green)"], ACTIVE: ["BULLISH", "var(--green)"], NEUTRAL: ["NEUTRAL", "var(--text)"],
  COLD: ["RISK-OFF", "var(--red)"], UNKNOWN: ["NO DATA", "var(--dim)"],
};

export default function Dashboard() {
  const { data: d, error, reload } = useApi("/api/dashboard", { refreshMs: 15000, events: ["trade", "equity", "control", "regime", "evaluation"] });
  const { data: eq } = useApi<any[]>("/api/equity?hours=72", { refreshMs: 60000, events: ["equity"] });
  const { data: st } = useApi<any>("/api/status", { refreshMs: 15000, events: ["control", "agent"] });
  const { data: agents } = useApi<any[]>("/api/agents", { events: ["agent"] });
  const { data: open } = useApi<any[]>("/api/positions?status=open", { refreshMs: 20000, events: ["trade", "positions"] });

  if (error) return <div className="banner red">Backend unreachable: {error}. Start the Python backend (see README).</div>;
  if (!d) return <div className="empty">Loading desk…</div>;
  const p = d.portfolio, perf = d.performance;
  const reg = d.market_regime || {};
  const [sent, sentColor] = SENTIMENT[reg.label] || SENTIMENT.UNKNOWN;
  const down = (d.sources || []).filter((s: any) => s.ok === false && s.configured);
  const primary = ["head_trader", "trend", "research", "risk", "judge", "risk_manager"];

  return (
    <>
      {!d.claude.enabled && (
        <div className="banner amber">
          Claude is not configured (no <span className="mono">ANTHROPIC_API_KEY</span> on the backend). Agents run on their quantitative models only, and every card says so.
        </div>
      )}
      {down.length > 0 && (
        <div className="banner amber">
          Market data source unavailable: {down.map((s: any) => s.name).join(", ")}. Affected values are marked and nothing is filled in. <Link href="/control">Details</Link>
        </div>
      )}

      <div className="grid gap-4 grid-cols-2 md:grid-cols-4">
        <Stat label="Portfolio balance" value={usd(p.equity)} sub={<DataTag sim />} />
        <Stat label="Total P&L" value={signedUsd(d.total_pnl.usd)} tone={d.total_pnl.usd >= 0 ? "pos" : "neg"} sub={pct(d.total_pnl.pct)} />
        <Stat label="Today" value={signedUsd(d.daily_pnl)} tone={(d.daily_pnl ?? 0) >= 0 ? "pos" : "neg"} sub={pct(d.daily_pnl_pct)} />
        <Stat label="Win rate" value={perf.win_rate == null ? "n/a" : `${perf.win_rate.toFixed(0)}%`} sub={`PF ${perf.profit_factor?.toFixed(2) ?? "n/a"}`} />
        <Stat label="Simulated trades" value={perf.trades} sub={`${d.active_positions} open`} />
        <Stat label="Active AI agents" value={st ? `${st.active_agents}/${st.total_agents}` : "…"} sub={st?.working_agents?.length ? `${st.working_agents.length} working now` : "none working"} />
        <Stat label="Market sentiment" value={<span style={{ color: sentColor, fontSize: 20 }}>{sent}</span>} sub={reg.sample ? `${reg.share_up_h1}% of ${reg.sample} pools up 1h` : "waiting for scan"} />
        <Stat label="Max drawdown" value={`${(perf.equity_max_drawdown_pct ?? 0).toFixed(1)}%`} sub={`risk ${d.portfolio_risk.label}`} />
      </div>

      <div className="grid gap-4 mt-4 grid-cols-1 xl:grid-cols-[1fr_minmax(320px,380px)_1fr]">
        <div className="card">
          <h3>Simulated portfolio performance <DataTag sim /></h3>
          <EquityChart points={(eq || []).map((e) => ({ t: new Date(e.ts.includes("+") || e.ts.endsWith("Z") ? e.ts : e.ts + "Z").getTime(), v: e.equity }))} />
          <div className="dim small mt-2">
            Sortino/trade {perf.sortino_per_trade?.toFixed(2) ?? "n/a"} · expectancy {signedUsd(perf.expectancy)} · fees paid {usd(p.fees_paid)}
          </div>
          <div className="section-title" style={{ marginTop: 18 }}>Open positions</div>
          {!open?.length && <div className="dim small">No open simulated positions.</div>}
          {open?.map((o) => (
            <div key={o.id} className="flex justify-between py-1.5 border-b" style={{ borderColor: "var(--border)" }}>
              <div><Link href={`/scanner/${o.token_address}`}><b>{o.symbol}</b></Link> <span className="dim small mono">entry {price(o.entry_price)} · {ago(o.last_marked)}</span></div>
              <span className={`mono ${(o.unrealized_pnl_usd ?? 0) >= 0 ? "pos" : "neg"}`}>{signedUsd(o.unrealized_pnl_usd)}</span>
            </div>
          ))}
        </div>
        <div className="card glow">
          <Orb />
          <Controls compact onDone={reload} />
        </div>
        <div className="card">
          <h3>Watchlist & trending</h3>
          <Watchlist compact />
        </div>
      </div>

      <div className="card mt-4">
        <h3><span className="dot live" /> AI activity log</h3>
        <Feed limit={60} height={360} />
      </div>

      <div className="section-title">AI agent team</div>
      <div className="grid gap-4 grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
        {(agents || []).filter((a) => primary.includes(a.name)).sort((a, b) => primary.indexOf(a.name) - primary.indexOf(b.name)).map((a) => <AgentCard key={a.name} a={a} />)}
      </div>
    </>
  );
}
