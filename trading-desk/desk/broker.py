"""A paper account. The backtest and the paper trader both fill through here."""
from __future__ import annotations

import json
from dataclasses import asdict, dataclass, field
from pathlib import Path

from .config import Costs


@dataclass
class Account:
    cash: float
    units: float = 0.0
    peak_equity: float = 0.0
    last_equity: float = 0.0
    last_bar: str | None = None      # date of the last candle acted on
    halted: str | None = None        # reason; only a human clears it
    fees_paid: float = 0.0
    trades: list = field(default_factory=list)

    def equity(self, price: float) -> float:
        return self.cash + self.units * price

    def exposure(self, price: float) -> float:
        eq = self.equity(price)
        return self.units * price / eq if eq > 0 else 0.0

    def save(self, path: Path) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps(asdict(self), indent=2))
        tmp.replace(path)

    @classmethod
    def load(cls, path: Path, starting_cash: float) -> "Account":
        if path.exists():
            return cls(**json.loads(path.read_text()))
        return cls(cash=starting_cash, peak_equity=starting_cash, last_equity=starting_cash)


def rebalance(acct: Account, target: float, price: float, costs: Costs,
              min_trade_frac: float, when: str) -> dict | None:
    """Move the account to `target` exposure at `price`. Returns the fill, or None."""
    current = acct.exposure(price)
    going_flat = target == 0.0 and acct.units > 0
    if not going_flat and abs(target - current) < min_trade_frac:
        return None

    eq = acct.equity(price)
    if target > current:
        fill = price * (1 + costs.slippage)
        want = target * eq / price - acct.units
        affordable = acct.cash / (fill * (1 + costs.fee))   # never borrow
        qty = max(0.0, min(want, affordable))
        notional = qty * fill
        fee = notional * costs.fee
        acct.cash -= notional + fee
        acct.units += qty
        side = "buy"
    else:
        fill = price * (1 - costs.slippage)
        qty = acct.units if going_flat else min(acct.units, acct.units - target * eq / price)
        notional = qty * fill
        fee = notional * costs.fee
        acct.cash += notional - fee
        acct.units -= qty
        if going_flat:
            acct.units = 0.0
        side = "sell"

    if qty <= 0:
        return None
    acct.fees_paid += fee
    trade = {"when": when, "side": side, "qty": round(qty, 8), "price": round(fill, 2),
             "fee": round(fee, 2), "exposure_after": round(acct.exposure(price), 4)}
    acct.trades.append(trade)
    return trade
