# AI Trading Desk: multi-agent paper-trading command center

A working, self-hosted desk where Claude (the **Head Trader**) coordinates six specialist agents that scan
newly launched Solana tokens (Pump.fun bonding curves and PumpSwap pools), research them, score
their risk and popularity, argue about them, and make **simulated** trading decisions. Every decision,
disagreement and fill is stored and shown in a dark "command center" dashboard.

> **Paper trading only.** There is no wallet, no private key, no transaction signing and no RPC submission
> anywhere in this codebase. Simulated results are not evidence of future profit, and nothing here is
> financial advice. Moving to real money would need new code, a separate review, and your explicit
> manual authorization. This build deliberately cannot do it.

## What runs

| Agent | What it does | Output |
|---|---|---|
| **Head Trader (Claude)** | Collects every report, weighs the Judge's review, desk history, optimizer lessons and market regime, and makes the final simulated buy/reject call in plain language | decision, size, explanation |
| **Trend & Social Analyst** | Discovers tokens; scores trading activity, unique buyers, volume acceleration, buy pressure, momentum, holder growth and community presence; checks whether attention looks organic (bots, wash trades, paid DexScreener boosts) | popularity 0–100, organic score |
| **Research Analyst** | Token history, creator launch history (RugCheck), market and liquidity, and how *similar tokens the desk actually observed* performed afterwards | research report, confidence |
| **Risk Analyst** | Rug flags, mint/freeze authority, honeypot, holder concentration (pool wallets excluded), creator holdings, insider networks, thin liquidity, serial launchers, wash trading, sell pressure, and **missing data counted as risk** | risk 0–100 with itemised flags |
| **The Judge** | Hard veto rules (risk ceiling, liquidity floor, concentration, authorities, evidence, reward/risk *after* fees and slippage), then an independent Claude review that can add a veto but never remove one. Surfaces disagreements between agents | approve/reject, vetoes, challenges |
| **Execution Analyst** | Simulated fills on the next fresh quote, AMM price impact, latency slippage, venue fees, stop-loss, take-profit, trailing stop, time stop, liquidity-collapse exit | positions, trades, P&L |
| **Strategy Optimizer** | Records what really happened to every evaluated token (bought or rejected) from 1-minute candles, backtests strategies and parameter variants, writes lessons for the Head Trader, and **proposes** changes that you approve | lessons, proposals |

Pipeline for every candidate: Trend discovers → Research investigates → Risk evaluates → findings go to the
Head Trader → Judge reviews independently → Head Trader decides → Execution manages the position →
everything is recorded. Disagreements are shown, never hidden.

### Pages

- **Dashboard**: portfolio value, daily P&L, win rate, trade count, open positions, best strategy, market regime, portfolio risk, equity curve, live team feed, data-source health.
- **AI Team Room**: a card per agent (animated working state, current assignment, latest finding, score, Claude vs quant mode) and the full inter-agent conversation.
- **Market Scanner**: every tracked token with market cap, volume, liquidity, holders, popularity, risk and each agent's recommendation. Sort and filter. Click a token for live 1-minute price and its evaluations.
- **Decisions**: every case file: each agent's report, disagreements, the Judge's vetoes and challenges, the Head Trader's explanation, and what the price actually did 15m/60m/4h later.
- **Trade History**: every simulated entry and exit with fill vs mid price, slippage, fees, P&L, agent recommendations, Judge verdict and Claude's explanation.
- **Strategy Lab**: strategies, backtests on recorded candles, optimizer lessons, and proposals awaiting your approval.
- **Control Center**: START SIMULATION, PAUSE ALL AGENTS, RESUME, EMERGENCY STOP, RESET SIMULATED PORTFOLIO, pending actions, data-source and Claude status.
- **Audit Log**: append-only, SHA-256 hash-chained log of every control change, decision, order and fill, with a verify button.

Notifications (bell + toasts) fire for approved opportunities, rejected high-popularity opportunities, simulated
trades, major market moves, regime changes, system errors, strategy proposals and emergency stops.

## Market data (all real, all public)

