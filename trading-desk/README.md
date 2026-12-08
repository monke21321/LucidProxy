# Paper trading desk (BTC, daily)

A small, rule-based trading desk that **only paper-trades**. There is no exchange key,
no wallet and no live order code in this folder. It exists to find out, with fake money,
whether any strategy here is worth risking real money on.

## What the backtest found

Full table: [`reports/REPORT.md`](reports/REPORT.md). Settings were chosen on
Jun 2022 to May 2024, then tested on Jun 2024 to Dec 2026, data they never saw.
Costs are included (0.10% fee + 0.05% slippage per fill).

| Strategy | Return | Worst drawdown | Sharpe |
|---|---|---|---|
| Buy and hold BTC | -30.1% | -65.5% | -0.07 |
| Breakout (55-day high in, 10-day low out) | +23.4% | -27.0% | 0.53 |
| Mean reversion (buy dips in an uptrend) | +0.5% | -12.8% | 0.07 |
| Trend (10/200-day averages) | -18.0% | -31.1% | -0.12 |

Read this before getting excited:

- **Trend had the best backtest of all (Sharpe 1.58) and then lost 18% on new data.**
  That is what overfitting looks like, and it is why nothing goes live on a backtest.
- Breakout looks best, but it was picked *after* seeing these results, so its number is
  now optimistic too. Only the paper run that starts today is a clean test.
- The edge, where there is one, mostly comes from **sitting in cash during crashes**,
  not from clever entries. As of the 2026-12-07 close, every strategy is in cash.
- 2.5 years of one coin is a small sample. None of this is proof.

## Run it

```bash
pip install -r requirements.txt
python research.py                 # re-run the backtests, rewrite reports/REPORT.md
python paper_trade.py              # one paper run for every book (fetches Crypto.com candles)
python paper_trade.py --status     # how each paper book is doing
python -m pytest -q tests          # 14 checks: no look-ahead, no leverage, halts work, paper == backtest
```

Each book (breakout, trend, mean reversion, buy and hold) trades its own $10,000 paper
account. The strategies use daily candles, so the desk only needs to wake up **once a
day**, just after midnight UTC when the daily candle closes. It does not need a machine
running 24/7. A cron line on any always-on computer or a $5 server is enough:

```
5 0 * * *  cd /path/to/trading-desk && python3 paper_trade.py >> state/cron.log 2>&1
```

Running it more often is harmless: it acts once per candle and ignores repeats.

## Safety built in

| Guard | Where |
|---|---|
| Long-only, never more than 100% of equity (no leverage, no liquidation) | `desk/config.py`, `desk/risk.py` |
| Sizes down when the market is volatile (volatility targeting) | `desk/strategies.py` |
| 20% drawdown from peak, or an 8% loss in one run: sell everything and stop | `desk/risk.py` |
| A halted book stays halted until a human runs `--clear-halt` | `paper_trade.py` |
| Emergency stop: create a file named `STOP` here; every book sells and halts | `desk/risk.py` |
| Never trades on today's still-moving candle or on stale data | `desk/data.py`, `paper_trade.py` |

## The road to real money (not started)

Nothing below is built. Each step needs the owner's explicit go-ahead.

1. **At least 30 days of paper trading** where a book beats buy-and-hold and behaves
   like its backtest.
2. **A trade-only key, never a wallet.** On Hyperliquid that is an *API wallet*: it can
   place orders but **cannot withdraw or transfer funds** (see `examples/basic_agent.py` in
   `hyperliquid-python-sdk`). On an exchange, an API key with withdrawals off and an IP
   allowlist. A seed phrase or private key is never pasted into a chat or a file.
3. **Small money first**, an amount you can lose entirely, with the same limits.

## About the 20 repos

All of them were downloaded and looked at. What this desk actually uses:

- **quantstats**: tear sheets (`python research.py --tearsheet breakout`).
- **MIT-trader-skill**: its test fixtures held 5 years of Bitstamp daily BTC prices, which
  became `data/BTC_USD_1D.csv` after a cross-check against Crypto.com (within 0.05%).
- **hyperliquid-python-sdk**: reserved for step 2 above, because of its API wallets.

Why the rest are not wired in:

- **TradingAgents, ai-hedge-fund, Vibe-Trading, ai-trading-strategy-agents, FinRobot,
  dexter**: LLM agent frameworks that need paid model and data API keys for every
  decision. ai-hedge-fund's own README says it "is not intended for real trading". An
  LLM voting on each trade adds cost and randomness. Here the AI does research
  and reviews, and fixed, tested rules place the trades.
- **edgartools, ib_async**: stocks (SEC filings, Interactive Brokers), not a crypto wallet.
- **ta-lib-python**: needs a C library; the indicators here are a few lines of pandas.
- **machine-learning-for-trading, alphalens-reloaded, timesfm**: good for later
  research, heavy for a first desk.
- **TradingView indicators** (AI Agent Lens, Mathematical Indicator): run inside
  TradingView, not Python.
- **QuantConnect MCP**: needs a QuantConnect account.
- **FinRL-X**: no repo by that name exists; FinRL-Trading was downloaded instead.
