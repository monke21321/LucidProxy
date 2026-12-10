from datetime import datetime, timezone

from sqlalchemy import JSON, Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

from .config import get_settings


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


TS = DateTime(timezone=True)


class SystemState(Base):
    __tablename__ = "system_state"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    mode: Mapped[str] = mapped_column(String(32), default="STOPPED")  # STOPPED|RUNNING|PAUSED|EMERGENCY_STOPPED
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(TS, default=utcnow)
    # Paper trading only. There is no live execution code path in this application;
    # this flag is informational and can only be changed by editing the DB by hand.
    live_trading_authorized: Mapped[bool] = mapped_column(Boolean, default=False)
    active_strategy_id: Mapped[int | None] = mapped_column(Integer, nullable=True)


class Token(Base):
    __tablename__ = "tokens"
    address: Mapped[str] = mapped_column(String(64), primary_key=True)
    chain: Mapped[str] = mapped_column(String(16), default="solana")
    symbol: Mapped[str | None] = mapped_column(String(64))
    name: Mapped[str | None] = mapped_column(String(256))
    pool_address: Mapped[str | None] = mapped_column(String(64))
    dex: Mapped[str | None] = mapped_column(String(64))
    platform: Mapped[str | None] = mapped_column(String(32))  # pump.fun | pumpswap | other
    pool_created_at: Mapped[datetime | None] = mapped_column(TS, nullable=True)
    first_seen: Mapped[datetime] = mapped_column(TS, default=utcnow)
    last_updated: Mapped[datetime] = mapped_column(TS, default=utcnow)
    creator: Mapped[str | None] = mapped_column(String(64))
    discovered_via: Mapped[str | None] = mapped_column(String(64))
    price_usd: Mapped[float | None] = mapped_column(Float)
    market_cap_usd: Mapped[float | None] = mapped_column(Float)
    liquidity_usd: Mapped[float | None] = mapped_column(Float)
    volume_h1: Mapped[float | None] = mapped_column(Float)
    volume_h24: Mapped[float | None] = mapped_column(Float)
    holders: Mapped[int | None] = mapped_column(Integer)
    popularity_score: Mapped[float | None] = mapped_column(Float)
    risk_score: Mapped[float | None] = mapped_column(Float)
    status: Mapped[str] = mapped_column(String(32), default="discovered")  # discovered|queued|evaluating|approved|rejected|traded|error
    last_evaluation_id: Mapped[int | None] = mapped_column(Integer)
    evaluations_count: Mapped[int] = mapped_column(Integer, default=0)
    recommendations: Mapped[dict | None] = mapped_column(JSON)
    market: Mapped[dict | None] = mapped_column(JSON)  # latest raw-normalized market fields


class TokenSnapshot(Base):
    __tablename__ = "token_snapshots"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    token_address: Mapped[str] = mapped_column(String(64), index=True)
    ts: Mapped[datetime] = mapped_column(TS, default=utcnow, index=True)
    price_usd: Mapped[float | None] = mapped_column(Float)
    market_cap_usd: Mapped[float | None] = mapped_column(Float)
    liquidity_usd: Mapped[float | None] = mapped_column(Float)
    volume_h1: Mapped[float | None] = mapped_column(Float)
    volume_h24: Mapped[float | None] = mapped_column(Float)
    holders: Mapped[int | None] = mapped_column(Integer)
    buys_h1: Mapped[int | None] = mapped_column(Integer)
    sells_h1: Mapped[int | None] = mapped_column(Integer)
    source: Mapped[str | None] = mapped_column(String(32))


class Evaluation(Base):
    __tablename__ = "evaluations"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    token_address: Mapped[str] = mapped_column(String(64), index=True)
    symbol: Mapped[str | None] = mapped_column(String(64))
    ts: Mapped[datetime] = mapped_column(TS, default=utcnow, index=True)
    strategy_id: Mapped[int | None] = mapped_column(Integer)
    features: Mapped[dict | None] = mapped_column(JSON)
    trend: Mapped[dict | None] = mapped_column(JSON)
    research: Mapped[dict | None] = mapped_column(JSON)
    risk: Mapped[dict | None] = mapped_column(JSON)
    judge: Mapped[dict | None] = mapped_column(JSON)
    head_trader: Mapped[dict | None] = mapped_column(JSON)
    disagreements: Mapped[list | None] = mapped_column(JSON)
    decision: Mapped[str] = mapped_column(String(16), default="pending")  # buy|reject|cancelled|error|pending
    popularity_score: Mapped[float | None] = mapped_column(Float)
    risk_score: Mapped[float | None] = mapped_column(Float)
    price_at_eval: Mapped[float | None] = mapped_column(Float)
    pool_address: Mapped[str | None] = mapped_column(String(64))
    # Filled in later by the outcome tracker so the desk can learn from rejected tokens too
    outcome: Mapped[dict | None] = mapped_column(JSON)


