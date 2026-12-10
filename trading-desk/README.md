# Memecoin AI Trading Desk: Claude-coordinated paper trading

A working, self-hosted desk where **Claude** coordinates a team of AI agents (Scout, Analyst, Sentinel,
Strategist and Risk Manager) that scan newly launched Solana meme coins (Pump.fun bonding curves and
PumpSwap pools), analyse them, argue about them and make **simulated** trades with virtual funds. Every
decision, disagreement and fill is stored and shown in a neon "command center" dashboard.

> **Simulation only.** There is no wallet, no private key, no transaction signing and no RPC submission
> anywhere in this codebase. Simulated results are not evidence of future profit, and nothing here is
> financial advice. Moving to real money would need new code, a separate review, and your explicit
> manual authorization. This build deliberately cannot do it.

## The team

| Agent | What it does | Output |
|---|---|---|
| **Claude** (coordinator) | Collects every report, weighs the Strategist's plan, the Risk Manager's limits, desk history, optimizer lessons and the market regime, and makes the final simulated buy/reject call in plain language | decision, size, explanation |
| **Scout AI** | Finds new launches and trending tokens; scores trading activity, unique buyers, volume acceleration, buy pressure, momentum, holder growth and community presence; checks whether attention looks organic (bots, wash trades, paid boosts) | popularity 0–100, organic score |
| **Analyst AI** | Chart structure (MA7/MA25, momentum, volatility, drawdown), liquidity and market cap, creator launch history (RugCheck), and how similar tokens the desk observed performed afterwards | research report, chart analysis, confidence |
| **Sentinel AI** | Rug flags, mint/freeze authority, honeypot, holder concentration, creator holdings, insider networks, thin or falling liquidity, serial launchers, wash trading, and **missing data counted as risk** | risk 0–100 with itemised flags |
| **Strategist AI** | Hard veto rules, reward/risk *after* fees and slippage, a written thesis and a trade plan (entry, size, stop, target, trailing stop, max hold). An independent Claude review can add a veto but never remove one | approve/reject, thesis, plan |
| **Risk Manager AI** | Enforces your saved limits before every buy (position size, exposure, open positions, cash reserve, trades per day, max risk score), shrinks or blocks orders, and **pauses the whole simulation** when the daily loss or max drawdown limit is hit | allowed size, exposure |
| **Execution Engine** | Simulated fills on the next fresh quote with AMM price impact, latency slippage and venue fees; stop-loss, take-profit, trailing and time stops | positions, trades, P&L |
| **Strategy Optimizer** | Tracks what really happened to every evaluated token, backtests strategies, writes lessons for Claude and **proposes** changes that you approve | lessons, proposals |

Pipeline for every candidate: Scout discovers → Analyst investigates → Sentinel scores risk → Strategist
plans and reviews → Risk Manager checks limits → Claude decides → Execution manages the position →
everything is recorded. Disagreements are shown, never hidden.

The central AI orb on the dashboard shows the desk's real phase, taken from the running loops:
**SCANNING** (discovery fetch in progress), **ANALYZING** (an evaluation is running), **EVALUATING**
(the Strategist/Claude step), **SIMULATING** (fills or open positions being managed), **IDLE**, **PAUSED**
or **EMERGENCY STOP**. It never animates when nothing is happening. Every line in the activity log
(`[SCOUT] …`, `[RISK MANAGER] …`) is a stored message written by the code that did the work.

### Pages

- **Dashboard**: simulated balance, total and daily P&L, win rate, trade count, active agents, market sentiment, max drawdown, the AI orb with PAUSE ALL / Start / Resume / E-Stop, equity curve, open positions, watchlist and trending tokens, the AI activity log terminal and agent cards.
- **Token Terminal** (`/scanner`, then click a token): every tracked token with sort and filter, and per token: price, market cap, volume, liquidity, holders, price change, candlestick chart with volume and MA7/MA25 on 1m/5m/15m/1h/4h/1d, your simulated entries and exits marked on the chart, AI analysis, Strategist thesis and plan, agent confidence, a watchlist star, and a **manual paper buy** form (also checked by the Risk Manager).
- **Watchlist**: tokens you starred or added by address. Saved in the database; the desk refreshes and evaluates them every scan.
- **AI Team Room**, **Decisions** (full case files), **Trade History** (entry, exit, size, P&L, reason, which agents approved, timestamps), **Strategy Lab**, **Control Center**, **Risk & Settings** (Risk Manager limits and chart preferences, saved and audit-logged), **Audit Log** (hash-chained).

