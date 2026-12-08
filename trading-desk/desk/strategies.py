"""Strategies are plain functions: candles in, target exposure out.

target[t] is in [0, 1] and uses only data up to and including bar t's close.
The backtest and the paper trader call the same functions, so what is
tested is what trades. Long-only, no leverage.
"""
from __future__ import annotations

import numpy as np
import pandas as pd


def rsi(close: pd.Series, n: int) -> pd.Series:
    d = close.diff()
    up = d.clip(lower=0).ewm(alpha=1 / n, adjust=False).mean()
    dn = (-d.clip(upper=0)).ewm(alpha=1 / n, adjust=False).mean()
    return 100 - 100 / (1 + up / dn)


def vol_scale(close: pd.Series, target_vol: float, lookback: int = 30) -> pd.Series:
    """Size down when the market is wild: exposure = target_vol / realised vol, capped at 1."""
    realised = np.log(close).diff().rolling(lookback).std() * np.sqrt(365)
    return (target_vol / realised).clip(upper=1.0)


def _latch(enter: pd.Series, leave: pd.Series) -> pd.Series:
    """1 after an enter signal until a leave signal (leave wins ties)."""
    state = pd.Series(np.nan, index=enter.index)
    state[enter] = 1.0
    state[leave] = 0.0
    return state.ffill().fillna(0.0)


def buy_and_hold(df: pd.DataFrame) -> pd.Series:
    return pd.Series(1.0, index=df.index)


def trend(df: pd.DataFrame, fast: int = 20, slow: int = 100, target_vol: float = 0.40) -> pd.Series:
    """Hold when price and the fast average are both above the slow average."""
    c = df["Close"]
    slow_ma = c.rolling(slow).mean()
    on = (c > slow_ma) & (c.rolling(fast).mean() > slow_ma)
    return (on * vol_scale(c, target_vol)).fillna(0.0)


def breakout(df: pd.DataFrame, entry: int = 20, exit: int = 10, target_vol: float = 0.40) -> pd.Series:
    """Buy a new `entry`-day high, sell a new `exit`-day low."""
    c = df["Close"]
    on = _latch(c > df["High"].rolling(entry).max().shift(1),
                c < df["Low"].rolling(exit).min().shift(1))
    return (on * vol_scale(c, target_vol)).fillna(0.0)


def mean_reversion(df: pd.DataFrame, rsi_len: int = 2, buy_below: float = 10,
                   trend_len: int = 200, target_vol: float = 0.40) -> pd.Series:
    """In an uptrend, buy a sharp dip; sell once price is back above its 5-day average."""
    c = df["Close"]
    uptrend = c > c.rolling(trend_len).mean()
    on = _latch((rsi(c, rsi_len) < buy_below) & uptrend,
                (c > c.rolling(5).mean()) | ~uptrend)
    return (on * vol_scale(c, target_vol)).fillna(0.0)


STRATEGIES = {
    "buy_and_hold": buy_and_hold,
    "trend": trend,
    "breakout": breakout,
    "mean_reversion": mean_reversion,
}

# Deliberately small grids: the more combinations tried, the more a backtest flatters.
GRIDS = {
    "buy_and_hold": [{}],
    "trend": [{"fast": f, "slow": s, "target_vol": v}
              for f in (10, 20, 50) for s in (100, 150, 200) for v in (0.4, 0.6) if f < s],
    "breakout": [{"entry": e, "exit": x, "target_vol": v}
                 for e in (20, 40, 55) for x in (10, 20) for v in (0.4, 0.6) if x < e],
    "mean_reversion": [{"rsi_len": r, "buy_below": b, "trend_len": t, "target_vol": v}
                       for r in (2, 3) for b in (10, 20) for t in (100, 200) for v in (0.4, 0.6)],
}


def target(df: pd.DataFrame, name: str, params: dict) -> pd.Series:
    return STRATEGIES[name](df, **params).clip(0.0, 1.0)
