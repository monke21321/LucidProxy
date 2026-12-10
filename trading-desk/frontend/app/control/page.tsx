"use client";
import { useState } from "react";
import { post } from "@/lib/api";
import { useApi, useDesk } from "@/lib/desk";
import { ago, time, usd } from "@/lib/format";

export default function Control() {
  const { mode, setMode } = useDesk();
  const { data: c, reload } = useApi<any>("/api/control", { events: ["control", "pending"], refreshMs: 10000 });
  const { data: pend } = useApi<any[]>("/api/pending", { events: ["pending", "trade", "control"], refreshMs: 10000 });
  const { data: src } = useApi<any>("/api/sources", { refreshMs: 15000 });
  const [msg, setMsg] = useState<{ tone: string; text: string } | null>(null);
  const [tok, setTok] = useState(typeof window !== "undefined" ? localStorage.getItem("desk-operator-token") || "" : "");

  const act = async (path: string, body?: any, confirmText?: string) => {
    if (confirmText && !confirm(confirmText)) return;
    try {
      const r = await post(path, body);
      if (r?.mode) setMode(r.mode);
      setMsg({ tone: "blue", text: `${path.split("/").pop()}: ok${r?.pending_cancelled !== undefined ? `, ${r.pending_cancelled} pending action(s) cancelled` : ""}` });
      reload();
    } catch (e: any) {
      setMsg({ tone: "red", text: e.message });
    }
  };
  const emergency = mode === "EMERGENCY_STOPPED";
  return (
    <>
      {msg && <div className={`banner ${msg.tone}`}>{msg.text}</div>}
      <div className="grid g-main">
        <div className="card">
          <h3>Desk controls</h3>
          <div className="grid g2">
            <button className="btn green big" disabled={mode === "RUNNING"}
              onClick={() => act("/api/control/start", { acknowledge_emergency: emergency },
                emergency ? "The desk is in EMERGENCY STOP. Restart the simulation anyway?" : undefined)}>
              ▶ Start simulation
            </button>
            <button className="btn amber big" disabled={mode !== "RUNNING"} onClick={() => act("/api/control/pause", { reason: "operator pause" })}>❚❚ Pause all agents</button>
            <button className="btn big" disabled={mode !== "PAUSED" && mode !== "STOPPED"} onClick={() => act("/api/control/resume")}>↻ Resume</button>
            <button className="btn big" disabled={mode === "RUNNING"}
              onClick={() => act("/api/control/reset-portfolio", { confirm: "RESET" }, "Reset the simulated portfolio? Open simulated positions are voided and history is kept for analysis.")}>
              ⟲ Reset simulated portfolio
            </button>
          </div>
          <div style={{ marginTop: 16 }}>
            <button className="btn estop" disabled={emergency}
              onClick={() => act("/api/control/emergency-stop", { reason: "operator emergency stop" })}>
              ■ EMERGENCY STOP
            </button>
          </div>
          <div className="dim small" style={{ marginTop: 12, lineHeight: 1.6 }}>
            Emergency stop takes effect immediately: in-flight evaluations are aborted, every pending simulated action is cancelled, and no new
            simulated trade can fill. Every fill re-checks the desk mode inside its database transaction, so a stop always wins over agent decisions.
            Leaving emergency stop requires Start with an explicit acknowledgement. Pause stops all agents; pending buys approved before the pause are
            discarded on resume. You can still close open positions manually from Trade History in any mode.
          </div>
        </div>
        <div className="card">
          <h3>State</h3>
          <div className="kv">
            <div className="k">Mode</div><div className="v">{c?.mode}</div>
            <div className="k">Reason</div><div className="v small">{c?.reason || "n/a"}</div>
            <div className="k">Since</div><div className="v">{c ? time(c.updated_at) : ""}</div>
            <div className="k">Pending actions</div><div className="v">{c?.pending_actions}</div>
            <div className="k">Execution</div><div className="v"><span className="badge amber">PAPER ONLY</span></div>
          </div>
          <p className="small muted" style={{ lineHeight: 1.5 }}>{c?.live_trading_note}</p>
          <div className="section-title" style={{ marginTop: 16 }}>Operator token</div>
          <div className="small dim" style={{ marginBottom: 6 }}>Only needed if the backend sets DESK_ADMIN_TOKEN. Stored in this browser only.</div>
          <div style={{ display: "flex", gap: 8 }}>
            <input type="password" value={tok} onChange={(e) => setTok(e.target.value)} style={{ flex: 1 }} />
            <button className="btn sm" onClick={() => { localStorage.setItem("desk-operator-token", tok); setMsg({ tone: "blue", text: "Operator token saved in this browser." }); }}>Save</button>
          </div>
        </div>
      </div>

      <div className="grid g2" style={{ marginTop: 16 }}>
        <div className="card">
          <h3>Pending & recent simulated actions</h3>
          <table>
            <tbody>
              {(pend || []).slice(0, 25).map((p) => (
                <tr key={p.id}>
                  <td className="mono small">{time(p.ts)}</td>
                  <td>{p.kind}</td>
                  <td>{p.symbol || p.token_address.slice(0, 6)}</td>
                  <td className="num">{p.usd ? usd(p.usd) : ""}</td>
                  <td><span className={`badge ${p.status === "executed" ? "green" : p.status === "cancelled" ? "red" : p.status === "pending" ? "amber" : ""}`}>{p.status}</span></td>
                  <td className="dim small">{p.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {pend && !pend.length && <div className="empty">None yet.</div>}
        </div>
        <div className="card">
          <h3>Data sources & Claude</h3>
          <table>
            <tbody>
              {(src?.sources || []).map((s: any) => (
                <tr key={s.name}>
                  <td><span className={`dot ${s.ok ? "live" : s.ok === false ? "bad" : ""}`} /> <b>{s.name}</b><div className="dim small">{s.description}</div></td>
                  <td className="small">{s.ok ? `ok, ${ago(new Date(s.last_success * 1000).toISOString())}` : s.configured ? (s.last_error || "not called yet") : (s.last_error || "not configured")}</td>
                  <td className="num small">{s.calls} calls / {s.failures} failed</td>
                </tr>
              ))}
              {src && (
                <tr>
                  <td><span className={`dot ${src.claude.enabled ? "live" : ""}`} /> <b>Claude API</b><div className="dim small">{src.claude.model} (Claude coordinator, Strategist) · {src.claude.analyst_model} (analysts)</div></td>
                  <td className="small">{src.claude.enabled ? `${src.claude.calls_last_hour}/${src.claude.hourly_budget} calls this hour${src.claude.last_error ? ` · last error: ${src.claude.last_error}` : ""}` : "not configured: agents use quantitative models"}</td>
                  <td className="num small">{src.claude.input_tokens.toLocaleString()} in / {src.claude.output_tokens.toLocaleString()} out tokens</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
