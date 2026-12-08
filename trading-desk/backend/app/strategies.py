"""Built-in strategy presets. The optimizer can propose changes; only an operator can activate them."""
from sqlalchemy import select

from . import db

DEFAULT_PARAMS = {
    "max_risk_score": 45, "min_popularity": 60, "min_liquidity_usd": 8000, "min_age_minutes": 5,
    "max_age_minutes": 720, "max_top10_pct": 35, "position_size_pct": 2.0, "max_open_positions": 5,
    "max_exposure_pct": 30.0, "stop_loss_pct": 20, "take_profit_pct": 60, "trailing_stop_pct": 18,
    "max_hold_minutes": 120, "min_reward_risk": 1.5, "daily_loss_limit_pct": 5.0, "respect_judge_veto": True,
}

PRESETS = [
    ("Balanced Momentum", "Moderate risk ceiling, trailing stop, 2h max hold.", {}, True),
    ("Conservative Quality", "Only low-risk, well-distributed tokens with deeper liquidity.",
     {"max_risk_score": 30, "min_popularity": 55, "min_liquidity_usd": 20000, "max_top10_pct": 25,
      "position_size_pct": 1.5, "stop_loss_pct": 15, "take_profit_pct": 45, "trailing_stop_pct": 12}, False),
    ("Fast Scalp", "Quick in-and-out on strong momentum; tight stops, 30 min max hold.",
     {"min_popularity": 70, "stop_loss_pct": 10, "take_profit_pct": 25, "trailing_stop_pct": 8,
      "max_hold_minutes": 30, "min_reward_risk": 1.3}, False),
]


async def seed() -> None:
    async with db.session() as s:
        if (await s.execute(select(db.Strategy.id).limit(1))).first():
            return
        for name, desc, over, active in PRESETS:
            s.add(db.Strategy(name=name, description=desc, params={**DEFAULT_PARAMS, **over}, active=active))
        await s.commit()


async def active_strategy() -> db.Strategy:
    async with db.session() as s:
        st = (await s.execute(select(db.Strategy).where(db.Strategy.active.is_(True)))).scalars().first()
        if st is None:
            st = (await s.execute(select(db.Strategy).order_by(db.Strategy.id))).scalars().first()
        return st


def params_of(st: db.Strategy) -> dict:
    return {**DEFAULT_PARAMS, **(st.params or {}), "_strategy_id": st.id}
