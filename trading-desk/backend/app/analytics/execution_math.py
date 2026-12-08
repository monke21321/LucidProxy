"""Fee, slippage and position-sizing maths for paper fills.

Slippage uses a constant-product AMM approximation. Pump.fun bonding curves and PumpSwap/Raydium
pools are both x*y=k style, so for a trade of size x (USD) against a quote-side reserve R
(roughly half of reported liquidity) the average fill moves by about x / R on a buy and
x / (R + x) on a sell. A fixed latency allowance is added on top to model delayed data.
"""
from dataclasses import dataclass

from ..config import get_settings


def fee_bps_for(dex: str | None) -> float:
    s = get_settings()
    d = (dex or "").lower()
    return s.fee_bps_pump_curve if d in ("pump-fun", "pumpfun") else s.fee_bps_amm


@dataclass
class Fill:
    side: str
    mid_price: float
    fill_price: float
    qty: float
    notional_usd: float      # value at mid
    cash_delta: float        # negative for buys (cash out), positive for sells
    fee_usd: float
    slippage_usd: float
    slippage_bps: float


def quote_reserve(liquidity_usd: float | None) -> float:
    return max((liquidity_usd or 0.0) / 2.0, 1.0)


def simulate_buy(usd: float, mid: float, liquidity_usd: float | None, dex: str | None) -> Fill:
    s = get_settings()
    fee = usd * fee_bps_for(dex) / 10_000 + s.network_fee_usd
    spend = max(usd - fee, 0.0)
    impact = spend / quote_reserve(liquidity_usd)
    slip = impact + s.latency_slippage_bps / 10_000
    fill_price = mid * (1 + slip)
    qty = spend / fill_price
    return Fill("buy", mid, fill_price, qty, qty * mid, -usd, fee, spend - qty * mid, slip * 10_000)


def simulate_sell(qty: float, mid: float, liquidity_usd: float | None, dex: str | None) -> Fill:
    s = get_settings()
    value = qty * mid
    impact = value / (quote_reserve(liquidity_usd) + value)
    slip = min(impact + s.latency_slippage_bps / 10_000, 0.99)
    fill_price = mid * (1 - slip)
    gross = qty * fill_price
    fee = gross * fee_bps_for(dex) / 10_000 + s.network_fee_usd
    return Fill("sell", mid, fill_price, qty, value, gross - fee, fee, value - gross, slip * 10_000)


def max_position_usd(equity: float, size_pct: float, liquidity_usd: float | None, cash: float) -> float:
    s = get_settings()
    by_equity = equity * size_pct / 100.0
    by_liquidity = (liquidity_usd or 0.0) * s.max_pct_of_liquidity
    return max(0.0, min(by_equity, by_liquidity, cash))


def round_trip_cost_pct(usd: float, liquidity_usd: float | None, dex: str | None) -> float:
    """Expected % lost to fees + slippage if price does not move at all."""
    if usd <= 0:
        return 0.0
    b = simulate_buy(usd, 1.0, liquidity_usd, dex)
    sl = simulate_sell(b.qty, 1.0, liquidity_usd, dex)
    return (1 - sl.cash_delta / usd) * 100


def reward_risk(take_profit_pct: float, stop_loss_pct: float, cost_pct: float) -> float:
    net_reward = take_profit_pct - cost_pct
    net_risk = stop_loss_pct + cost_pct
    return net_reward / net_risk if net_risk > 0 else 0.0
