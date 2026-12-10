"""Shared agent plumbing: status cards and the inter-agent activity feed."""
from sqlalchemy import select

from .. import db
from ..events import bus

# Internal keys are stable (they are stored in the database); titles are what the UI shows.
AGENTS = {
    "head_trader": "Claude",
    "trend": "Scout AI",
    "research": "Analyst AI",
    "risk": "Sentinel AI",
    "judge": "Strategist AI",
    "risk_manager": "Risk Manager AI",
    "execution": "Execution Engine",
    "optimizer": "Strategy Optimizer",
}
SHORT = {"head_trader": "CLAUDE", "trend": "SCOUT", "research": "ANALYST", "risk": "SENTINEL", "judge": "STRATEGIST",
         "risk_manager": "RISK MANAGER", "execution": "EXECUTION", "optimizer": "OPTIMIZER", "system": "SYSTEM"}


async def ensure_agents(llm_enabled: bool) -> None:
    async with db.session() as s:
        for name, title in AGENTS.items():
            a = await s.get(db.AgentState, name)
            if a is None:
                s.add(db.AgentState(name=name, title=title, status="idle",
                                    llm_mode="claude" if llm_enabled else "quant"))
            else:
                a.title = title
                a.llm_mode = "claude" if llm_enabled else "quant"
                if a.status == "working":
                    a.status = "idle"  # nothing is running right after a restart
        await s.commit()


async def set_status(name: str, status: str, assignment: str | None = None, finding: str | None = None,
                     score: float | None = None, score_label: str | None = None, completed: bool = False,
                     llm_mode: str | None = None) -> None:
    async with db.session() as s:
        a = await s.get(db.AgentState, name)
        if a is None:
            return
        a.status = status
        if assignment is not None:
            a.assignment = assignment
        if finding is not None:
            a.latest_finding = finding
        if score is not None:
            a.score = score
        if score_label is not None:
            a.score_label = score_label
        if llm_mode is not None:
            a.llm_mode = llm_mode
        if completed:
            a.tasks_completed += 1
        a.updated_at = db.utcnow()
        await s.commit()
        await bus.publish("agent", agent_dict(a))


async def set_all(status: str, assignment: str | None = None) -> None:
    async with db.session() as s:
        rows = (await s.execute(select(db.AgentState))).scalars().all()
        for a in rows:
            a.status = status
            if assignment is not None:
                a.assignment = assignment
            a.updated_at = db.utcnow()
        await s.commit()
        for a in rows:
            await bus.publish("agent", agent_dict(a))


async def say(agent: str, text: str, kind: str = "report", token: str | None = None, symbol: str | None = None,
              evaluation_id: int | None = None) -> None:
    async with db.session() as s:
        m = db.AgentMessage(agent=agent, text=text, kind=kind, token_address=token, symbol=symbol,
                            evaluation_id=evaluation_id)
        s.add(m)
        await s.commit()
        await bus.publish("message", message_dict(m))


def agent_dict(a: db.AgentState) -> dict:
    return {"name": a.name, "title": a.title, "status": a.status, "assignment": a.assignment,
            "latest_finding": a.latest_finding, "score": a.score, "score_label": a.score_label,
            "llm_mode": a.llm_mode, "tasks_completed": a.tasks_completed, "updated_at": a.updated_at}


def message_dict(m: db.AgentMessage) -> dict:
    return {"id": m.id, "ts": m.ts, "agent": m.agent, "agent_title": AGENTS.get(m.agent, m.agent),
            "tag": SHORT.get(m.agent, m.agent.upper()), "kind": m.kind,
            "text": m.text, "token_address": m.token_address, "symbol": m.symbol, "evaluation_id": m.evaluation_id}
