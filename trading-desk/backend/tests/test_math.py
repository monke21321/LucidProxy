from app.analytics.backtest import BTCase, run_backtest
from app.analytics.execution_math import reward_risk, round_trip_cost_pct, simulate_buy, simulate_sell
from app.analytics.performance import max_drawdown, trade_metrics
from app.strategies import DEFAULT_PARAMS


def test_buy_sell_costs_are_positive_and_scale_with_size():
    small = round_trip_cost_pct(50, 50_000, "pump-fun")
    big = round_trip_cost_pct(2_000, 50_000, "pump-fun")
    assert 0 < small < big
    b = simulate_buy(100, 1.0, 20_000, "pumpswap")
    assert b.fill_price > 1.0 and b.fee_usd > 0
    s = simulate_sell(b.qty, 1.0, 20_000, "pumpswap")
    assert s.fill_price < 1.0 and s.cash_delta < 100


def test_reward_risk_accounts_for_costs():
    assert reward_risk(60, 20, 0) == 3
    assert reward_risk(60, 20, 5) < 3


def test_metrics_and_drawdown():
    m = trade_metrics([100, -50, 30], [10, -5, 3], 1000)
    assert m["trades"] == 3 and round(m["win_rate"]) == 67 and m["profit_factor"] == 130 / 50
    assert round(max_drawdown([100, 120, 90, 130]), 1) == -25.0


def _case(ev_id, candles, risk=20, pop=80):
    feats = {"liquidity_usd": 50_000, "age_minutes": 30, "top10_pct": 15, "dex": "pump-fun"}
    return BTCase(ev_id, "T", candles[0][0], feats, risk, pop, False, candles)


def test_backtest_take_profit_and_stop():
    up = [[i * 60, 1 + i * 0.05, 1 + i * 0.05 + 0.04, 1 + i * 0.05 - 0.01, 1 + (i + 1) * 0.05, 10] for i in range(40)]
    down = [[i * 60, 1 - i * 0.02, 1 - i * 0.02 + 0.005, 1 - (i + 1) * 0.02, 1 - (i + 1) * 0.02, 10] for i in range(40)]
    r = run_backtest([_case(1, up), _case(2, down)], DEFAULT_PARAMS)
    by_id = {t["evaluation_id"]: t for t in r["trades"]}
    assert by_id[1]["reason"] == "take profit" and by_id[1]["pnl"] > 0
    assert by_id[2]["reason"] in ("stop loss", "trailing stop") and by_id[2]["pnl"] < 0
    assert r["metrics"]["trades"] == 2


def test_backtest_respects_filters():
    flat = [[i * 60, 1, 1, 1, 1, 1] for i in range(10)]
    r = run_backtest([_case(1, flat, risk=90)], DEFAULT_PARAMS)
    assert r["metrics"]["trades"] == 0 and r["skipped"].get("risk too high") == 1
