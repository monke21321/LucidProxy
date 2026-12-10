import logging
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone

from fastapi import Depends, FastAPI, Header, HTTPException, Query, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy import desc, func, select, update

from . import audit, db
from . import settings_store
from .agents import execution, optimizer
from .agents.base import AGENTS, agent_dict, ensure_agents, message_dict, say, set_all
from .agents.llm import get_llm
from .analytics.backtest import run_backtest
from .analytics.performance import consistency, json_safe, trade_metrics
from .config import get_settings
from .controls import EMERGENCY, RUNNING, ControlError, controls
from .events import bus
from .market import http as market_http
from .market import sources
from .market.http import SourceUnavailable
from .notify import notify
from .orchestrator import desk, recover_after_restart
from .strategies import DEFAULT_PARAMS, active_strategy, params_of, seed

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
S = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    db.init_engine()
    await db.create_all()
    await seed()
    async with db.session() as s:
        if await s.get(db.Portfolio, 1) is None:
            s.add(db.Portfolio(id=1, starting_cash=S.starting_cash_usd, cash=S.starting_cash_usd))
            await s.commit()
    await controls.load()
    await ensure_agents(get_llm().enabled)
    await recover_after_restart()
    if not S.resume_on_restart and controls.mode == RUNNING:
        await controls.pause("system", "restarted with RESUME_ON_RESTART=false")
    await audit.record("system", "desk.boot", {"mode": controls.mode, "claude": get_llm().enabled,
                                               "paper_only": True})
    if controls.mode != RUNNING:
        await set_all(controls.mode.lower(), assignment=f"Desk {controls.mode.replace('_', ' ').lower()}")
    desk.start()
    yield
    await desk.stop()
    await market_http.close()
    await db.dispose()


app = FastAPI(title="AI Trading Desk (paper trading only)", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=[o.strip() for o in S.cors_origins.split(",")],
                   allow_methods=["*"], allow_headers=["*"])


def require_operator(x_desk_token: str | None = Header(default=None)) -> str:
    if S.desk_admin_token and x_desk_token != S.desk_admin_token:
        raise HTTPException(401, "operator token required (x-desk-token header)")
    return "operator"


def iso(dt):
    if dt is None:
        return None
    return dt.replace(tzinfo=timezone.utc).isoformat() if dt.tzinfo is None else dt.isoformat()


# ---------------- overview ----------------
@app.get("/api/health")
async def health():
    return {"ok": True, "mode": controls.mode, "paper_trading_only": True}


async def performance_block(s) -> dict:
    pf = await s.get(db.Portfolio, 1)
    closed = (await s.execute(select(db.Position).where(db.Position.status == "closed")
                              .order_by(db.Position.closed_at))).scalars().all()
    m = trade_metrics([p.pnl_usd or 0 for p in closed], [p.pnl_pct or 0 for p in closed], pf.starting_cash)
    eq = [e.equity for e in (await s.execute(select(db.EquitySnapshot).where(db.EquitySnapshot.ts >= pf.reset_at)
                                              .order_by(db.EquitySnapshot.ts))).scalars()]
    from .analytics.performance import max_drawdown
    m["equity_max_drawdown_pct"] = max_drawdown(eq) if eq else 0.0
    m["consistency"] = consistency([(p.closed_at, p.pnl_usd or 0) for p in closed if p.closed_at])
    strategies = {st.id: st.name for st in (await s.execute(select(db.Strategy))).scalars()}
    by_strat = {}
    for sid in {p.strategy_id for p in closed}:
        ps = [p for p in closed if p.strategy_id == sid]
        by_strat[strategies.get(sid, f"#{sid}")] = trade_metrics([p.pnl_usd or 0 for p in ps], [p.pnl_pct or 0 for p in ps], pf.starting_cash)
    m["by_strategy"] = by_strat
    return json_safe(m)


def p_total(snap: dict) -> dict:
    v = snap["equity"] - snap["starting_cash"]
    return {"usd": v, "pct": v / snap["starting_cash"] * 100 if snap["starting_cash"] else None}


