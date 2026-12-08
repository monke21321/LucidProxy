import sys
from pathlib import Path

import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import paper_trade  # noqa: E402
from desk import backtest, data, risk, strategies  # noqa: E402
from desk.broker import Account, rebalance  # noqa: E402
from desk.config import BOOKS, COSTS, LIMITS  # noqa: E402

DF = data.load()


@pytest.mark.parametrize("book", list(BOOKS))
def test_no_lookahead(book):
    """A signal at bar k must not change when later bars are added."""
    name, params = BOOKS[book]
    full = strategies.target(DF, name, params)
    for k in (400, 900, 1400, len(DF) - 1):
        assert strategies.target(DF.iloc[:k], name, params).iloc[-1] == pytest.approx(full.iloc[k - 1])


@pytest.mark.parametrize("book", list(BOOKS))
def test_targets_in_bounds(book):
    t = strategies.target(DF, *BOOKS[book])
    assert t.between(0, 1).all() and not t.isna().any()


def test_broker_never_borrows():
    a = Account(cash=10_000)
    rebalance(a, 1.0, 50_000.0, COSTS, LIMITS.min_trade_frac, "d")
    assert a.cash >= 0 and a.exposure(50_000.0) <= 1.0
    rebalance(a, 0.0, 40_000.0, COSTS, LIMITS.min_trade_frac, "d")
    assert a.units == 0 and a.cash < 10_000 * 0.8 + 1  # lost the 20% move plus costs


def test_risk_halts_on_drawdown_and_stop_file(tmp_path):
    a = Account(cash=0, units=1.0, peak_equity=100.0, last_equity=100.0)
    assert risk.check(a, 79.0, LIMITS, tmp_path / "STOP") is not None   # -21% from peak
    b = Account(cash=100.0, peak_equity=100.0, last_equity=100.0)
    assert risk.check(b, 1.0, LIMITS, tmp_path / "STOP") is None
    (tmp_path / "STOP").touch()
    assert "STOP" in risk.check(b, 1.0, LIMITS, tmp_path / "STOP")


def test_clamp_forbids_leverage_and_shorts():
    assert risk.clamp(3.0, LIMITS) == 1.0 and risk.clamp(-1.0, LIMITS) == 0.0


def test_paper_tick_matches_backtest_and_is_idempotent(tmp_path):
    """Run the paper trader day by day over 200 days: it must end where the backtest ends."""
    stop = tmp_path / "STOP"
    window = DF.loc["2025-06-01":"2025-12-17"]
    for when in window.index:
        paper_trade.tick("breakout", DF.loc[:when], tmp_path, stop)
    again = paper_trade.tick("breakout", DF.loc[:window.index[-1]], tmp_path, stop)
    assert "already acted" in again

    acct = Account.load(tmp_path / "breakout.json", 10_000.0)
    name, params = BOOKS["breakout"]
    curve, bt, _ = backtest.run(DF, name, params, window.index[0], window.index[-1])
    assert len(acct.trades) == len(bt.trades)
    assert acct.equity(window["Close"].iloc[-1]) == pytest.approx(bt.equity(window["Close"].iloc[-1]))


def test_stop_file_flattens_paper_book(tmp_path):
    stop = tmp_path / "STOP"
    acct = Account(cash=0.0, units=0.2, peak_equity=10_000, last_equity=10_000)
    acct.save(tmp_path / "trend.json")
    stop.touch()
    out = paper_trade.tick("trend", DF, tmp_path, stop)
    after = Account.load(tmp_path / "trend.json", 10_000.0)
    assert after.units == 0 and after.halted and "sell all" in out
    nxt = pd.concat([DF, DF.iloc[[-1]].set_axis([DF.index[-1] + pd.Timedelta(days=1)])])
    assert "HALTED" in paper_trade.tick("trend", nxt, tmp_path, stop)


def test_closed_only_drops_todays_candle():
    from datetime import datetime, timezone
    df = pd.DataFrame({"Close": [1.0, 2.0]}, index=pd.to_datetime(["2026-12-07", "2026-12-08"]))
    now = datetime(2026, 12, 8, 3, tzinfo=timezone.utc)
    assert list(data.closed_only(df, now).index.date.astype(str)) == ["2026-12-07"]
