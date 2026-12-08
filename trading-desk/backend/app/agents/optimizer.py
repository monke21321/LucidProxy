"""Agent 6: Strategy Optimizer.

- Records what actually happened to every evaluated token (bought or rejected) using real 1-minute candles.
- Backtests the stored strategies and nearby parameter variants on that history.
- Writes lessons for the Head Trader and PROPOSES strategy changes. It never activates a strategy itself:
  an operator must approve a proposal through the Control Center.
"""
import logging
import random
import statistics
from datetime import datetime, timedelta, timezone

from pydantic import BaseModel, Field
from sqlalchemy import select

from .. import audit, db
from ..analytics.backtest import BTCase, run_backtest, score
from ..analytics.performance import json_safe, trade_metrics
from ..market import sources
from ..market.http import SourceUnavailable
from ..notify import notify
from .base import say, set_status
from .common import SHARED_RULES
from .llm import get_llm

log = logging.getLogger("optimizer")
LESSONS: dict = {"updated": None, "lessons": [], "stats": {}}


def _epoch(dt: datetime) -> int:
    return int(dt.replace(tzinfo=timezone.utc).timestamp())


async def store_candles(pool: str, rows: list[list[float]]) -> None:
    if not rows:
        return
    async with db.session() as s:
        existing = {ts for (ts,) in (await s.execute(select(db.Candle.ts).where(
            db.Candle.pool_address == pool, db.Candle.ts >= int(rows[0][0]), db.Candle.ts <= int(rows[-1][0])))).all()}
        for r in rows:
            if int(r[0]) not in existing:
                s.add(db.Candle(pool_address=pool, ts=int(r[0]), open=r[1], high=r[2], low=r[3], close=r[4], volume=r[5]))
        await s.commit()


async def load_candles(pool: str, start: int, end: int) -> list[list[float]]:
    async with db.session() as s:
        rows = (await s.execute(select(db.Candle).where(db.Candle.pool_address == pool, db.Candle.ts >= start,
                                                        db.Candle.ts <= end).order_by(db.Candle.ts))).scalars().all()
    return [[c.ts, c.open, c.high, c.low, c.close, c.volume] for c in rows]


async def track_outcomes(max_items: int = 15) -> int:
    """Fill Evaluation.outcome with what really happened over the next 4 hours (needs >= 60 min elapsed)."""
    cutoff = db.utcnow() - timedelta(minutes=60)
    async with db.session() as s:
        evs = (await s.execute(select(db.Evaluation).where(db.Evaluation.outcome.is_(None), db.Evaluation.ts <= cutoff,
                                                           db.Evaluation.pool_address.is_not(None))
                               .order_by(db.Evaluation.ts.desc()).limit(max_items))).scalars().all()
    done = 0
    for ev in evs:
        t0 = _epoch(ev.ts)
        end = min(t0 + 4 * 3600, int(datetime.now(timezone.utc).timestamp()))
        try:
            rows = await sources.gt_ohlcv_minutes(ev.pool_address, limit=300, before_ts=end)
        except SourceUnavailable:
            break
        await store_candles(ev.pool_address, rows)
        after = [r for r in rows if r[0] >= t0]
        outcome: dict = {"checked_at": db.utcnow().isoformat(), "candles": len(after)}
        if after and ev.price_at_eval:
            p0 = ev.price_at_eval

            def at(minutes):
                c = [r for r in after if r[0] <= t0 + minutes * 60]
                return (c[-1][4] / p0 - 1) * 100 if c and (after[-1][0] - t0) >= minutes * 60 else None
            outcome.update(ret_15m=at(15), ret_60m=at(60), ret_240m=at(240),
                           max_up_pct=(max(r[2] for r in after) / p0 - 1) * 100,
                           max_down_pct=(min(r[3] for r in after) / p0 - 1) * 100)
        elif not after:
            outcome["note"] = "no trades after evaluation (pool inactive or delisted)"
            if ev.price_at_eval:
                outcome.update(ret_60m=None)
        async with db.session() as s:
            row = await s.get(db.Evaluation, ev.id)
            row.outcome = json_safe(outcome)
            await s.commit()
        done += 1
    return done


