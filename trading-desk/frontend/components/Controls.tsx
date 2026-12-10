"use client";
import { useState } from "react";
import { post } from "@/lib/api";
import { useDesk } from "@/lib/desk";

/** Autonomous-mode controls. Every button calls the backend; the mode shown comes back from the server. */
export function Controls({ compact = false, onDone }: { compact?: boolean; onDone?: () => void }) {
  const { mode, setMode } = useDesk();
  const [msg, setMsg] = useState<{ tone: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const act = async (path: string, body?: any, confirmText?: string) => {
    if (confirmText && !confirm(confirmText)) return;
    setBusy(true);
    try {
      const r = await post(path, body);
      if (r?.mode) setMode(r.mode);
      setMsg({ tone: "blue", text: r?.pending_cancelled !== undefined ? `Emergency stop: ${r.pending_cancelled} pending simulated action(s) cancelled.` : `Desk is now ${r?.mode?.replace("_", " ") ?? "updated"}.` });
      onDone?.();
    } catch (e: any) {
      setMsg({ tone: "red", text: e.message });
    } finally {
      setBusy(false);
    }
  };
  const running = mode === "RUNNING", emergency = mode === "EMERGENCY_STOPPED";
  return (
    <div className="flex flex-col gap-3">
      {msg && <div className={`banner ${msg.tone}`} style={{ marginBottom: 0 }}>{msg.text}</div>}
      <button className="btn pauseall" disabled={busy || !running} onClick={() => act("/api/control/pause", { reason: "PAUSE ALL" })}>
        ❚❚ PAUSE ALL
      </button>
      <div className={`grid gap-2 ${compact ? "grid-cols-3" : "grid-cols-1 sm:grid-cols-3"}`}>
        <button className="btn green" disabled={busy || running}
          onClick={() => act("/api/control/start", { acknowledge_emergency: emergency },
            emergency ? "The desk is in EMERGENCY STOP. Start the simulation again?" : undefined)}>▶ Start</button>
        <button className="btn" disabled={busy || !(mode === "PAUSED" || mode === "STOPPED")} onClick={() => act("/api/control/resume")}>↻ Resume</button>
        <button className="btn red" disabled={busy || emergency} onClick={() => act("/api/control/emergency-stop", { reason: "operator emergency stop" })}>■ E-Stop</button>
      </div>
      <div className="dim small">
        Autonomous mode is {running ? <b className="pos">ON</b> : <b>OFF</b>}. Pause stops every automated simulation activity at once;
        emergency stop also cancels all pending simulated orders.
      </div>
    </div>
  );
}
