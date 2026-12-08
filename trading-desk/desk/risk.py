"""Hard stops. These run before every paper trade and cannot be argued with."""
from __future__ import annotations

from pathlib import Path

from .broker import Account
from .config import RiskLimits

STOP_FILE = Path(__file__).resolve().parent.parent / "STOP"


def clamp(target: float, limits: RiskLimits) -> float:
    return min(max(float(target), 0.0), limits.max_exposure)


def check(acct: Account, price: float, limits: RiskLimits, stop_file: Path = STOP_FILE) -> str | None:
    """Return a reason to halt, or None. Updates the equity peak."""
    eq = acct.equity(price)
    acct.peak_equity = max(acct.peak_equity, eq)
    if stop_file.exists():
        return f"STOP file present ({stop_file.name})"
    drawdown = 1 - eq / acct.peak_equity
    if drawdown >= limits.max_drawdown_halt:
        return f"drawdown {drawdown:.1%} reached the {limits.max_drawdown_halt:.0%} limit"
    if acct.last_equity and eq / acct.last_equity - 1 <= -limits.max_run_loss_halt:
        return f"lost {1 - eq / acct.last_equity:.1%} since the last run (limit {limits.max_run_loss_halt:.0%})"
    return None