@app.get("/api/dashboard")
async def dashboard():
    async with db.session() as s:
        snap = await execution.portfolio_snapshot(s)
        perf = await performance_block(s)
        day_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
        first = (await s.execute(select(db.EquitySnapshot).where(db.EquitySnapshot.ts >= day_start)
                                 .order_by(db.EquitySnapshot.ts).limit(1))).scalars().first()
        opens = (await s.execute(select(db.Position).where(db.Position.status == "open"))).scalars().all()
        ev_ids = [p.evaluation_id for p in opens if p.evaluation_id]
        evs = {e.id: e for e in (await s.execute(select(db.Evaluation).where(db.Evaluation.id.in_(ev_ids)))).scalars()} if ev_ids else {}
        st = await active_strategy()
        total_evals = (await s.execute(select(func.count()).select_from(db.Evaluation))).scalar_one()
        tracked = (await s.execute(select(func.count()).select_from(db.Token))).scalar_one()
    daily_pnl = snap["equity"] - first.equity if first else None
    exposure = sum(p.cost_usd for p in opens)
    w_risk = (sum((evs[p.evaluation_id].risk_score or 0) * p.cost_usd for p in opens if p.evaluation_id in evs) / exposure) if exposure and evs else None
    best = None
    for name, m in (perf.get("by_strategy") or {}).items():
        if m["trades"] and (best is None or m["net_pnl"] > best["net_pnl"]):
            best = {"name": name, **m}
    risk_label = "NONE" if not opens else ("HIGH" if (w_risk or 0) > 50 or exposure / snap["equity"] > 0.25 else
                                           "MEDIUM" if (w_risk or 0) > 30 or exposure / snap["equity"] > 0.1 else "LOW")
    return json_safe({
        "mode": controls.mode, "paper_trading_only": True,
        "portfolio": snap, "daily_pnl": daily_pnl,
        "daily_pnl_pct": (daily_pnl / first.equity * 100) if first and first.equity else None,
        "performance": perf, "active_positions": len(opens),
        "portfolio_risk": {"label": risk_label, "weighted_risk_score": w_risk, "exposure_usd": exposure,
                           "exposure_pct": exposure / snap["equity"] * 100 if snap["equity"] else 0},
        "best_strategy": best, "active_strategy": {"id": st.id, "name": st.name},
        "market_regime": desk.regime, "claude": get_llm().status(), "phase": desk.current_phase(),
        "total_pnl": p_total(snap),
        "sources": [x.status.as_dict() for x in sources.ALL_SOURCES],
        "counts": {"evaluations": total_evals, "tokens_tracked": tracked},
        "last_discovery": desk.last_discovery,
    })


@app.get("/api/performance")
async def performance():
    async with db.session() as s:
        return await performance_block(s)


