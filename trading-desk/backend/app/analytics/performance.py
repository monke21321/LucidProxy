"""Desk performance metrics. Win rate is reported but never used on its own."""
import math
import statistics
from collections import defaultdict
from datetime import datetime


def max_drawdown(equity: list[float]) -> float:
    peak, mdd = -math.inf, 0.0
    for e in equity:
        peak = max(peak, e)
        if peak > 0:
            mdd = min(mdd, e / peak - 1)
    return mdd * 100


def trade_metrics(pnls: list[float], returns_pct: list[float], starting_equity: float) -> dict:
    n = len(pnls)
    if n == 0:
        return {"trades": 0, "win_rate": None, "net_pnl": 0.0, "profit_factor": None, "expectancy": None,
                "avg_win": None, "avg_loss": None, "sharpe_per_trade": None, "sortino_per_trade": None,
                "max_drawdown_pct": 0.0, "return_pct": 0.0, "best": None, "worst": None}
    wins = [p for p in pnls if p > 0]
    losses = [p for p in pnls if p <= 0]
    gross_win, gross_loss = sum(wins), -sum(losses)
    eq, curve = starting_equity, [starting_equity]
    for p in pnls:
        eq += p
        curve.append(eq)
    mean_r = statistics.fmean(returns_pct)
    sd = statistics.pstdev(returns_pct) if n > 1 else 0.0
    downside = [r for r in returns_pct if r < 0]
    dsd = math.sqrt(sum(r * r for r in downside) / n) if downside else 0.0
    return {
        "trades": n,
        "win_rate": len(wins) / n * 100,
        "net_pnl": sum(pnls),
        "return_pct": (eq / starting_equity - 1) * 100 if starting_equity else None,
        "profit_factor": (gross_win / gross_loss) if gross_loss > 0 else (math.inf if gross_win > 0 else None),
        "expectancy": sum(pnls) / n,
        "avg_return_pct": mean_r,
        "avg_win": statistics.fmean(wins) if wins else None,
        "avg_loss": statistics.fmean(losses) if losses else None,
        "sharpe_per_trade": (mean_r / sd * math.sqrt(n)) if sd > 0 else None,
        "sortino_per_trade": (mean_r / dsd * math.sqrt(n)) if dsd > 0 else None,
        "max_drawdown_pct": max_drawdown(curve),
        "best": max(pnls), "worst": min(pnls),
    }


def consistency(closed: list[tuple[datetime, float]]) -> dict:
    by_day: dict[str, float] = defaultdict(float)
    for ts, pnl in closed:
        by_day[ts.date().isoformat()] += pnl
    days = len(by_day)
    pos = sum(1 for v in by_day.values() if v > 0)
    return {"days": days, "positive_days": pos, "positive_day_pct": (pos / days * 100) if days else None,
            "daily": dict(sorted(by_day.items()))}


def json_safe(d):
    if isinstance(d, dict):
        return {k: json_safe(v) for k, v in d.items()}
    if isinstance(d, list):
        return [json_safe(v) for v in d]
    if isinstance(d, float) and (math.isinf(d) or math.isnan(d)):
        return None if math.isnan(d) else 1e9
    return d
