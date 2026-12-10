import pytest
from sqlalchemy import select

from app import settings_store
from app.agents import execution, risk_manager
from app.controls import controls
from app.strategies import active_strategy, params_of

from .test_controls_and_pipeline import _add_token, fake_market  # noqa: F401  (fixture)


async def test_settings_validation(fresh_db):
    v = await settings_store.put("risk_limits", {"max_open_positions": 2, "bogus": 1})
    assert v["max_open_positions"] == 2 and "bogus" not in v
    with pytest.raises(ValueError):
        await settings_store.put("risk_limits", {"max_exposure_pct": 500})
    assert (await settings_store.get("risk_limits"))["max_open_positions"] == 2  # persisted


async def test_manual_buy_capped_by_risk_manager_and_blocked_by_emergency(fresh_db, fake_market):
    db = fresh_db
    await _add_token(db)
    await controls.pause("test")  # manual paper orders are allowed while agents are paused
    params = params_of(await active_strategy())
    res = await execution.manual_buy("TokenAAAApump", 5_000, params)
    assert res["ok"] and res["capped"] and res["usd"] == pytest.approx(300.0)  # 3% max position of $10k
    async with db.session() as s:
        pos = (await s.execute(select(db.Position))).scalars().one()
        trade = (await s.execute(select(db.Trade))).scalars().one()
    assert trade.reason == "manual paper order" and pos.status == "open"
    # holding it already -> blocked
    res2 = await execution.manual_buy("TokenAAAApump", 100, params)
    assert not res2["ok"] and "already holding" in res2["error"]
    await controls.emergency_stop("test")
    await _add_token(db, "OtherTokpump")
    res3 = await execution.manual_buy("OtherTokpump", 100, params)
    assert not res3["ok"] and "Emergency" in res3["error"]


async def test_drawdown_limit_pauses_desk(fresh_db):
    db = fresh_db
    await controls.start("test")
    await settings_store.put("risk_limits", {"max_drawdown_pct": 5, "daily_loss_limit_pct": 50})
    async with db.session() as s:
        s.add(db.EquitySnapshot(equity=10_000, cash=10_000, positions_value=0))
        await s.commit()
    reason = await risk_manager.periodic_check({"equity": 9_400, "cash": 9_400, "positions_value": 0})
    assert reason and "drawdown" in reason
    assert controls.mode == "PAUSED"