async def peer_stats(features: dict, horizon: int = 60) -> dict:
    """Outcomes of previously evaluated tokens with similar liquidity and popularity."""
    liq = features.get("liquidity_usd") or 0
    async with db.session() as s:
        evs = (await s.execute(select(db.Evaluation).where(db.Evaluation.outcome.is_not(None))
                               .order_by(db.Evaluation.ts.desc()).limit(500))).scalars().all()
    rets = []
    for e in evs:
        f = e.features or {}
        el = f.get("liquidity_usd") or 0
        if liq and el and 0.33 <= el / liq <= 3:
            r = (e.outcome or {}).get(f"ret_{horizon}m")
            if r is not None:
                rets.append(r)
    if not rets:
        return {"n": 0, "horizon_min": horizon}
    return {"n": len(rets), "horizon_min": horizon, "median_return_pct": statistics.median(rets),
            "share_positive": sum(1 for r in rets if r > 0) / len(rets) * 100,
            "worst_pct": min(rets), "best_pct": max(rets)}


async def build_cases() -> list[BTCase]:
    async with db.session() as s:
        evs = (await s.execute(select(db.Evaluation).where(db.Evaluation.outcome.is_not(None),
                                                           db.Evaluation.pool_address.is_not(None))
                               .order_by(db.Evaluation.ts.desc()).limit(400))).scalars().all()
    cases = []
    for e in evs:
        t0 = _epoch(e.ts)
        candles = await load_candles(e.pool_address, t0 - 60, t0 + 4 * 3600)
        if len(candles) < 3:
            continue
        cases.append(BTCase(evaluation_id=e.id, symbol=e.symbol, eval_ts=t0, features=e.features or {},
                            risk_score=e.risk_score, popularity_score=e.popularity_score,
                            judge_veto=bool((e.judge or {}).get("veto")), candles=candles))
    return cases


def variants(base: dict, n: int = 16, seed: int = 7) -> list[dict]:
    rnd = random.Random(seed)
    knobs = {"stop_loss_pct": (8, 40), "take_profit_pct": (20, 200), "trailing_stop_pct": (5, 35),
             "max_hold_minutes": (15, 240), "max_risk_score": (20, 60), "min_popularity": (40, 80)}
    out = []
    for _ in range(n):
        v = dict(base)
        for k in rnd.sample(list(knobs), 2):
            lo, hi = knobs[k]
            v[k] = round(min(hi, max(lo, base[k] * rnd.choice([0.7, 0.85, 1.15, 1.3]))), 1)
        out.append(v)
    return out


class OptimizerNotes(BaseModel):
    lessons: list[str] = Field(description="3-6 concrete lessons for the Head Trader, grounded in the statistics")
    mistakes: list[str] = Field(description="Specific mistakes visible in the record")
    proposal_rationale: str = Field(description="Why the best variant might help, and its caveats (sample size, overfitting)")


SYSTEM = SHARED_RULES + (
    " You are the Strategy Optimizer. Study the desk's simulated results and backtests. Identify mistakes, "
    "compare strategies, and recommend improvements. Prefer risk-adjusted return and low drawdown over win rate. "
    "Be explicit about small samples and overfitting risk. You cannot change the active strategy yourself."
)


