"""Replays history through the same broker the paper trader uses."""
from __future__ import annotations

import numpy as np
import pandas as pd

from . import strategies
from .broker import Account, rebalance
from .config import COSTS, LIMITS, Costs, RiskLimits


def run(df: pd.DataFrame, name: str, params: dict, start=None, end=None,
        costs: Costs = COSTS, limits: RiskLimits = LIMITS, cash: float = 10_000.0):
    """Signals use full history (past data only); trading happens inside [start, end].

    Decide at each daily close and fill at that close plus slippage and fees.
    Crypto trades 24/7, so the next open is the same moment as this close.
    """
    tgt = strategies.target(df, name, params)
    window = df.loc[start:end]
    acct = Account(cash=cash, peak_equity=cash)
    equity = []
    for when, row in window.iterrows():
        price = row["Close"]
        equity.append(acct.equity(price))          # mark before trading
        rebalance(acct, min(tgt.loc[when], limits.max_exposure), price, costs,
                  limits.min_trade_frac, str(when.date()))
    curve = pd.Series(equity, index=window.index)
    return curve, acct, tgt.loc[window.index]


def metrics(curve: pd.Series, acct: Account, tgt: pd.Series) -> dict:
    rets = curve.pct_change().dropna()
    years = (curve.index[-1] - curve.index[0]).days / 365
    total = curve.iloc[-1] / curve.iloc[0] - 1
    sd = rets.std()
    return {
        "return": total,
        "cagr": (1 + total) ** (1 / years) - 1 if years > 0 else np.nan,
        "sharpe": rets.mean() / sd * np.sqrt(365) if sd > 0 else 0.0,
        "max_dd": (curve / curve.cummax() - 1).min(),
        "trades": len(acct.trades),
        "in_market": (tgt > 0).mean(),
        "fees": acct.fees_paid,
    }
