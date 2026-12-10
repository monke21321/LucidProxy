"""Risk Manager AI: monitors simulated exposure, enforces the operator's risk limits, and pauses the simulation
when a limit is reached. Purely rule-based on purpose: limits must hold even when Claude is unavailable."""
from datetime import datetime, timezone

from sqlalchemy import func, select

from .. import db, settings_store
from ..controls import controls
from ..notify import notify
from .base import say, set_status


def _day_start() -> datetime:
    return datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)


async def exposure(s) -> dict:
    from .execution import portfolio_snapshot
    snap = await portfolio_snapshot(s)
    opens = (await s.execute(select(db.Position).where(db.Position.status == "open"))).scalars().all()
    pending = (await s.execute(select(func.count()).select_from(db.PendingAction).where(
        db.PendingAction.status == "pending", db.PendingAction.kind == "buy"))).scalar_one()
    entries_today = (await s.execute(select(func.count()).select_from(db.Trade).where(
        db.Trade.side == "buy", db.Trade.ts >= _day_start()))).scalar_one()
    exp = sum(o.cost_usd for o in opens)
    return {**snap, "open": opens, "pending_buys": int(pending), "entries_today": entries_today, "exposure_usd": exp,
            "exposure_pct": exp / snap["equity"] * 100 if snap["equity"] else 0.0}


async def pre_trade_check(addr: str, usd: float, risk_score: float | None, symbol: str | None = None) -> tuple[str | None, float, dict]:
    """Returns (block_reason, allowed_usd, details)."""
    lim = await settings_store.get("risk_limits")
    async with db.session() as s:
        e = await exposure(s)
    eq = e["equity"] or 0.0
    det = {"limits": lim, "equity": eq, "exposure_pct": round(e["exposure_pct"], 2), "open_positions": len(e["open"]),
           "pending_buys": e["pending_buys"], "entries_today": e["entries_today"]}
    reason = None
    if any(o.token_address == addr for o in e["open"]):
        reason = "already holding this token"
    elif len(e["open"]) + e["pending_buys"] >= lim["max_open_positions"]:
        reason = f"max open positions ({lim['max_open_positions']}) reached"
    elif e["entries_today"] >= lim["max_trades_per_day"]:
        reason = f"max simulated entries per day ({lim['max_trades_per_day']}) reached"
    elif risk_score is not None and risk_score > lim["max_risk_score"]:
        reason = f"Sentinel risk {risk_score:.0f} is above the desk-wide limit of {lim['max_risk_score']:.0f}"
    allowed = 0.0
    if reason is None and eq > 0:
        room_exposure = eq * lim["max_exposure_pct"] / 100 - e["exposure_usd"]
        room_cash = e["cash"] - eq * lim["min_cash_reserve_pct"] / 100
        allowed = max(0.0, min(usd, eq * lim["max_position_pct"] / 100, room_exposure, room_cash))
        if allowed < 1:
            reason = "no room left under exposure, cash-reserve or position-size limits"
    det["allowed_usd"] = round(allowed, 2)
    det["passed"] = reason is None
    det["reason"] = reason
    label = symbol or addr[:6]
    text = (f"{label}: limits checked. Approved up to ${allowed:,.2f} (exposure {e['exposure_pct']:.1f}%, "
            f"{len(e['open'])} open)." if reason is None else f"{label}: blocked: {reason}.")
    await say("risk_manager", text, "report" if reason is None else "challenge", addr, symbol)
    await set_status("risk_manager", "idle", assignment="Monitoring simulated exposure", finding=text,
                     score=round(e["exposure_pct"], 1), score_label="exposure %", completed=True)
    return reason, allowed, det


async def periodic_check(snap: dict) -> str | None:
    """Called every equity tick. Pauses the desk if a loss limit is breached."""
    lim = await settings_store.get("risk_limits")
    async with db.session() as s:
        pf = await s.get(db.Portfolio, 1)
        first = (await s.execute(select(db.EquitySnapshot).where(db.EquitySnapshot.ts >= _day_start())
                                 .order_by(db.EquitySnapshot.ts).limit(1))).scalars().first()
        peak = (await s.execute(select(func.max(db.EquitySnapshot.equity)).where(
            db.EquitySnapshot.ts >= pf.reset_at))).scalar_one()
    eq = snap["equity"]
    day = (eq / first.equity - 1) * 100 if first and first.equity else 0.0
    dd = (eq / peak - 1) * 100 if peak else 0.0
    exp_pct = (snap["positions_value"] / eq * 100) if eq else 0.0
    reason = None
    if day <= -lim["daily_loss_limit_pct"]:
        reason = f"daily loss limit hit ({day:.1f}% vs -{lim['daily_loss_limit_pct']}%)"
    elif dd <= -lim["max_drawdown_pct"]:
        reason = f"max drawdown limit hit ({dd:.1f}% from peak vs -{lim['max_drawdown_pct']}%)"
    finding = f"Exposure {exp_pct:.1f}% · today {day:+.2f}% · drawdown from peak {dd:.2f}%."
    if reason and controls.agents_active:
        await controls.pause("risk_manager", f"Risk Manager: {reason}")
        await say("risk_manager", f"Limit reached: {reason}. Simulation paused.", "decision")
        await notify("emergency", "Risk limit reached: simulation paused", reason, "critical")
        finding = f"PAUSED THE DESK: {reason}."
    await set_status("risk_manager", "idle" if controls.agents_active else controls.mode.lower(),
                     assignment="Monitoring simulated exposure", finding=finding, score=round(exp_pct, 1),
                     score_label="exposure %")
    return reason
