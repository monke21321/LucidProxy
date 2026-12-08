"use client";
import { useState } from "react";
import { useApi } from "@/lib/desk";
import { time } from "@/lib/format";

export default function Audit() {
  const [action, setAction] = useState("");
  const { data } = useApi<any[]>(`/api/audit?limit=500${action ? `&action=${action}` : ""}`, { events: ["audit"], refreshMs: 30000 });
  const { data: v, reload } = useApi<any>("/api/audit/verify");
  return (
    <div className="card">
      <div className="filters">
        <select value={action} onChange={(e) => setAction(e.target.value)}>
          <option value="">All actions</option>
          {["control", "trade", "evaluation", "pending", "strategy", "portfolio", "loop", "desk", "restart"].map((a) => <option key={a} value={a}>{a}.*</option>)}
        </select>
        {v && <span className={`badge ${v.ok ? "green" : "red"}`}>{v.ok ? `hash chain intact · ${v.entries} entries` : `CHAIN BROKEN at #${v.broken_at_id}`}</span>}
        <button className="btn sm" onClick={reload}>Re-verify</button>
        <span className="dim small">Append-only log. Each entry includes the SHA-256 of the previous one, so edits or deletions are detectable.</span>
      </div>
      <table>
        <thead><tr><th>#</th><th>Time</th><th>Actor</th><th>Action</th><th>Details</th><th>Hash</th></tr></thead>
        <tbody>
          {(data || []).map((r) => (
            <tr key={r.id}>
              <td className="mono small">{r.id}</td>
              <td className="mono small">{time(r.ts)}</td>
              <td>{r.actor}</td>
              <td className="mono small">{r.action}</td>
              <td><code className="small muted" style={{ wordBreak: "break-word" }}>{JSON.stringify(r.details).slice(0, 300)}</code></td>
              <td className="mono small dim">{r.hash.slice(0, 10)}…</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
