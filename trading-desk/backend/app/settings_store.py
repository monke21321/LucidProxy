"""Persistent, operator-editable settings stored in the database."""
from . import audit, db

DEFAULTS: dict[str, dict] = {
    "risk_limits": {
        "max_open_positions": 5,          # simultaneous simulated positions
        "max_exposure_pct": 30.0,         # % of equity in open positions
        "max_position_pct": 3.0,          # largest single position, % of equity
        "daily_loss_limit_pct": 5.0,      # pause when equity falls this much since midnight UTC
        "max_drawdown_pct": 15.0,         # pause when equity falls this much from its peak since reset
        "max_trades_per_day": 40,         # simulated entries per UTC day
        "min_cash_reserve_pct": 20.0,     # always keep this much equity in cash
        "max_risk_score": 60.0,           # Sentinel score above which no position is allowed, whatever the strategy says
    },
    "ui": {"default_timeframe": "1m", "show_ma": True, "show_volume": True},
}

BOUNDS = {
    "max_open_positions": (1, 50), "max_exposure_pct": (1, 100), "max_position_pct": (0.1, 50),
    "daily_loss_limit_pct": (0.5, 100), "max_drawdown_pct": (1, 100), "max_trades_per_day": (1, 1000),
    "min_cash_reserve_pct": (0, 95), "max_risk_score": (0, 100),
}


async def get(key: str) -> dict:
    async with db.session() as s:
        row = await s.get(db.Setting, key)
        return {**DEFAULTS.get(key, {}), **(row.value if row else {})}


async def put(key: str, value: dict, actor: str = "operator") -> dict:
    current = await get(key)
    clean = {}
    for k, v in value.items():
        if k not in DEFAULTS.get(key, {}):
            continue
        default = DEFAULTS[key][k]
        if isinstance(default, bool):
            clean[k] = bool(v)
        elif isinstance(default, (int, float)):
            v = float(v)
            lo, hi = BOUNDS.get(k, (float("-inf"), float("inf")))
            if not lo <= v <= hi:
                raise ValueError(f"{k} must be between {lo} and {hi}")
            clean[k] = int(v) if isinstance(default, int) else v
        else:
            clean[k] = str(v)
    merged = {**current, **clean}
    async with db.session() as s:
        row = await s.get(db.Setting, key)
        if row is None:
            s.add(db.Setting(key=key, value=merged))
        else:
            row.value, row.updated_at = merged, db.utcnow()
        await s.commit()
    await audit.record(actor, "settings.updated", {"key": key, "changes": clean})
    return merged
