"""Replay strategies against real 1-minute candles recorded for tokens the desk evaluated.

Entry: the first candle open after the evaluation time, if the evaluation's features pass the
strategy filters. Exits: stop-loss, take-profit, trailing stop, max hold. When a candle's range
touches both stop and target we assume the stop filled first (pessimistic).
Fees and slippage use the same model as live paper fills.
"""
from dataclasses import dataclass

from .execution_math import simulate_buy, simulate_sell
from .performance import trade_metrics


@dataclass
class BTCase:
    evaluation_id: int
    symbol: str | None
    eval_ts: int  # unix seconds
    features: dict
    risk_score: float | None
    popularity_score: float | None
    judge_veto: bool
    candles: list[list[float]]  # [[ts,o,h,l,c,v]] ascending


def passes_filters(case: BTCase, p: dict) -> tuple[bool, str]:
    f = case.features
    if case.risk_score is None or case.popularity_score is None:
        return False, "missing scores"
    if case.risk_score > p["max_risk_score"]:
        return False, "risk too high"
    if case.popularity_score < p["min_popularity"]:
        return False, "popularity too low"
    if (f.get("liquidity_usd") or 0) < p["min_liquidity_usd"]:
        return False, "liquidity too low"
    age = f.get("age_minutes")
    if age is None or age < p["min_age_minutes"] or age > p["max_age_minutes"]:
        return False, "age out of range"
    if f.get("top10_pct") is not None and f["top10_pct"] > p["max_top10_pct"]:
        return False, "holders too concentrated"
    return True, "ok"


def simulate_exit(candles: list[list[float]], entry_price: float, p: dict) -> tuple[float, int, str]:
    sl = entry_price * (1 - p["stop_loss_pct"] / 100)
    tp = entry_price * (1 + p["take_profit_pct"] / 100)
    trail = p.get("trailing_stop_pct")
    peak = entry_price
    t0 = candles[0][0]
    for c in candles:
        ts, o, h, l, cl, _ = c
        if (ts - t0) / 60 >= p["max_hold_minutes"]:
            return o, int(ts), "time stop"
        stop = sl
        if trail:
            stop = max(stop, peak * (1 - trail / 100))
        if l <= stop:
            return min(o, stop), int(ts), "trailing stop" if stop > sl else "stop loss"
        if h >= tp:
            return max(o, tp), int(ts), "take profit"
        peak = max(peak, h)
    last = candles[-1]
    return last[4], int(last[0]), "end of data"


def run_backtest(cases: list[BTCase], params: dict, starting_equity: float = 10_000.0) -> dict:
    trades, skipped = [], {}
    equity = starting_equity
    for case in sorted(cases, key=lambda c: c.eval_ts):
        ok, why = passes_filters(case, params)
        if ok and params.get("respect_judge_veto", True) and case.judge_veto:
            ok, why = False, "judge veto"
        if not ok:
            skipped[why] = skipped.get(why, 0) + 1
            continue
        after = [c for c in case.candles if c[0] >= case.eval_ts + 60]  # one bar of decision latency
        if len(after) < 2:
            skipped["insufficient candles"] = skipped.get("insufficient candles", 0) + 1
            continue
        liq = case.features.get("liquidity_usd")
        dex = case.features.get("dex")
        usd = min(equity * params["position_size_pct"] / 100, (liq or 0) * 0.02)
        if usd < 1:
            skipped["size too small"] = skipped.get("size too small", 0) + 1
            continue
        entry_mid = after[0][1]
        buy = simulate_buy(usd, entry_mid, liq, dex)
        exit_mid, exit_ts, reason = simulate_exit(after, buy.fill_price, params)
        sell = simulate_sell(buy.qty, exit_mid, liq, dex)
        pnl = sell.cash_delta - usd
        equity += pnl
        trades.append({"evaluation_id": case.evaluation_id, "symbol": case.symbol, "entry_ts": int(after[0][0]),
                       "exit_ts": exit_ts, "entry": buy.fill_price, "exit": sell.fill_price, "usd": usd,
                       "pnl": pnl, "return_pct": pnl / usd * 100, "reason": reason})
    m = trade_metrics([t["pnl"] for t in trades], [t["return_pct"] for t in trades], starting_equity)
    return {"params": params, "metrics": m, "trades": trades, "skipped": skipped,
            "cases_considered": len(cases), "final_equity": equity}


def score(result: dict) -> float:
    """Ranking used by the optimizer: risk-adjusted, punishes drawdown, ignores win rate."""
    m = result["metrics"]
    if m["trades"] < 3:
        return -1e9
    ret = m.get("return_pct") or 0
    mdd = abs(m.get("max_drawdown_pct") or 0)
    sortino = m.get("sortino_per_trade") or 0
    return ret - 0.5 * mdd + 2 * sortino
