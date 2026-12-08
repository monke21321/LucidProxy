# Backtest report: BTC_USD, daily candles

Data: 2021-11-22 to 2026-12-07 (1842 days).  
Parameters chosen on 2022-06-10 to 2024-05-31; results below are from 2024-06-01 to 2026-12-07, which played no part in choosing them.  
Costs: 0.10% fee + 0.05% slippage on every fill. Long-only, never leveraged, starting with $10,000.

| Strategy | Return | Yearly | Sharpe | Worst drawdown | Trades | Time in market | Fees | Median Sharpe, all settings |
|---|---|---|---|---|---|---|---|---|
| buy_and_hold | -30.1% | -13.3% | -0.07 | -65.5% | 1 | 100% | $10 | -0.07 (of 1) |
| trend | -18.0% | -7.6% | -0.12 | -31.1% | 24 | 51% | $204 | -0.07 (of 18) |
| breakout | +23.4% | +8.7% | 0.53 | -27.0% | 33 | 27% | $216 | 0.27 (of 10) |
| mean_reversion | +0.5% | +0.2% | 0.07 | -12.8% | 45 | 8% | $376 | 0.25 (of 16) |

Chosen settings:

- **buy_and_hold**: `{}` (in-sample Sharpe 1.07)
- **trend**: `{'fast': 10, 'slow': 200, 'target_vol': 0.6}` (in-sample Sharpe 1.58)
- **breakout**: `{'entry': 55, 'exit': 10, 'target_vol': 0.4}` (in-sample Sharpe 1.05)
- **mean_reversion**: `{'rsi_len': 2, 'buy_below': 10, 'trend_len': 200, 'target_vol': 0.4}` (in-sample Sharpe 1.35)

Beat buy-and-hold on risk-adjusted return (Sharpe) out of sample: breakout, mean_reversion.
