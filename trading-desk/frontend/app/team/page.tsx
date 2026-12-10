"use client";
import { AgentCard } from "@/components/AgentCard";
import { Feed } from "@/components/Feed";
import { useApi } from "@/lib/desk";

export default function TeamRoom() {
  const { data: agents } = useApi<any[]>("/api/agents", { events: ["agent"], refreshMs: 30000 });
  return (
    <>
      <div className="grid g3">{(agents || []).map((a) => <AgentCard key={a.name} a={a} />)}</div>
      <div className="section-title">Agent conversation & reports</div>
      <div className="card">
        <Feed limit={150} />
      </div>
    </>
  );
}