| Source | Used for |
|---|---|
| [GeckoTerminal API](https://www.geckoterminal.com/dex-api) | new Solana pools, top Pump.fun and PumpSwap pools, pool stats (price, reserve, volume, buys/sells, unique buyers/sellers), token security info (holders, authorities, honeypot, developer holdings, bonding-curve progress), 1-minute OHLCV |
| [DexScreener API](https://docs.dexscreener.com/api/reference) | fast price quotes for fills and marks, socials, websites, paid boosts, latest token profiles |
| [RugCheck API](https://api.rugcheck.xyz/swagger/index.html) | top holders with insider flags, risk list, creator and creator's other tokens, LP locks, transfer fees, total holders |

If a source is down or rate-limited, its fields show as **n/a**, the dashboard shows the source as unavailable,
and the Risk Analyst treats the gap as risk. Nothing is filled in with made-up numbers. Social-media mention
counts are reported as *unavailable* because no social API is configured.

**About "Fomo":** I assumed you mean **Fomo (fomo.family)**, the Solana social trading app. It is not a token
launchpad and publishes no public API, so there is nothing to scan directly. Tokens people trade on Fomo are
ordinary Solana tokens (many of them Pump.fun launches), so the desk already covers them through the feeds
above. A Fomo adapter is included and shows as "not configured"; if you have an endpoint that returns
`[{"address": "<mint>"}]`, set `FOMO_API_URL` and those tokens are added to the scan.

## Claude

- Set `ANTHROPIC_API_KEY` in `backend/.env`. It is read by the Python backend only and never sent to the browser
  (the Next.js app proxies `/api/*` server-side and holds no secrets).
- Default model: `claude-opus-5-5` for every agent (configurable with `CLAUDE_MODEL` for Head Trader/Judge and
  `CLAUDE_ANALYST_MODEL` for the analysts and optimizer). Calls use structured outputs and the API's
  server-side refusal fallback.
- `CLAUDE_MAX_CALLS_PER_HOUR` (default 120) caps spend during overnight runs. A full evaluation uses up to five
  calls, and only tokens that pass a cheap quantitative pre-screen reach Claude.
- Without a key, or when the budget is used up, every agent falls back to its quantitative model and says
  so on its card and in the case file. The desk never pretends Claude ran when it didn't.

## Run it

Requirements: Python 3.11+, Node 20+. Postgres is optional (SQLite works for a single machine).

```bash
# backend
cd trading-desk/backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          # then add ANTHROPIC_API_KEY
uvicorn app.main:app --port 8000

# frontend (second terminal)
cd trading-desk/frontend
npm install
npm run dev                    # http://localhost:3000
```

Open http://localhost:3000, go to **Control Center**, press **START SIMULATION**. The first scan runs within
~90 seconds. Brand-new launches are put on a watchlist and evaluated once they are at least 5 minutes old and
liquid enough, so the first full evaluations typically appear a few minutes after starting.

With Docker (Postgres included):

```bash
cd trading-desk
cp backend/.env.example backend/.env   # add your key
docker compose up --build
```

Tests: `cd backend && pip install -r requirements-dev.txt && pytest` (pipeline, controls, emergency stop, fills,
exits, backtests, audit tamper detection; market data is mocked in tests only).

## Overnight operation and restarts

The backend runs five loops: discovery (90s), evaluation pipeline (15s), position marking and exits (20s),
equity snapshots and the daily-loss circuit breaker (60s), and the optimizer (hourly). All state lives in the
database. After a restart the desk restores its saved mode (`RESUME_ON_RESTART=true`), cancels buy orders
that were approved before the restart (their quotes are stale), and marks interrupted evaluations as
cancelled. Run it under Docker `restart: unless-stopped`, systemd, or similar for unattended use.

## Controls and safety

- **Emergency stop** immediately bumps the control epoch, cancels the in-flight evaluation task, cancels every
  pending simulated action, and blocks fills. Every fill re-reads the desk mode inside the same database
  transaction that writes the fill, so a stop always wins over agent decisions. Leaving emergency stop
  requires START with an explicit acknowledgement.
- **Pause** stops all agents; buys approved before the pause are discarded rather than filled late.
- **Daily loss limit** (strategy parameter, default 5%) automatically pauses the desk.
- **Position limits**: max open positions, max exposure, position size as % of equity, and never more than 2%
  of a pool's liquidity.
- **Operator token**: set `DESK_ADMIN_TOKEN` to require an `x-desk-token` header on every control, strategy and
  close request (enter it once in the Control Center).
- **Strategy changes** need operator approval. The optimizer can only propose.

## Realism assumptions (tune in `.env`)

- Fees: 1.25% per trade on Pump.fun bonding curves, 0.30% on AMMs, plus $0.05 network/priority fee per trade.
  These are assumptions; check current venue fees.
- Price impact: constant-product approximation against half the reported pool liquidity.
- Latency: fills happen on the next quote fetched after approval, plus 50 bps of extra adverse slippage.
- Backtests assume a stop fills first when a candle touches both stop and target.

The desk reports profit factor, expectancy, max drawdown, Sharpe/Sortino per trade and the share of positive
days alongside win rate. The optimizer ranks strategies by return minus drawdown plus Sortino, not by win rate.
Small samples are flagged; treat early numbers as noise.

## Layout

```
trading-desk/
  backend/app/
    agents/       head_trader, trend, research, risk, judge, execution, optimizer, llm wrapper
    analytics/    features, execution maths, backtester, performance, market regime
    market/       GeckoTerminal, DexScreener, RugCheck, Fomo adapters + rate limiting and health
    controls.py   desk state machine (start/pause/resume/emergency stop)
    orchestrator.py  autonomous loops and the evaluation pipeline
    audit.py      hash-chained audit log
    main.py       REST API + WebSocket (/ws)
  frontend/       Next.js 16 App Router dashboard
```
