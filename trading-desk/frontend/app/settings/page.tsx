"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/desk";

const RISK_FIELDS: [string, string, string][] = [
  ["max_position_pct", "Max position size", "% of equity per simulated position"],
  ["max_exposure_pct", "Max total exposure", "% of equity in open positions"],
  ["max_open_positions", "Max open positions", "simultaneous positions"],
  ["min_cash_reserve_pct", "Cash reserve", "% of equity always kept in cash"],
  ["max_trades_per_day", "Max trades per day", "simulated entries per UTC day"],
  ["max_risk_score", "Max Sentinel risk score", "0 to 100; riskier tokens are never bought"],
  ["daily_loss_limit_pct", "Daily loss limit", "% loss since midnight UTC that pauses the desk"],
  ["max_drawdown_pct", "Max drawdown", "% below the equity peak that pauses the desk"],
];

function useSettings(key: string) {
  const { data, error, reload } = useApi<any>(`/api/settings/${key}`);
  const [form, setForm] = useState<any>(null);
  const [msg, setMsg] = useState<{ tone: string; text: string } | null>(null);
  useEffect(() => { if (data && !form) setForm(data.value); }, [data, form]);
  const save = async (value = form) => {
    setMsg(null);
    try {
      const r = await api(`/api/settings/${key}`, { method: "PUT", body: JSON.stringify(value) });
      setForm(r.value); reload();
      setMsg({ tone: "green", text: "Saved. The Risk Manager uses the new limits from the next decision." });
    } catch (e: any) { setMsg({ tone: "red", text: e.message }); }
  };
  return { data, error, form, setForm, msg, save };
}

export default function SettingsPage() {
  const risk = useSettings("risk_limits");
  const ui = useSettings("ui");
  if (risk.error) return <div className="banner red">Could not load settings: {risk.error}</div>;
  if (!risk.form || !ui.form) return <div className="empty">Loading settings…</div>;
  const b = risk.data.bounds;
  return (
    <div className="grid gap-4 grid-cols-1 xl:grid-cols-[1fr_380px]">
      <div className="card">
        <h3>Risk Manager limits</h3>
        <div className="dim small mb-3">
          The Risk Manager checks every simulated buy against these limits, shrinks orders that are too big, and pauses the whole desk when the
          daily loss or drawdown limit is hit. Changes are saved in the database and written to the audit log.
        </div>
        {risk.msg && <div className={`banner ${risk.msg.tone}`}>{risk.msg.text}</div>}
        <form onSubmit={(e) => { e.preventDefault(); risk.save(); }}>
          <div className="grid gap-3 grid-cols-1 md:grid-cols-2">
            {RISK_FIELDS.map(([k, label, help]) => (
              <label key={k} className="flex flex-col gap-1">
                <span className="small"><b>{label}</b> <span className="dim">default {risk.data.defaults[k]}</span></span>
                <input type="number" step="any" min={b[k]?.[0]} max={b[k]?.[1]} value={risk.form[k]}
                  onChange={(e) => risk.setForm({ ...risk.form, [k]: e.target.value === "" ? "" : Number(e.target.value) })} />
                <span className="dim small">{help} (allowed {b[k]?.[0]} to {b[k]?.[1]})</span>
              </label>
            ))}
          </div>
          <div className="flex gap-2 mt-4">
            <button className="btn green">Save limits</button>
            <button type="button" className="btn" onClick={() => risk.setForm(risk.data.defaults)}>Restore defaults</button>
          </div>
        </form>
      </div>
      <div className="card">
        <h3>Display</h3>
        {ui.msg && <div className={`banner ${ui.msg.tone}`}>{ui.msg.tone === "green" ? "Saved." : ui.msg.text}</div>}
        <label className="flex flex-col gap-1 mb-3">
          <span className="small"><b>Default chart timeframe</b></span>
          <select value={ui.form.default_timeframe} onChange={(e) => ui.save({ ...ui.form, default_timeframe: e.target.value })}>
            {["1m", "5m", "15m", "1h", "4h", "1d"].map((x) => <option key={x}>{x}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 small mb-2"><input type="checkbox" checked={ui.form.show_ma} onChange={(e) => ui.save({ ...ui.form, show_ma: e.target.checked })} /> Show moving averages (MA 7 / MA 25)</label>
        <label className="flex items-center gap-2 small"><input type="checkbox" checked={ui.form.show_volume} onChange={(e) => ui.save({ ...ui.form, show_volume: e.target.checked })} /> Show volume bars</label>
        <div className="dim small mt-4">
          Operator token: if the backend sets <span className="mono">DESK_ADMIN_TOKEN</span>, enter it in the Control Center first. Saving then needs it.
        </div>
      </div>
    </div>
  );
}