class AgentState(Base):
    __tablename__ = "agent_state"
    name: Mapped[str] = mapped_column(String(32), primary_key=True)
    title: Mapped[str] = mapped_column(String(64))
    status: Mapped[str] = mapped_column(String(32), default="idle")  # idle|working|paused|stopped|error
    assignment: Mapped[str | None] = mapped_column(Text)
    latest_finding: Mapped[str | None] = mapped_column(Text)
    score: Mapped[float | None] = mapped_column(Float)
    score_label: Mapped[str | None] = mapped_column(String(32))
    llm_mode: Mapped[str] = mapped_column(String(16), default="quant")  # claude|quant
    tasks_completed: Mapped[int] = mapped_column(Integer, default=0)
    updated_at: Mapped[datetime] = mapped_column(TS, default=utcnow)


class AgentMessage(Base):
    __tablename__ = "agent_messages"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    ts: Mapped[datetime] = mapped_column(TS, default=utcnow, index=True)
    agent: Mapped[str] = mapped_column(String(32))
    token_address: Mapped[str | None] = mapped_column(String(64))
    symbol: Mapped[str | None] = mapped_column(String(64))
    evaluation_id: Mapped[int | None] = mapped_column(Integer)
    kind: Mapped[str] = mapped_column(String(32), default="report")  # report|challenge|decision|system
    text: Mapped[str] = mapped_column(Text)


class Strategy(Base):
    __tablename__ = "strategies"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(64))
    description: Mapped[str | None] = mapped_column(Text)
    params: Mapped[dict] = mapped_column(JSON)
    active: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(TS, default=utcnow)
    created_by: Mapped[str] = mapped_column(String(32), default="system")


class StrategyProposal(Base):
    __tablename__ = "strategy_proposals"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    ts: Mapped[datetime] = mapped_column(TS, default=utcnow)
    base_strategy_id: Mapped[int | None] = mapped_column(Integer)
    name: Mapped[str] = mapped_column(String(64))
    params: Mapped[dict] = mapped_column(JSON)
    rationale: Mapped[str] = mapped_column(Text)
    backtest: Mapped[dict | None] = mapped_column(JSON)
    status: Mapped[str] = mapped_column(String(16), default="pending")  # pending|approved|rejected
    decided_at: Mapped[datetime | None] = mapped_column(TS, nullable=True)


class Portfolio(Base):
    __tablename__ = "portfolio"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    starting_cash: Mapped[float] = mapped_column(Float)
    cash: Mapped[float] = mapped_column(Float)
    realized_pnl: Mapped[float] = mapped_column(Float, default=0.0)
    fees_paid: Mapped[float] = mapped_column(Float, default=0.0)
    reset_at: Mapped[datetime] = mapped_column(TS, default=utcnow)


class Position(Base):
    __tablename__ = "positions"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    token_address: Mapped[str] = mapped_column(String(64), index=True)
    symbol: Mapped[str | None] = mapped_column(String(64))
    pool_address: Mapped[str | None] = mapped_column(String(64))
    dex: Mapped[str | None] = mapped_column(String(64))
    evaluation_id: Mapped[int | None] = mapped_column(Integer)
    strategy_id: Mapped[int | None] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(16), default="open")  # open|closed
    opened_at: Mapped[datetime] = mapped_column(TS, default=utcnow)
    closed_at: Mapped[datetime | None] = mapped_column(TS, nullable=True)
    qty: Mapped[float] = mapped_column(Float)
    entry_price: Mapped[float] = mapped_column(Float)      # effective fill incl. slippage
    entry_mid: Mapped[float] = mapped_column(Float)        # quoted mid at fill time
    cost_usd: Mapped[float] = mapped_column(Float)         # cash spent incl. fees
    stop_loss: Mapped[float] = mapped_column(Float)        # price
    take_profit: Mapped[float] = mapped_column(Float)      # price
    trailing_pct: Mapped[float | None] = mapped_column(Float)
    max_hold_minutes: Mapped[int | None] = mapped_column(Integer)
    peak_price: Mapped[float] = mapped_column(Float)
    last_price: Mapped[float | None] = mapped_column(Float)
    last_liquidity: Mapped[float | None] = mapped_column(Float)
    last_marked: Mapped[datetime | None] = mapped_column(TS, nullable=True)
    exit_price: Mapped[float | None] = mapped_column(Float)
    proceeds_usd: Mapped[float | None] = mapped_column(Float)
    pnl_usd: Mapped[float | None] = mapped_column(Float)
    pnl_pct: Mapped[float | None] = mapped_column(Float)
    exit_reason: Mapped[str | None] = mapped_column(String(64))
    max_adverse_pct: Mapped[float] = mapped_column(Float, default=0.0)