async def run_cycle(active: db.Strategy | None) -> dict:
    await set_status("optimizer", "working", assignment="Recording real outcomes of evaluated tokens")
    tracked = await track_outcomes()
    await set_status("optimizer", "working", assignment="Backtesting strategies on recorded candles")
    cases = await build_cases()
    async with db.session() as s:
        strategies = (await s.execute(select(db.Strategy))).scalars().all()
        closed = (await s.execute(select(db.Position).where(db.Position.status == "closed")
                                  .order_by(db.Position.closed_at))).scalars().all()
        pf = await s.get(db.Portfolio, 1)
    results = []
    for st in strategies:
        r = run_backtest(cases, st.params, pf.starting_cash if pf else 10_000)
        results.append({"strategy_id": st.id, "name": st.name, "active": st.active, "score": score(r),
                        "metrics": r["metrics"], "skipped": r["skipped"]})
    best_variant = None
    if active and cases:
        base_score = score(run_backtest(cases, active.params))
        for v in variants(active.params):
            r = run_backtest(cases, v)
            sc = score(r)
            if sc > base_score + 2 and r["metrics"]["trades"] >= 8 and (best_variant is None or sc > best_variant["score"]):
                best_variant = {"params": v, "score": sc, "metrics": r["metrics"], "base_score": base_score}

    live = trade_metrics([p.pnl_usd or 0 for p in closed], [p.pnl_pct or 0 for p in closed], pf.starting_cash if pf else 10_000)
    by_reason: dict[str, list[float]] = {}
    for p in closed:
        by_reason.setdefault(p.exit_reason or "unknown", []).append(p.pnl_pct or 0)
    async with db.session() as s:
        rejected = (await s.execute(select(db.Evaluation).where(db.Evaluation.decision == "reject",
                                                                db.Evaluation.outcome.is_not(None))
                                    .order_by(db.Evaluation.ts.desc()).limit(200))).scalars().all()
    missed = [e for e in rejected if ((e.outcome or {}).get("max_up_pct") or 0) > 100]
    dodged = [e for e in rejected if ((e.outcome or {}).get("max_down_pct") or 0) < -60]
    stats = {"evaluations_with_outcomes": len(cases), "outcomes_recorded_this_cycle": tracked,
             "live_paper_metrics": live,
             "exit_reasons": {k: {"n": len(v), "avg_pct": statistics.fmean(v)} for k, v in by_reason.items()},
             "rejected_that_doubled": len(missed), "rejected_that_fell_60pct": len(dodged),
             "strategy_backtests": results}
    lessons = []
    notes, why = await get_llm().structured(system=SYSTEM, payload=json_safe({"stats": stats, "best_variant": best_variant}),
                                            schema=OptimizerNotes)
    if notes:
        lessons = notes.lessons + [f"Mistake: {m}" for m in notes.mistakes]
        rationale = notes.proposal_rationale
    else:
        if live["trades"]:
            lessons.append(f"Paper record: {live['trades']} trades, net ${live['net_pnl']:+.2f}, "
                           f"max drawdown {live['max_drawdown_pct']:.1f}%.")
        for k, v in stats["exit_reasons"].items():
            lessons.append(f"Exits by {k}: {v['n']} trades averaging {v['avg_pct']:+.1f}%.")
        if rejected:
            lessons.append(f"Of {len(rejected)} rejected tokens with outcomes, {len(missed)} later doubled and "
                           f"{len(dodged)} fell over 60%.")
        rationale = "Variant scored higher on return minus half of max drawdown plus Sortino in backtest. Sample is small; validate before approving."
    LESSONS.update(updated=db.utcnow().isoformat(), lessons=lessons, stats=json_safe(stats), mode="claude" if notes else "quant")

    if best_variant and active:
        async with db.session() as s:
            dup = (await s.execute(select(db.StrategyProposal).where(db.StrategyProposal.status == "pending"))).scalars().first()
            if dup is None:
                prop = db.StrategyProposal(base_strategy_id=active.id, name=f"{active.name} (tuned)",
                                           params=best_variant["params"], rationale=rationale,
                                           backtest=json_safe(best_variant))
                s.add(prop)
                await s.commit()
                await audit.record("optimizer", "strategy.proposed", {"proposal": prop.id, "params": best_variant["params"]})
                await notify("strategy", "Strategy change proposed",
                             "The optimizer found a variant that backtested better. It needs your approval.", "info")
                await say("optimizer", f"Proposed a tuned variant of {active.name} (backtest score "
                          f"{best_variant['score']:.1f} vs {best_variant['base_score']:.1f}). Awaiting operator approval.", "report")
    summary = lessons[0] if lessons else f"Recorded {tracked} outcomes; not enough history to draw lessons yet."
    await say("optimizer", summary, "report")
    await set_status("optimizer", "idle", assignment="Waiting for next optimization cycle", finding=summary,
                     score=None, completed=True, llm_mode="claude" if notes else "quant")
    return LESSONS


def desk_memory(closed: list[db.Position], evals: dict[int, db.Evaluation]) -> dict:
    recent = []
    for p in closed[-10:]:
        e = evals.get(p.evaluation_id or -1)
        recent.append({"symbol": p.symbol, "pnl_pct": round(p.pnl_pct or 0, 1), "exit": p.exit_reason,
                       "risk": e.risk_score if e else None, "popularity": e.popularity_score if e else None})
    return {"recent_closed_trades": recent, "optimizer_lessons": LESSONS.get("lessons", [])[:6]}
