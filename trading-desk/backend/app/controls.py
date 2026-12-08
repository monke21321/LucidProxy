"""Desk control state machine. Pause and emergency stop always win over agent decisions.

Modes:
  STOPPED            nothing runs (initial state)
  RUNNING            agents scan, evaluate, and the execution analyst may open/close paper positions
  PAUSED             all agents idle; no new or pending simulated actions are executed
  EMERGENCY_STOPPED  like PAUSED, plus every pending simulated action is cancelled and in-flight
                     evaluations are aborted. Leaving it requires an explicit acknowledgement.

Every simulated fill re-reads the mode from the database inside the same transaction that
writes the fill (see execution.py), so a stop that lands mid-evaluation still blocks the trade.
"""
import asyncio
from typing import Awaitable, Callable

from sqlalchemy import select, update

from . import audit, db
from .events import bus
from .notify import notify

RUNNING, PAUSED, STOPPED, EMERGENCY = "RUNNING", "PAUSED", "STOPPED", "EMERGENCY_STOPPED"


class ControlError(Exception):
    pass


class Controls:
    def __init__(self) -> None:
        self.mode: str = STOPPED
        self.epoch: int = 0  # bumped on every pause/stop; in-flight work started under an older epoch is discarded
        self._lock = asyncio.Lock()
        self._abort_hooks: list[Callable[[], Awaitable[None]]] = []

    def on_abort(self, hook: Callable[[], Awaitable[None]]) -> None:
        self._abort_hooks.append(hook)

    async def load(self) -> None:
        async with db.session() as s:
            st = await s.get(db.SystemState, 1)
            if st is None:
                st = db.SystemState(id=1, mode=STOPPED)
                s.add(st)
                await s.commit()
            self.mode = st.mode

    async def _set(self, mode: str, reason: str, actor: str) -> None:
        prev = self.mode
        async with db.session() as s:
            st = await s.get(db.SystemState, 1)
            assert st is not None
            st.mode, st.reason, st.updated_at = mode, reason, db.utcnow()
            await s.commit()
        self.mode = mode
        if mode != RUNNING:
            self.epoch += 1
        await audit.record(actor, "control.mode_change", {"from": prev, "to": mode, "reason": reason})
        await bus.publish("control", {"mode": mode, "reason": reason, "epoch": self.epoch})

    @property
    def agents_active(self) -> bool:
        return self.mode == RUNNING

    async def db_mode(self, s) -> str:
        st = await s.get(db.SystemState, 1, populate_existing=True)
        return st.mode if st else STOPPED

    async def start(self, actor: str = "operator", acknowledge_emergency: bool = False) -> str:
        async with self._lock:
            if self.mode == EMERGENCY and not acknowledge_emergency:
                raise ControlError("Desk is in EMERGENCY STOP. Starting again requires acknowledge_emergency=true.")
            if self.mode == RUNNING:
                return self.mode
            await self._set(RUNNING, "start simulation", actor)
            await notify("system", "Simulation started", "Agents are scanning live public market data (paper trading only).")
            return self.mode

    async def pause(self, actor: str = "operator", reason: str = "operator pause") -> str:
        async with self._lock:
            if self.mode == EMERGENCY:
                return self.mode  # emergency is stricter; never downgrade it to pause
            await self._set(PAUSED, reason, actor)
            await self._run_abort_hooks()
            await notify("system", "All agents paused", reason, "warning")
            return self.mode

    async def resume(self, actor: str = "operator") -> str:
        async with self._lock:
            if self.mode == EMERGENCY:
                raise ControlError("Cannot resume from EMERGENCY STOP. Use start with acknowledge_emergency=true.")
            if self.mode not in (PAUSED, STOPPED):
                return self.mode
            await self._set(RUNNING, "resume", actor)
            return self.mode

    async def emergency_stop(self, actor: str = "operator", reason: str = "operator emergency stop") -> dict:
        async with self._lock:
            await self._set(EMERGENCY, reason, actor)
            async with db.session() as s:
                res = await s.execute(
                    update(db.PendingAction)
                    .where(db.PendingAction.status == "pending")
                    .values(status="cancelled", resolved_at=db.utcnow(), note="emergency stop")
                )
                cancelled = res.rowcount or 0
                await s.commit()
            await self._run_abort_hooks()
            await audit.record(actor, "control.emergency_stop", {"reason": reason, "pending_cancelled": cancelled})
            await notify("emergency", "EMERGENCY STOP", f"{reason}. {cancelled} pending simulated action(s) cancelled. "
                         "No new simulated trades will be made.", "critical")
            return {"mode": self.mode, "pending_cancelled": cancelled}

    async def _run_abort_hooks(self) -> None:
        for hook in self._abort_hooks:
            try:
                await hook()
            except Exception:
                pass


controls = Controls()


async def assert_can_trade(s) -> None:
    """Called inside the fill transaction. Raises if trading is not allowed right now."""
    mode = await controls.db_mode(s)
    if mode != RUNNING:
        raise ControlError(f"simulated trading blocked: desk mode is {mode}")
    st = await s.get(db.SystemState, 1)
    # Real-money execution does not exist in this codebase. This guard is defensive only.
    if st and st.live_trading_authorized:
        raise ControlError("live_trading_authorized is set but this build is paper-only; refusing to act")


async def pending_count() -> int:
    async with db.session() as s:
        rows = (await s.execute(select(db.PendingAction.id).where(db.PendingAction.status == "pending"))).all()
        return len(rows)
