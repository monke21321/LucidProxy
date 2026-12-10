"""Test fixtures. Market responses here are TEST FIXTURES shaped like the public APIs; the running app
never uses them."""
import os
from datetime import datetime, timedelta, timezone

import pytest

os.environ.setdefault("ANTHROPIC_API_KEY", "")


@pytest.fixture
async def fresh_db(tmp_path, monkeypatch):
    from app import db
    from app.agents import llm as llm_mod
    from app.agents.base import ensure_agents
    from app.controls import controls
    from app.strategies import seed
    llm_mod.llm = None
    monkeypatch.setattr(llm_mod.get_llm(), "_client", None)
    db.init_engine(f"sqlite+aiosqlite:///{tmp_path}/t.db")
    await db.create_all()
    await seed()
    async with db.session() as s:
        s.add(db.Portfolio(id=1, starting_cash=10_000, cash=10_000))
        await s.commit()
    controls.mode, controls.epoch = "STOPPED", 0
    await controls.load()
    await ensure_agents(False)
    yield db
    await db.dispose()


def now():
    return datetime.now(timezone.utc)


def pool_fixture(addr="TokenAAAApump", pool="PoolAAAA", age_min=45, liq=40_000, buys=400, sells=250, buyers=180, sellers=120):
    return {
        "token_address": addr, "pool_address": pool, "dex": "pump-fun", "platform": "pump.fun", "symbol": "TEST",
        "name": "Test Token", "pool_created_at": now() - timedelta(minutes=age_min), "price_usd": 0.0001,
        "fdv_usd": 100_000.0, "market_cap_usd": 100_000.0, "liquidity_usd": liq,
        "volume": {"m5": 6000.0, "m15": 15000.0, "m30": 25000.0, "h1": 40000.0, "h6": 60000.0, "h24": 60000.0},
        "price_change": {"m5": 4.0, "m15": 10.0, "m30": 20.0, "h1": 35.0, "h6": 35.0, "h24": 35.0},
        "txns": {w: {"buys": buys, "sells": sells, "buyers": buyers, "sellers": sellers} for w in ("m5", "m15", "m30", "h1", "h6", "h24")},
        "source": "geckoterminal",
    }


def rc_fixture(top=None, mint=None, creator_tokens=None):
    return {"creator": "CreatorX", "creator_balance": 0, "supply": 1_000_000_000_000_000, "decimals": 6,
            "mint_authority": mint, "freeze_authority": None,
            "top_holders": top if top is not None else [
                {"owner": "PoolAAAA", "pct": 70.0, "insider": False, "is_pool": True},
                *[{"owner": f"W{i}", "pct": 1.5, "insider": False, "is_pool": False} for i in range(10)]],
            "risks": [], "score_normalised": 1.0, "rugged": False, "total_holders": 650, "insiders_detected": 0,
            "insider_networks": 0, "total_market_liquidity": 40_000.0, "lp_locked_pct": 100.0, "transfer_fee_pct": 0,
            "mutable_metadata": False, "creator_tokens": creator_tokens or [], "creator_tokens_known": True,
            "launchpad": "Pump.Fun", "detected_at": None}


def candles_fixture(n=60, start=0.00008, drift=0.004):
    t0 = int(now().timestamp()) - n * 60
    out, p = [], start
    for i in range(n):
        o = p
        p = p * (1 + drift)
        out.append([t0 + i * 60, o, max(o, p) * 1.01, min(o, p) * 0.99, p, 500.0])
    return out
