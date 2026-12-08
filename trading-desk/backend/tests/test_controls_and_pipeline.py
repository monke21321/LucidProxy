import pytest
from sqlalchemy import select

from app import audit
from app.agents import execution
from app.controls import ControlError, controls
from app.market import sources
from app.orchestrator import Desk

from .conftest import candles_fixture, pool_fixture, rc_fixture


@pytest.fixture
def fake_market(monkeypatch):
    async def gt_pool(pool):
        return pool_fixture()

    async def gt_info(addr):
        return {"holders_count": 650, "mint_authority": None, "freeze_authority": None, "is_honeypot": "no",
                "developer_address": "CreatorX", "developer_holding_pct": 0.0, "launchpad": {"graduation_percentage": 60},
                "websites": ["https://x"], "twitter": "t", "telegram": None, "categories": []}

    async def rc(addr):
        return rc_fixture()

    async def ds(addrs):
        return {a: {"token_address": a, "price_usd": 0.0001, "liquidity_usd": 40_000, "socials": ["twitter"],
                    "websites": [], "boosts_active": None, "txns": {}, "volume": {}, "price_change": {}} for a in addrs}

    async def ohlcv(pool, limit=60, before_ts=None):
        return candles_fixture()

    monkeypatch.setattr(sources, "gt_pool", gt_pool)
    monkeypatch.setattr(sources, "gt_token_info", gt_info)
    monkeypatch.setattr(sources, "rc_report", rc)
    monkeypatch.setattr(sources, "ds_tokens", ds)
    monkeypatch.setattr(sources, "gt_ohlcv_minutes", ohlcv)


async def _add_token(db, addr="TokenAAAApump"):
    async with db.session() as s:
        s.add(db.Token(address=addr, symbol="TEST", pool_address="PoolAAAA", dex="pump-fun", platform="pump.fun",
                       status="evaluating"))
        await s.commit()


async def test_full_pipeline_buys_then_emergency_stop_blocks(fresh_db, fake_market):
    db = fresh_db
    await controls.start("test")
    await _add_token(db)
    desk = Desk()
    from app.strategies import active_strategy, params_of
    params = params_of(await active_strategy())
    await desk.evaluate("TokenAAAApump", params, controls.epoch)
    async with db.session() as s:
        ev = (await s.execute(select(db.Evaluation))).scalars().one()
        msgs = (await s.execute(select(db.AgentMessage))).scalars().all()
        pend = (await s.execute(select(db.PendingAction))).scalars().all()
    assert ev.decision == "buy", ev.judge
    agents_spoke = {m.agent for m in msgs}
    assert {"trend", "research", "risk", "judge", "head_trader", "execution"} <= agents_spoke
    assert len(pend) == 1 and pend[0].status == "pending"

    # emergency stop cancels the pending simulated buy and nothing fills
    res = await controls.emergency_stop("test", "unit test")
    assert res["pending_cancelled"] == 1
    await execution.process_pending()
    async with db.session() as s:
        assert (await s.execute(select(db.Position))).scalars().all() == []
    with pytest.raises(ControlError):
        await controls.resume("test")
    assert (await audit.verify())["ok"]


async def test_fill_then_exit_on_take_profit(fresh_db, fake_market, monkeypatch):
    db = fresh_db
    await controls.start("test")
    await _add_token(db)
    from app.strategies import active_strategy, params_of
    params = params_of(await active_strategy())
    await Desk().evaluate("TokenAAAApump", params, controls.epoch)
    await execution.process_pending()
    async with db.session() as s:
        pos = (await s.execute(select(db.Position))).scalars().one()
        pf = await s.get(db.Portfolio, 1)
    assert pos.status == "open" and pf.cash < 10_000 and pos.entry_price > 0.0001  # slippage applied

    async def ds_up(addrs):
        return {a: {"token_address": a, "price_usd": 0.0002, "liquidity_usd": 80_000} for a in addrs}
    monkeypatch.setattr(sources, "ds_tokens", ds_up)
    await execution.monitor_positions({})
    await execution.process_pending()
    async with db.session() as s:
        pos = (await s.execute(select(db.Position))).scalars().one()
    assert pos.status == "closed" and pos.exit_reason == "take profit" and pos.pnl_usd > 0


async def test_pause_blocks_new_fills(fresh_db, fake_market):
    db = fresh_db
    await controls.start("test")
    await _add_token(db)
    from app.strategies import active_strategy, params_of
    await Desk().evaluate("TokenAAAApump", params_of(await active_strategy()), controls.epoch)
    await controls.pause("test")
    await controls.resume("test")  # resumed, but the approval was made under the old epoch
    await execution.process_pending()
    async with db.session() as s:
        assert (await s.execute(select(db.Position))).scalars().all() == []
        pa = (await s.execute(select(db.PendingAction))).scalars().one()
    assert pa.status == "cancelled"


async def test_audit_tamper_detected(fresh_db):
    db = fresh_db
    await audit.record("t", "a", {"x": 1})
    await audit.record("t", "b", {"x": 2})
    assert (await audit.verify())["ok"]
    async with db.session() as s:
        row = (await s.execute(select(db.AuditLog).order_by(db.AuditLog.id))).scalars().first()
        row.details = {"x": 999}
        await s.commit()
    v = await audit.verify()
    assert not v["ok"]


async def test_discovery_queues_only_mature_liquid_tokens(fresh_db, monkeypatch):
    db = fresh_db
    await controls.start("test")
    young = pool_fixture(addr="YoungXpump", pool="PoolY", age_min=1)
    mature = pool_fixture(addr="MatureXpump", pool="PoolM", age_min=40)
    thin = pool_fixture(addr="ThinXpump", pool="PoolT", age_min=40, liq=500)

    async def new_pools(pages=1):
        return [young, mature, thin]

    async def dex_pools(dex):
        return []

    async def multi(addrs):
        return []

    async def profiles():
        return []

    monkeypatch.setattr(sources, "gt_new_pools", new_pools)
    monkeypatch.setattr(sources, "gt_dex_pools", dex_pools)
    monkeypatch.setattr(sources, "gt_trending_pools", dex_pools)
    monkeypatch.setattr(sources, "gt_multi_pools", multi)
    monkeypatch.setattr(sources, "ds_latest_profiles", profiles)
    d = Desk()
    from app.strategies import active_strategy, params_of
    d._params = params_of(await active_strategy())
    await d.discover()
    async with db.session() as s:
        st = {t.address: t.status for t in (await s.execute(select(db.Token))).scalars()}
    assert st == {"YoungXpump": "discovered", "MatureXpump": "queued", "ThinXpump": "discovered"}
