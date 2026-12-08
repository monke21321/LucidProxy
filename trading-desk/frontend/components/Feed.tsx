"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useDesk } from "@/lib/desk";
import { time } from "@/lib/format";
import { AGENT_META } from "./AgentCard";

const LABEL: Record<string, string> = {
  head_trader: "Head Trader", trend: "Trend Analyst", research: "Research Analyst", risk: "Risk Analyst",
  judge: "Judge", execution: "Execution", optimizer: "Optimizer",
};

export function Feed({ limit = 60, evaluationId }: { limit?: number; evaluationId?: number }) {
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
    <div className="feed">
      {items.map((m) => {
        const meta = AGENT_META[m.agent] || { color: "#a879ff" };
        return (
          <div key={m.id} className={`feed-item ${m.kind}`}>
            <div>
              <div className="who" style={{ color: meta.color }}>{LABEL[m.agent] || m.agent}</div>
              <div className="when">{time(m.ts)}</div>
            </div>
            <div>
              {m.text}
              {m.evaluation_id && !evaluationId && (
                <> {" "}<Link href={`/cases/${m.evaluation_id}`} className="small">case #{m.evaluation_id}</Link></>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
