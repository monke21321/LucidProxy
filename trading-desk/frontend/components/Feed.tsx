"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useDesk } from "@/lib/desk";
import { time } from "@/lib/format";
import { AGENT_META } from "./AgentCard";


/** Live terminal of real desk events. Every line is a stored AgentMessage written when the event happened. */
export function Feed({ limit = 60, evaluationId, height = 640 }: { limit?: number; evaluationId?: number; height?: number }) {
  const { subscribe } = useDesk();
  const [items, setItems] = useState<any[]>([]);
  useEffect(() => {
    api(`/api/messages?limit=${limit}${evaluationId ? `&evaluation_id=${evaluationId}` : ""}`).then(setItems).catch(() => {});
    if (evaluationId) return;
    return subscribe((type, data) => {
      if (type === "message") setItems((xs) => [data, ...xs].slice(0, limit));
    });
  }, [limit, evaluationId, subscribe]);
  if (!items.length) return <div className="empty">No agent activity yet. Start the simulation from the Control Center.</div>;
  return (
    <div className="terminal" style={{ maxHeight: height }}>
      {items.map((m) => {
        const meta = AGENT_META[m.agent] || { color: "#34d399", tag: (m.tag || m.agent).toUpperCase() };
        return (
          <div key={m.id} className={`term-line ${m.kind}`}>
            <span className="term-time">{time(m.ts)}</span>
            <span className="term-tag" style={{ color: meta.color }}>[{meta.tag}]</span>
            <span className="term-text">
              {m.text}
              {m.evaluation_id && !evaluationId && (
                <> {" "}<Link href={`/cases/${m.evaluation_id}`} className="small">case #{m.evaluation_id}</Link></>
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
}