class Trade(Base):
    __tablename__ = "trades"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    position_id: Mapped[int] = mapped_column(Integer, ForeignKey("positions.id"), index=True)
    ts: Mapped[datetime] = mapped_column(TS, default=utcnow)
    side: Mapped[str] = mapped_column(String(8))  # buy|sell
    token_address: Mapped[str] = mapped_column(String(64))
    symbol: Mapped[str | None] = mapped_column(String(64))
    mid_price: Mapped[float] = mapped_column(Float)
    fill_price: Mapped[float] = mapped_column(Float)
    qty: Mapped[float] = mapped_column(Float)
    notional_usd: Mapped[float] = mapped_column(Float)
    fee_usd: Mapped[float] = mapped_column(Float)
    slippage_usd: Mapped[float] = mapped_column(Float)
    slippage_bps: Mapped[float] = mapped_column(Float)
    reason: Mapped[str | None] = mapped_column(Text)
    quote_age_seconds: Mapped[float | None] = mapped_column(Float)


class PendingAction(Base):
    __tablename__ = "pending_actions"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    ts: Mapped[datetime] = mapped_column(TS, default=utcnow)
    kind: Mapped[str] = mapped_column(String(16))  # buy|sell
    token_address: Mapped[str] = mapped_column(String(64))
    payload: Mapped[dict] = mapped_column(JSON)
    status: Mapped[str] = mapped_column(String(16), default="pending")  # pending|executed|cancelled|failed
    resolved_at: Mapped[datetime | None] = mapped_column(TS, nullable=True)
    note: Mapped[str | None] = mapped_column(Text)


class EquitySnapshot(Base):
    __tablename__ = "equity_snapshots"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    ts: Mapped[datetime] = mapped_column(TS, default=utcnow, index=True)
    equity: Mapped[float] = mapped_column(Float)
    cash: Mapped[float] = mapped_column(Float)
    positions_value: Mapped[float] = mapped_column(Float)


class Notification(Base):
    __tablename__ = "notifications"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    ts: Mapped[datetime] = mapped_column(TS, default=utcnow, index=True)
    kind: Mapped[str] = mapped_column(String(32))  # opportunity|rejection|trade|market|error|emergency|strategy|system
    severity: Mapped[str] = mapped_column(String(16), default="info")  # info|success|warning|critical
    title: Mapped[str] = mapped_column(String(256))
    body: Mapped[str | None] = mapped_column(Text)
    read: Mapped[bool] = mapped_column(Boolean, default=False)


class AuditLog(Base):
    __tablename__ = "audit_log"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    ts: Mapped[datetime] = mapped_column(TS, default=utcnow, index=True)
    actor: Mapped[str] = mapped_column(String(64))
    action: Mapped[str] = mapped_column(String(64), index=True)
    details: Mapped[dict | None] = mapped_column(JSON)
    prev_hash: Mapped[str] = mapped_column(String(64))
    hash: Mapped[str] = mapped_column(String(64))


class Candle(Base):
    __tablename__ = "candles"
    pool_address: Mapped[str] = mapped_column(String(64), primary_key=True)
    ts: Mapped[int] = mapped_column(Integer, primary_key=True)  # unix seconds, 1-minute bars
    open: Mapped[float] = mapped_column(Float)
    high: Mapped[float] = mapped_column(Float)
    low: Mapped[float] = mapped_column(Float)
    close: Mapped[float] = mapped_column(Float)
    volume: Mapped[float] = mapped_column(Float)


class MarketRegime(Base):
    __tablename__ = "market_regimes"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    ts: Mapped[datetime] = mapped_column(TS, default=utcnow, index=True)
    label: Mapped[str] = mapped_column(String(32))
    details: Mapped[dict] = mapped_column(JSON)


class Setting(Base):
    """Persistent settings (risk limits, UI preferences) as JSON values."""
    __tablename__ = "settings"
    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    value: Mapped[dict] = mapped_column(JSON)
    updated_at: Mapped[datetime] = mapped_column(TS, default=utcnow)


class WatchlistItem(Base):
    __tablename__ = "watchlist"
    token_address: Mapped[str] = mapped_column(String(64), primary_key=True)
    added_at: Mapped[datetime] = mapped_column(TS, default=utcnow)
    note: Mapped[str | None] = mapped_column(Text)


_engine = None
_sessionmaker: async_sessionmaker[AsyncSession] | None = None


def init_engine(url: str | None = None):
    global _engine, _sessionmaker
    url = url or get_settings().database_url
    kwargs = {}
    if url.startswith("postgresql"):
        kwargs.update(pool_size=10, max_overflow=10, pool_pre_ping=True)
    _engine = create_async_engine(url, **kwargs)
    _sessionmaker = async_sessionmaker(_engine, expire_on_commit=False)
    return _engine


def session() -> AsyncSession:
    if _sessionmaker is None:
        init_engine()
    assert _sessionmaker is not None
    return _sessionmaker()


async def create_all():
    if _engine is None:
        init_engine()
    async with _engine.begin() as conn:  # type: ignore[union-attr]
        await conn.run_sync(Base.metadata.create_all)


async def dispose():
    if _engine is not None:
        await _engine.dispose()
