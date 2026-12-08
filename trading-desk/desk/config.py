"""Everything that controls risk and cost lives here, in one place."""
from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Costs:
    fee: float = 0.0010       # 0.10% per side: a conservative taker fee
    slippage: float = 0.0005  # 0.05% per side

    @property
    def per_side(self) -> float:
        return self.fee + self.slippage


@dataclass(frozen=True)
class RiskLimits:
    max_exposure: float = 1.0         # 1.0 = 100% of equity. Never above 1: no leverage.
    max_drawdown_halt: float = 0.20   # equity 20% below its peak -> go flat, stop, wait for a human
    max_run_loss_halt: float = 0.08   # one run loses >8% -> go flat, stop, wait for a human
    min_trade_frac: float = 0.05      # skip rebalances smaller than 5% of equity (saves fees)


COSTS = Costs()
LIMITS = RiskLimits()

# Paper books: each strategy trades its own $10k paper account, side by side.
# Settings were chosen by research.py on 2022-06 to 2024-05 data only.
# Paper results are the real test: no live trading until they hold up.
BOOKS = {
    "breakout": ("breakout", {"entry": 55, "exit": 10, "target_vol": 0.4}),
    "trend": ("trend", {"fast": 10, "slow": 200, "target_vol": 0.6}),
    "mean_reversion": ("mean_reversion", {"rsi_len": 2, "buy_below": 10, "trend_len": 200, "target_vol": 0.4}),
    "buy_and_hold": ("buy_and_hold", {}),   # the benchmark every book must beat
}

INSTRUMENT = "BTC_USD"
STARTING_CASH = 10_000.0