### Live vs delayed vs simulated

Every market value carries a tag: **live** (fetched in the last 3 minutes), **delayed Xm** (older), **unavailable**
(the source failed, nothing is filled in), or **simulated** (balances, P&L and fills computed by the paper engine).
Candles come from GeckoTerminal; when it is unreachable the chart says so and shows only candles stored earlier.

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
- Default model: `claude-opus-5-5` for every agent (configurable with `CLAUDE_MODEL` for Claude/Strategist and
  `CLAUDE_ANALYST_MODEL` for the analysts and optimizer). Calls use structured outputs and the API's
  server-side refusal fallback.
- `CLAUDE_MAX_CALLS_PER_HOUR` (default 120) caps spend during overnight runs. A full evaluation uses up to five
  calls, and only tokens that pass a cheap quantitative pre-screen reach Claude.
- Without a key, or when the budget is used up, every agent falls back to its quantitative model and says
  so on its card and in the case file. The desk never pretends Claude ran when it didn't.

## Run it

Requirements: Python 3.11+, Node 20+. Postgres is optional (SQLite works for a single machine).

**Supabase**: set `DATABASE_URL=postgresql+asyncpg://postgres:<password>@<host>:5432/postgres` in `backend/.env`,
using the connection string from your Supabase project's database settings. The Python backend is the only
database client, so no Supabase keys ever reach the browser.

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

Open http://localhost:3000 and press **Start** under the orb (or in the Control Center). The first scan runs within
~90 seconds. Brand-new launches are put on a watchlist and evaluated once they are at least 5 minutes old and
liquid enough, so the first full evaluations typically appear a few minutes after starting.

With Docker (Postgres included):

```bash
cd trading-desk
cp backend/.env.example backend/.env   # add your key
docker compose up --build
```

Tests: `cd backend && pip install -r requirements-dev.txt && pytest` (17 tests: pipeline, controls, emergency stop, fills,
exits, backtests, audit tamper detection, Risk Manager limits, saved settings and manual orders; market data is
mocked in tests only).

## Overnight operation and restarts

The backend runs five loops: discovery (90s), evaluation pipeline (15s), position marking and exits (20s),
equity snapshots and the Risk Manager loss and drawdown checks (60s), and the optimizer (hourly). All state lives in the
database. After a restart the desk restores its saved mode (`RESUME_ON_RESTART=true`), cancels buy orders
that were approved before the restart (their quotes are stale), and marks interrupted evaluations as
cancelled. Run it under Docker `restart: unless-stopped`, systemd, or similar for unattended use.

## Controls and safety

- **Emergency stop** immediately bumps the control epoch, cancels the in-flight evaluation task, cancels every
  pending simulated action, and blocks fills. Every fill re-reads the desk mode inside the same database
  transaction that writes the fill, so a stop always wins over agent decisions. Leaving emergency stop
  requires START with an explicit acknowledgement.
- **Pause** stops all agents; buys approved before the pause are discarded rather than filled late.
- **PAUSE ALL** on the dashboard stops every automated activity at once.
- **Risk Manager limits** (Risk & Settings page; defaults: 3% per position, 30% exposure, 5 open positions, 20%
  cash reserve, 40 trades/day, risk score ≤ 60, 5% daily loss, 15% max drawdown). Hitting the daily loss or
  drawdown limit pauses the desk and sends a notification. Positions are also never more than 2% of a pool's liquidity.
- **Manual paper orders** are blocked during emergency stop and go through the same Risk Manager check.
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
    agents/       head_trader (Claude), trend (Scout), research (Analyst), risk (Sentinel), judge (Strategist),
                  risk_manager, execution, optimizer, llm wrapper
    settings_store.py  saved Risk Manager limits and display settings
    analytics/    features, execution maths, backtester, performance, market regime
    market/       GeckoTerminal, DexScreener, RugCheck, Fomo adapters + rate limiting and health
    controls.py   desk state machine (start/pause/resume/emergency stop)
    orchestrator.py  autonomous loops and the evaluation pipeline
    audit.py      hash-chained audit log
    main.py       REST API + WebSocket (/ws)
  frontend/       Next.js 16 App Router, Tailwind CSS v4, TradingView Lightweight Charts
```