@app.get("/api/equity")
async def equity(hours: int = 48):
    since = db.utcnow() - timedelta(hours=hours)
    async with db.session() as s:
        rows = (await s.execute(select(db.EquitySnapshot).where(db.EquitySnapshot.ts >= since)
                                .order_by(db.EquitySnapshot.ts))).scalars().all()
    step = max(1, len(rows) // 500)
    return [{"ts": iso(r.ts), "equity": r.equity, "cash": r.cash, "positions_value": r.positions_value} for r in rows[::step]]


# ---------------- agents ----------------
@app.get("/api/agents")
async def agents():
    async with db.session() as s:
        rows = (await s.execute(select(db.AgentState))).scalars().all()
    order = list(AGENTS)
    return sorted([agent_dict(a) for a in rows], key=lambda a: order.index(a["name"]) if a["name"] in order else 99)


@app.get("/api/messages")
async def messages(limit: int = 100, before: int | None = None, evaluation_id: int | None = None):
    q = select(db.AgentMessage).order_by(desc(db.AgentMessage.id)).limit(min(limit, 500))
    if before:
        q = q.where(db.AgentMessage.id < before)
    if evaluation_id:
        q = q.where(db.AgentMessage.evaluation_id == evaluation_id)
    async with db.session() as s:
        return [message_dict(m) for m in (await s.execute(q)).scalars()]


# ---------------- scanner ----------------
SORTABLE = {"market_cap": db.Token.market_cap_usd, "volume": db.Token.volume_h1, "liquidity": db.Token.liquidity_usd,
            "holders": db.Token.holders, "popularity": db.Token.popularity_score, "risk": db.Token.risk_score,
            "first_seen": db.Token.first_seen, "age": db.Token.pool_created_at}


@app.get("/api/tokens")
async def tokens(sort: str = "first_seen", order: str = "desc", status: str | None = None, q: str | None = None,
                 min_liquidity: float | None = None, max_risk: float | None = None, min_popularity: float | None = None,
                 evaluated_only: bool = False, limit: int = Query(200, le=1000)):
    col = SORTABLE.get(sort, db.Token.first_seen)
    stmt = select(db.Token).order_by(col.desc().nullslast() if order == "desc" else col.asc().nullslast()).limit(limit)
    if status:
        stmt = stmt.where(db.Token.status == status)
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(func.lower(db.Token.symbol).like(like) | func.lower(db.Token.name).like(like) | (db.Token.address == q))
    if min_liquidity is not None:
        stmt = stmt.where(db.Token.liquidity_usd >= min_liquidity)
    if max_risk is not None:
        stmt = stmt.where(db.Token.risk_score <= max_risk)
    if min_popularity is not None:
        stmt = stmt.where(db.Token.popularity_score >= min_popularity)
    if evaluated_only:
        stmt = stmt.where(db.Token.last_evaluation_id.is_not(None))
    async with db.session() as s:
        rows = (await s.execute(stmt)).scalars().all()
    return [token_dict(t) for t in rows]


def token_dict(t: db.Token) -> dict:
    return {"address": t.address, "symbol": t.symbol, "name": t.name, "platform": t.platform, "dex": t.dex,
            "pool_address": t.pool_address, "pool_created_at": iso(t.pool_created_at), "first_seen": iso(t.first_seen),
            "last_updated": iso(t.last_updated), "price_usd": t.price_usd, "market_cap_usd": t.market_cap_usd,
            "liquidity_usd": t.liquidity_usd, "volume_h1": t.volume_h1, "volume_h24": t.volume_h24, "holders": t.holders,
            "popularity_score": t.popularity_score, "risk_score": t.risk_score, "status": t.status,
            "recommendations": t.recommendations, "last_evaluation_id": t.last_evaluation_id, "market": t.market,
            "creator": t.creator, "evaluations_count": t.evaluations_count}


def eval_dict(e: db.Evaluation, full: bool = True) -> dict:
    d = {"id": e.id, "ts": iso(e.ts), "token_address": e.token_address, "symbol": e.symbol, "decision": e.decision,
         "popularity_score": e.popularity_score, "risk_score": e.risk_score, "price_at_eval": e.price_at_eval,
         "strategy_id": e.strategy_id, "disagreements": e.disagreements, "outcome": e.outcome,
         "judge_verdict": (e.judge or {}).get("verdict"), "judge_vetoes": (e.judge or {}).get("vetoes"),
         "head_trader_explanation": (e.head_trader or {}).get("explanation")}
    if full:
        d.update(features=e.features, trend=e.trend, research=e.research, risk=e.risk, judge=e.judge,
                 head_trader=e.head_trader)
    return d


@app.get("/api/tokens/{address}")
async def token_detail(address: str):
    async with db.session() as s:
        t = await s.get(db.Token, address)
        if not t:
            raise HTTPException(404)
        evs = (await s.execute(select(db.Evaluation).where(db.Evaluation.token_address == address)
                               .order_by(desc(db.Evaluation.id)))).scalars().all()
        snaps = (await s.execute(select(db.TokenSnapshot).where(db.TokenSnapshot.token_address == address)
                                 .order_by(db.TokenSnapshot.ts))).scalars().all()
    return {"token": token_dict(t), "evaluations": [eval_dict(e) for e in evs],
            "snapshots": [{"ts": iso(x.ts), "price_usd": x.price_usd, "liquidity_usd": x.liquidity_usd,
                           "market_cap_usd": x.market_cap_usd, "holders": x.holders} for x in snaps[-500:]]}


@app.get("/api/candles/{pool}")
async def candles(pool: str, tf: str = "1m", limit: int = 300):
    if tf not in sources.TIMEFRAMES:
        raise HTTPException(400, f"timeframe must be one of {list(sources.TIMEFRAMES)}")
    limit = max(10, min(limit, 1000))
    try:
        rows = await sources.gt_ohlcv(pool, tf, limit)
        if tf == "1m":
            await optimizer.store_candles(pool, rows)
        age = (datetime.now(timezone.utc).timestamp() - rows[-1][0]) if rows else None
        return {"source": "geckoterminal", "live": True, "tf": tf, "last_candle_age_seconds": age, "candles": rows}
    except SourceUnavailable as e:
        if tf != "1m":
            return {"source": "none", "live": False, "tf": tf, "error": str(e), "candles": []}
        now = int(datetime.now(timezone.utc).timestamp())
        rows = await optimizer.load_candles(pool, now - limit * 60, now)
        return {"source": "stored", "live": False, "tf": tf, "error": str(e), "candles": rows}


# ---------------- status / watchlist / trending / manual orders / settings ----------------
@app.get("/api/status")
async def status():
    async with db.session() as s:
        agents_ = (await s.execute(select(db.AgentState))).scalars().all()
    working = [a.name for a in agents_ if a.status == "working"]
    return {"mode": controls.mode, "phase": desk.current_phase(), "working_agents": working,
            "active_agents": len(agents_) if controls.mode == RUNNING else 0, "total_agents": len(agents_),
            "market_regime": desk.regime, "claude": get_llm().enabled}


def data_age(t: db.Token) -> float | None:
    if not t.last_updated:
        return None
    lu = t.last_updated if t.last_updated.tzinfo else t.last_updated.replace(tzinfo=timezone.utc)
    return (datetime.now(timezone.utc) - lu).total_seconds()


@app.get("/api/trending")
async def trending(limit: int = 15):
    since = db.utcnow() - timedelta(minutes=20)
    async with db.session() as s:
        rows = (await s.execute(select(db.Token).where(db.Token.last_updated >= since, db.Token.volume_h1.is_not(None))
                                .order_by(db.Token.volume_h1.desc()).limit(min(limit, 50)))).scalars().all()
        starred = {w for (w,) in (await s.execute(select(db.WatchlistItem.token_address))).all()}
    return [{**token_dict(t), "data_age_seconds": data_age(t), "watched": t.address in starred} for t in rows]


@app.get("/api/watchlist")
async def watchlist():
    async with db.session() as s:
        rows = (await s.execute(select(db.Token, db.WatchlistItem).join(
            db.WatchlistItem, db.WatchlistItem.token_address == db.Token.address)
            .order_by(db.WatchlistItem.added_at.desc()))).all()
    return [{**token_dict(t), "data_age_seconds": data_age(t), "added_at": iso(w.added_at), "watched": True} for t, w in rows]


class WatchReq(BaseModel):
    address: str


@app.post("/api/watchlist")
async def watch_add(req: WatchReq):
    addr = req.address.strip()
    if not (32 <= len(addr) <= 44) or not addr.isalnum():
        raise HTTPException(400, "That does not look like a Solana token address")
    async with db.session() as s:
        tok = await s.get(db.Token, addr)
    if tok is None:
        try:
            pair = (await sources.ds_tokens([addr])).get(addr)
        except SourceUnavailable as e:
            raise HTTPException(503, f"Could not look the token up: {e}")
        if not pair:
            raise HTTPException(404, "Token not found on DexScreener")
        async with db.session() as s:
            now = db.utcnow()
            s.add(db.Token(address=addr, symbol=pair.get("symbol"), name=pair.get("name"), pool_address=pair.get("pool_address"),
                           dex=pair.get("dex"), platform=sources.platform_for_dex(pair.get("dex")), discovered_via="watchlist",
                           price_usd=pair.get("price_usd"), market_cap_usd=pair.get("market_cap_usd"),
                           liquidity_usd=pair.get("liquidity_usd"), volume_h1=(pair.get("volume") or {}).get("h1"),
                           volume_h24=(pair.get("volume") or {}).get("h24"), first_seen=now, last_updated=now,
                           status="discovered", evaluations_count=0))
            await s.commit()
    async with db.session() as s:
        if await s.get(db.WatchlistItem, addr) is None:
            s.add(db.WatchlistItem(token_address=addr))
            await s.commit()
    await audit.record("operator", "watchlist.add", {"token": addr})
    return {"ok": True}


@app.delete("/api/watchlist/{address}")
async def watch_remove(address: str):
    async with db.session() as s:
        w = await s.get(db.WatchlistItem, address)
        if w:
            await s.delete(w)
            await s.commit()
    await audit.record("operator", "watchlist.remove", {"token": address})
    return {"ok": True}


class OrderReq(BaseModel):
    token_address: str
    usd: float


@app.post("/api/orders")
async def place_order(req: OrderReq, actor: str = Depends(require_operator)):
    """Manual PAPER buy. Selling is done by closing the position."""
    if not 1 <= req.usd <= 1_000_000:
        raise HTTPException(400, "Order size must be between $1 and $1,000,000 of virtual funds")
    st = await active_strategy()
    res = await execution.manual_buy(req.token_address, req.usd, params_of(st), actor)
    if not res["ok"]:
        raise HTTPException(409, res.get("error") or res.get("note") or "order not filled")
    return res


@app.get("/api/settings/{key}")
async def get_setting(key: str):
    if key not in settings_store.DEFAULTS:
        raise HTTPException(404)
    return {"key": key, "value": await settings_store.get(key), "defaults": settings_store.DEFAULTS[key],
            "bounds": settings_store.BOUNDS if key == "risk_limits" else {}}


@app.put("/api/settings/{key}")
async def put_setting(key: str, body: dict, actor: str = Depends(require_operator)):
    if key not in settings_store.DEFAULTS:
        raise HTTPException(404)
    try:
        return {"key": key, "value": await settings_store.put(key, body, actor)}
    except ValueError as e:
        raise HTTPException(400, str(e))


@app.get("/api/evaluations")
async def evaluations(decision: str | None = None, limit: int = 100):
    q = select(db.Evaluation).order_by(desc(db.Evaluation.id)).limit(min(limit, 500))
    if decision:
        q = q.where(db.Evaluation.decision == decision)
    async with db.session() as s:
        return [eval_dict(e, full=False) for e in (await s.execute(q)).scalars()]


@app.get("/api/evaluations/{eid}")
async def evaluation(eid: int):
    async with db.session() as s:
        e = await s.get(db.Evaluation, eid)
        if not e:
            raise HTTPException(404)
        msgs = (await s.execute(select(db.AgentMessage).where(db.AgentMessage.evaluation_id == eid)
                                .order_by(db.AgentMessage.id))).scalars().all()
    return {**eval_dict(e), "conversation": [message_dict(m) for m in msgs]}


# ---------------- positions / trades ----------------
def position_dict(p: db.Position, e: db.Evaluation | None, trades: list[db.Trade]) -> dict:
    price = p.last_price or p.entry_mid
    upnl = None
    if p.status == "open":
        from .analytics.execution_math import simulate_sell
        upnl = simulate_sell(p.qty, price, p.last_liquidity, p.dex).cash_delta - p.cost_usd
    return {"id": p.id, "token_address": p.token_address, "symbol": p.symbol, "pool_address": p.pool_address,
            "status": p.status, "opened_at": iso(p.opened_at), "closed_at": iso(p.closed_at), "qty": p.qty,
            "entry_price": p.entry_price, "entry_mid": p.entry_mid, "cost_usd": p.cost_usd, "last_price": p.last_price,
            "last_marked": iso(p.last_marked), "stop_loss": p.stop_loss, "take_profit": p.take_profit,
            "trailing_pct": p.trailing_pct, "peak_price": p.peak_price, "exit_price": p.exit_price,
            "proceeds_usd": p.proceeds_usd, "pnl_usd": p.pnl_usd, "pnl_pct": p.pnl_pct, "exit_reason": p.exit_reason,
            "unrealized_pnl_usd": upnl, "max_adverse_pct": p.max_adverse_pct, "strategy_id": p.strategy_id,
            "mark_value_usd": p.qty * price if p.status == "open" else None,
            "trades": [{"id": t.id, "ts": iso(t.ts), "side": t.side, "mid_price": t.mid_price, "fill_price": t.fill_price,
                        "qty": t.qty, "notional_usd": t.notional_usd, "fee_usd": t.fee_usd, "slippage_usd": t.slippage_usd,
                        "slippage_bps": t.slippage_bps, "reason": t.reason} for t in trades],
            "evaluation": eval_dict(e, full=False) if e else None,
            "manual": any((t.reason or "") == "manual paper order" for t in trades),
            "approvals": approvals(e),
            "recommendations": {"trend": (e.trend or {}).get("stance"), "research": (e.research or {}).get("stance"),
                                "risk": (e.risk or {}).get("stance")} if e else None}


def approvals(e: db.Evaluation | None) -> list[dict]:
    if e is None:
        return []
    ht = e.head_trader or {}
    rm = ht.get("risk_manager") or {}
    return [
        {"agent": "Scout", "approved": (e.trend or {}).get("stance") == "pursue", "view": (e.trend or {}).get("stance")},
        {"agent": "Analyst", "approved": (e.research or {}).get("stance") == "pursue", "view": (e.research or {}).get("stance")},
        {"agent": "Sentinel", "approved": (e.risk or {}).get("stance") == "pursue", "view": (e.risk or {}).get("stance")},
        {"agent": "Strategist", "approved": (e.judge or {}).get("verdict") == "approve", "view": (e.judge or {}).get("verdict")},
        {"agent": "Risk Manager", "approved": bool(rm.get("passed")), "view": "pass" if rm.get("passed") else (rm.get("reason") or "n/a")},
        {"agent": "Claude", "approved": e.decision == "buy", "view": e.decision},
    ]


@app.get("/api/positions")
async def positions(status: str | None = None, token: str | None = None, limit: int = 200):
    q = select(db.Position).order_by(desc(db.Position.id)).limit(min(limit, 1000))
    if token:
        q = q.where(db.Position.token_address == token)
    if status:
        q = q.where(db.Position.status == status)
    async with db.session() as s:
        ps = (await s.execute(q)).scalars().all()
        ids = [p.id for p in ps]
        trades = (await s.execute(select(db.Trade).where(db.Trade.position_id.in_(ids)).order_by(db.Trade.id))).scalars().all() if ids else []
        ev_ids = [p.evaluation_id for p in ps if p.evaluation_id]
        evs = {e.id: e for e in (await s.execute(select(db.Evaluation).where(db.Evaluation.id.in_(ev_ids)))).scalars()} if ev_ids else {}
    by_pos: dict[int, list] = {}
    for t in trades:
        by_pos.setdefault(t.position_id, []).append(t)
    return [position_dict(p, evs.get(p.evaluation_id), by_pos.get(p.id, [])) for p in ps]


@app.post("/api/positions/{pid}/close")
async def close_position(pid: int, actor: str = Depends(require_operator)):
    res = await execution.close_position_manual(pid, actor)
    if not res["ok"]:
        raise HTTPException(400, res["error"])
    return res


@app.get("/api/pending")
async def pending():
    async with db.session() as s:
        rows = (await s.execute(select(db.PendingAction).order_by(desc(db.PendingAction.id)).limit(100))).scalars().all()
    return [{"id": r.id, "ts": iso(r.ts), "kind": r.kind, "token_address": r.token_address, "status": r.status,
             "symbol": (r.payload or {}).get("symbol"), "usd": (r.payload or {}).get("usd"), "note": r.note,
             "resolved_at": iso(r.resolved_at)} for r in rows]


# ---------------- strategies / optimizer ----------------
@app.get("/api/strategies")
async def strategies():
    async with db.session() as s:
        rows = (await s.execute(select(db.Strategy).order_by(db.Strategy.id))).scalars().all()
        props = (await s.execute(select(db.StrategyProposal).order_by(desc(db.StrategyProposal.id)).limit(50))).scalars().all()
    return {"strategies": [{"id": r.id, "name": r.name, "description": r.description, "params": r.params,
                            "active": r.active, "created_by": r.created_by, "created_at": iso(r.created_at)} for r in rows],
            "proposals": [{"id": p.id, "ts": iso(p.ts), "name": p.name, "params": p.params, "rationale": p.rationale,
                           "backtest": p.backtest, "status": p.status, "base_strategy_id": p.base_strategy_id} for p in props],
            "defaults": DEFAULT_PARAMS}


@app.post("/api/strategies/{sid}/activate")
async def activate_strategy(sid: int, actor: str = Depends(require_operator)):
    async with db.session() as s:
        st = await s.get(db.Strategy, sid)
        if not st:
            raise HTTPException(404)
        await s.execute(update(db.Strategy).values(active=False))
        st.active = True
        await s.commit()
    await audit.record(actor, "strategy.activated", {"strategy": sid, "name": st.name, "params": st.params})
    await notify("strategy", f"Active strategy: {st.name}", "Changed by operator.", "info")
    return {"ok": True}


@app.post("/api/proposals/{pid}/{action}")
async def decide_proposal(pid: int, action: str, actor: str = Depends(require_operator)):
    if action not in ("approve", "reject"):
        raise HTTPException(400)
    async with db.session() as s:
        p = await s.get(db.StrategyProposal, pid)
        if not p or p.status != "pending":
            raise HTTPException(400, "proposal not pending")
        p.status, p.decided_at = ("approved" if action == "approve" else "rejected"), db.utcnow()
        new_id = None
        if action == "approve":
            await s.execute(update(db.Strategy).values(active=False))
            st = db.Strategy(name=p.name, description=p.rationale[:500], params=p.params, active=True, created_by="optimizer+operator")
            s.add(st)
            await s.flush()
            new_id = st.id
        await s.commit()
    await audit.record(actor, f"strategy.proposal_{action}d", {"proposal": pid, "new_strategy": new_id})
    await say("head_trader", f"Operator {action}d the optimizer's strategy proposal #{pid}.", "system")
    return {"ok": True, "strategy_id": new_id}


@app.post("/api/optimizer/run")
async def run_optimizer(actor: str = Depends(require_operator)):
    st = await active_strategy()
    return json_safe(await optimizer.run_cycle(st))


@app.get("/api/optimizer/lessons")
async def lessons():
    return json_safe(optimizer.LESSONS)


class BacktestReq(BaseModel):
    strategy_id: int | None = None
    params: dict | None = None


@app.post("/api/backtest")
async def backtest(req: BacktestReq):
    params = req.params
    if params is None:
        async with db.session() as s:
            st = await s.get(db.Strategy, req.strategy_id) if req.strategy_id else await active_strategy()
            if not st:
                raise HTTPException(404)
            params = st.params
    params = {**DEFAULT_PARAMS, **params}
    cases = await optimizer.build_cases()
    r = run_backtest(cases, params)
    r["trades"] = r["trades"][-200:]
    r["note"] = ("Backtest replays real 1-minute candles recorded for tokens the desk evaluated. "
                 "With few recorded cases the result is not statistically meaningful.")
    return json_safe(r)


# ---------------- notifications / audit / sources ----------------
@app.get("/api/notifications")
async def notifications(limit: int = 100, unread_only: bool = False):
    q = select(db.Notification).order_by(desc(db.Notification.id)).limit(min(limit, 500))
    if unread_only:
        q = q.where(db.Notification.read.is_(False))
    async with db.session() as s:
        rows = (await s.execute(q)).scalars().all()
        unread = (await s.execute(select(func.count()).select_from(db.Notification).where(db.Notification.read.is_(False)))).scalar_one()
    return {"unread": unread, "items": [{"id": n.id, "ts": iso(n.ts), "kind": n.kind, "severity": n.severity,
                                         "title": n.title, "body": n.body, "read": n.read} for n in rows]}


@app.post("/api/notifications/read")
async def mark_read():
    async with db.session() as s:
        await s.execute(update(db.Notification).values(read=True))
        await s.commit()
    return {"ok": True}


@app.get("/api/audit")
async def audit_log(limit: int = 200, action: str | None = None):
    q = select(db.AuditLog).order_by(desc(db.AuditLog.id)).limit(min(limit, 1000))
    if action:
        q = q.where(db.AuditLog.action.like(f"{action}%"))
    async with db.session() as s:
        rows = (await s.execute(q)).scalars().all()
    return [{"id": r.id, "ts": iso(r.ts), "actor": r.actor, "action": r.action, "details": r.details, "hash": r.hash}
            for r in rows]


@app.get("/api/audit/verify")
async def audit_verify():
    return await audit.verify()


@app.get("/api/sources")
async def source_status():
    return {"sources": [x.status.as_dict() for x in sources.ALL_SOURCES], "claude": get_llm().status()}


# ---------------- controls ----------------
@app.get("/api/control")
async def control_state():
    async with db.session() as s:
        st = await s.get(db.SystemState, 1)
        pend = (await s.execute(select(func.count()).select_from(db.PendingAction).where(db.PendingAction.status == "pending"))).scalar_one()
    return {"mode": controls.mode, "reason": st.reason if st else None, "updated_at": iso(st.updated_at) if st else None,
            "pending_actions": pend, "paper_trading_only": True, "live_trading_authorized": False,
            "live_trading_note": "This build has no real-money execution path. Moving to live trading would require new code, "
                                 "a separate review, and explicit manual authorization."}


class StartReq(BaseModel):
    acknowledge_emergency: bool = False


class ReasonReq(BaseModel):
    reason: str | None = None


class ResetReq(BaseModel):
    confirm: str
    starting_cash: float | None = None


def _ctl(fn):
    async def run(*a, **k):
        try:
            return await fn(*a, **k)
        except ControlError as e:
            raise HTTPException(409, str(e))
    return run


@app.post("/api/control/start")
async def ctl_start(req: StartReq = StartReq(), actor: str = Depends(require_operator)):
    return {"mode": await _ctl(controls.start)(actor, req.acknowledge_emergency)}


@app.post("/api/control/pause")
async def ctl_pause(req: ReasonReq = ReasonReq(), actor: str = Depends(require_operator)):
    return {"mode": await controls.pause(actor, req.reason or "operator pause")}


@app.post("/api/control/resume")
async def ctl_resume(actor: str = Depends(require_operator)):
    return {"mode": await _ctl(controls.resume)(actor)}


@app.post("/api/control/emergency-stop")
async def ctl_emergency(req: ReasonReq = ReasonReq(), actor: str = Depends(require_operator)):
    return await controls.emergency_stop(actor, req.reason or "operator emergency stop")


@app.post("/api/control/reset-portfolio")
async def ctl_reset(req: ResetReq, actor: str = Depends(require_operator)):
    if req.confirm != "RESET":
        raise HTTPException(400, 'send {"confirm": "RESET"}')
    if controls.mode == RUNNING:
        raise HTTPException(409, "Pause or stop the desk before resetting the simulated portfolio")
    cash = req.starting_cash or S.starting_cash_usd
    async with db.session() as s:
        res = await s.execute(update(db.Position).where(db.Position.status == "open").values(
            status="closed", closed_at=db.utcnow(), exit_reason="portfolio reset (not traded)", pnl_usd=0.0, pnl_pct=0.0,
            proceeds_usd=0.0))
        await s.execute(update(db.PendingAction).where(db.PendingAction.status == "pending").values(
            status="cancelled", resolved_at=db.utcnow(), note="portfolio reset"))
        pf = await s.get(db.Portfolio, 1)
        pf.starting_cash, pf.cash, pf.realized_pnl, pf.fees_paid, pf.reset_at = cash, cash, 0.0, 0.0, db.utcnow()
        s.add(db.EquitySnapshot(equity=cash, cash=cash, positions_value=0.0))
        await s.commit()
    await audit.record(actor, "portfolio.reset", {"starting_cash": cash, "positions_voided": res.rowcount})
    await notify("system", "Simulated portfolio reset", f"Starting cash ${cash:,.2f}", "warning")
    return {"ok": True, "starting_cash": cash}


# ---------------- websocket ----------------
@app.websocket("/ws")
async def ws(websocket: WebSocket):
    await bus.connect(websocket)
    try:
        await websocket.send_json({"type": "hello", "data": {"mode": controls.mode}})
        while True:
            await websocket.receive_text()  # keepalive pings from the client
    except WebSocketDisconnect:
        pass
    finally:
        await bus.disconnect(websocket)
