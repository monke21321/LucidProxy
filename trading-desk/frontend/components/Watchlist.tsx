"use client";
import Link from "next/link";
import { useState } from "react";
import { api, post } from "@/lib/api";
import { useApi } from "@/lib/desk";
import { pct, price, usd } from "@/lib/format";
import { DataTag } from "./ui";

export function Star({ address, on, onChange }: { address: string; on: boolean; onChange?: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <button className={`star ${on ? "on" : ""}`} disabled={busy} title={on ? "Remove from watchlist" : "Add to watchlist"}
      onClick={async (e) => {
        e.stopPropagation();
        setBusy(true);
        try {
          if (on) await api(`/api/watchlist/${address}`, { method: "DELETE" });
          else await post("/api/watchlist", { address });
          onChange?.();
        } finally { setBusy(false); }
      }}>{on ? "★" : "☆"}</button>
  );
}

function Row({ t, reload }: { t: any; reload: () => void }) {
  const ch = t.market?.price_change?.h1;
  return (
    <div className="flex items-center gap-2 py-1.5 border-b" style={{ borderColor: "var(--border)" }}>
      <Star address={t.address} on={t.watched} onChange={reload} />
      <div className="flex-1 min-w-0">
        <Link href={`/scanner/${t.address}`}><b>{t.symbol || "?"}</b></Link>{" "}
        <span className="dim small truncate">{t.name}</span>
        <div className="dim small mono">{usd(t.market_cap_usd)} mcap · {usd(t.volume_h1)} 1h vol</div>
      </div>
      <div className="text-right">
        <div className="mono small">{price(t.price_usd)}</div>
        <div className={`mono small ${(ch ?? 0) >= 0 ? "pos" : "neg"}`}>{ch == null ? "n/a" : pct(ch)}</div>
      </div>
      <DataTag ageSeconds={t.data_age_seconds} />
    </div>
  );
}

export function Watchlist({ compact = false }: { compact?: boolean }) {
  const { data: watched, reload: r1 } = useApi<any[]>("/api/watchlist", { refreshMs: 30000, events: ["scanner"] });
  const { data: trending, reload: r2 } = useApi<any[]>(`/api/trending?limit=${compact ? 8 : 20}`, { refreshMs: 30000, events: ["scanner"] });
  const [addr, setAddr] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const reload = () => { r1(); r2(); };
  return (
    <div>
      <form className="flex gap-2 mb-3" onSubmit={async (e) => {
        e.preventDefault(); setErr(null);
        try { await post("/api/watchlist", { address: addr.trim() }); setAddr(""); reload(); } catch (x: any) { setErr(x.message); }
      }}>
        <input className="flex-1 min-w-0" placeholder="Add token by Solana address" value={addr} onChange={(e) => setAddr(e.target.value)} />
        <button className="btn sm" disabled={!addr.trim()}>Add</button>
      </form>
      {err && <div className="banner red">{err}</div>}
      <div className="muted small mb-1">★ Your watchlist</div>
      {watched?.length ? watched.map((t) => <Row key={t.address} t={t} reload={reload} />) : <div className="dim small mb-2">Star a token to watch it. Watched tokens are refreshed every scan.</div>}
      <div className="muted small mt-3 mb-1">Trending now (by 1h volume, Pump.fun family)</div>
      {trending?.length ? trending.map((t) => <Row key={t.address} t={t} reload={reload} />) : <div className="dim small">No live market data yet. Start the simulation to begin scanning.</div>}
    </div>
  );
}
