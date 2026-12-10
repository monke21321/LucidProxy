"""Agent 4: Execution Analyst. Simulated entries/exits only.

THIS MODULE NEVER SENDS TRANSACTIONS. There is no wallet, no private key, no signing and no RPC
submission anywhere in this codebase. All fills are computed from public quotes.

Fill model:
- Approved buys become PendingActions. They fill on the NEXT fresh quote fetched after approval
  (models the delay between seeing data and acting), with AMM price impact, latency slippage and fees.
- Before writing a fill, the desk mode is re-read from the database inside the same transaction;
  pause/emergency stop always wins.
"""
import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from .. import audit, db
from ..analytics.execution_math import simulate_buy, simulate_sell
from ..controls import ControlError, assert_can_trade, controls
from ..events import bus
from ..market import sources
from ..market.http import SourceUnavailable
from ..notify import notify
from .base import say, set_status

log = logging.getLogger("execution")


async def get_quotes(tokens: list[tuple[str, str | None]]) -> dict[str, dict]:
    """{token: {price, liquidity, ts, source}} from DexScreener, falling back to GeckoTerminal pool data."""
    out: dict[str, dict] = {}
    addrs = [t for t, _ in tokens]
    try:
        ds = await sources.ds_tokens(addrs)
        now = datetime.now(timezone.utc)
        for a, p in ds.items():
            if p.get("price_usd"):
                out[a] = {"price": p["price_usd"], "liquidity": p.get("liquidity_usd"), "ts": now, "source": "dexscreener"}
    except SourceUnavailable as e:
        log.warning("quote source failed: %s", e)
    for addr, pool in tokens:
        if (addr not in out or out[addr].get("liquidity") is None) and pool:
            try:
                gp = await sources.gt_pool(pool)
            except SourceUnavailable:
                continue
            if gp and gp.get("price_usd"):
                prev = out.get(addr, {})
                out[addr] = {"price": prev.get("price") or gp["price_usd"], "liquidity": gp.get("liquidity_usd"),
                             "ts": datetime.now(timezone.utc), "source": prev.get("source", "geckoterminal")}
    return out


async def portfolio_snapshot(s) -> dict:
    pf = await s.get(db.Portfolio, 1)
    opens = (await s.execute(select(db.Position).where(db.Position.status == "open"))).scalars().all()
    mark = sum(p.qty * (p.last_price or p.entry_mid) for p in opens)
    liq_value = 0.0
    for p in opens:
        price = p.last_price or p.entry_mid
        liq_value += simulate_sell(p.qty, price, p.last_liquidity, p.dex).cash_delta
    return {"cash": pf.cash, "positions_value": mark, "liquidation_value": liq_value, "equity": pf.cash + mark,
            "open_positions": len(opens), "starting_cash": pf.starting_cash, "realized_pnl": pf.realized_pnl,
            "fees_paid": pf.fees_paid}


async def queue_buy(evaluation_id: int, token: str, symbol: str | None, pool: str | None, dex: str | None,
                    usd: float, params: dict, epoch: int, reason: str) -> int | None:
    async with db.session() as s:
        if controls.epoch != epoch or await controls.db_mode(s) != "RUNNING":
            return None
        pa = db.PendingAction(kind="buy", token_address=token, payload={
            "evaluation_id": evaluation_id, "symbol": symbol, "pool": pool, "dex": dex, "usd": usd,
            "params": params, "epoch": epoch, "reason": reason, "strategy_id": params.get("_strategy_id")})
        s.add(pa)
        await s.commit()
        pid = pa.id
    await audit.record("execution", "pending.created", {"id": pid, "kind": "buy", "token": token, "usd": usd})
    await bus.publish("pending", {"id": pid, "kind": "buy", "token": token, "symbol": symbol, "status": "pending"})
    return pid


async def queue_sell(position: db.Position, reason: str) -> int | None:
    async with db.session() as s:
        existing = (await s.execute(select(db.PendingAction).where(
            db.PendingAction.status == "pending", db.PendingAction.kind == "sell",
            db.PendingAction.token_address == position.token_address))).scalars().first()
        if existing:
            return existing.id
        pa = db.PendingAction(kind="sell", token_address=position.token_address,
                              payload={"position_id": position.id, "reason": reason, "epoch": controls.epoch})
        s.add(pa)
        await s.commit()
        pid = pa.id
    await audit.record("execution", "pending.created", {"id": pid, "kind": "sell", "position": position.id, "reason": reason})
    return pid


async def _resolve(s, pa: db.PendingAction, status: str, note: str) -> None:
    pa.status, pa.note, pa.resolved_at = status, note, db.utcnow()


async def process_pending() -> None:
    async with db.session() as s:
        pending = (await s.execute(select(db.PendingAction).where(db.PendingAction.status == "pending")
                                   .order_by(db.PendingAction.id))).scalars().all()
        if not pending:
            return
        pos_ids = [p.payload.get("position_id") for p in pending if p.kind == "sell"]
        positions = {p.id: p for p in (await s.execute(select(db.Position).where(db.Position.id.in_(pos_ids)))).scalars()} if pos_ids else {}
    req = []
    for pa in pending:
        pool = pa.payload.get("pool") if pa.kind == "buy" else (positions.get(pa.payload.get("position_id")) or db.Position()).pool_address
        req.append((pa.token_address, pool))
    await set_status("execution", "working", assignment=f"Filling {len(pending)} pending simulated order(s)")
    quotes = await get_quotes(req)
    for pa in pending:
        q = quotes.get(pa.token_address)
        try:
            if pa.kind == "buy":
                await _fill_buy(pa.id, q)
            else:
                await _fill_sell(pa.id, q, operator=False)
        except ControlError as e:
            async with db.session() as s:
                row = await s.get(db.PendingAction, pa.id)
                if row and row.status == "pending" and controls.mode == "EMERGENCY_STOPPED":
                    await _resolve(s, row, "cancelled", str(e))
                    await s.commit()
        except Exception as e:  # never let one bad fill kill the loop
            log.exception("fill failed")
            async with db.session() as s:
                row = await s.get(db.PendingAction, pa.id)
                if row and row.status == "pending":
                    await _resolve(s, row, "failed", f"{type(e).__name__}: {e}")
                    await s.commit()
            await notify("error", "Simulated fill failed", f"{pa.kind} {pa.token_address}: {e}", "warning")
    await set_status("execution", "idle", assignment="Monitoring open simulated positions")


async def _fill_buy(pa_id: int, q: dict | None, operator: bool = False) -> None:
    async with db.session() as s:
        pa = await s.get(db.PendingAction, pa_id)
        if pa is None or pa.status != "pending":
            return
        if operator:
            # A manual paper order: allowed while paused, never during an emergency stop.
            if await controls.db_mode(s) == "EMERGENCY_STOPPED":
                raise ControlError("emergency stop is active: no new simulated trades")
        else:
            await assert_can_trade(s)  # pause / emergency stop always wins
        if not operator and pa.payload.get("epoch") != controls.epoch:
            await _resolve(s, pa, "cancelled", "desk was paused or stopped after approval")
            await s.commit()
            return
        age = (datetime.now(timezone.utc) - pa.ts.replace(tzinfo=timezone.utc)).total_seconds()
        if q is None:
            if age > 180:
                await _resolve(s, pa, "failed", "no fresh quote within 3 minutes")
                await s.commit()
            return  # wait for next quote
        p = pa.payload
        params = p["params"]
        pf = await s.get(db.Portfolio, 1)
        usd = min(p["usd"], pf.cash, (q.get("liquidity") or 0) * 0.02 if q.get("liquidity") else p["usd"])
        if usd < 1:
            await _resolve(s, pa, "failed", "insufficient cash or liquidity at fill time")
            await s.commit()
            return
        fill = simulate_buy(usd, q["price"], q.get("liquidity"), p.get("dex"))
        pos = db.Position(token_address=pa.token_address, symbol=p.get("symbol"), pool_address=p.get("pool"),
                          dex=p.get("dex"), evaluation_id=p.get("evaluation_id"), strategy_id=p.get("strategy_id"),
                          qty=fill.qty, entry_price=fill.fill_price, entry_mid=q["price"], cost_usd=usd,
                          stop_loss=fill.fill_price * (1 - params["stop_loss_pct"] / 100),
                          take_profit=fill.fill_price * (1 + params["take_profit_pct"] / 100),
                          trailing_pct=params.get("trailing_stop_pct"), max_hold_minutes=params.get("max_hold_minutes"),
                          peak_price=q["price"], last_price=q["price"], last_liquidity=q.get("liquidity"),
                          last_marked=db.utcnow())
        s.add(pos)
        await s.flush()
        s.add(db.Trade(position_id=pos.id, side="buy", token_address=pa.token_address, symbol=p.get("symbol"),
                       mid_price=q["price"], fill_price=fill.fill_price, qty=fill.qty, notional_usd=usd,
                       fee_usd=fill.fee_usd, slippage_usd=fill.slippage_usd, slippage_bps=fill.slippage_bps,
                       reason=p.get("reason"), quote_age_seconds=age))
        pf.cash -= usd
        pf.fees_paid += fill.fee_usd
        await _resolve(s, pa, "executed", f"filled at {fill.fill_price:.10g}")
        tok = await s.get(db.Token, pa.token_address)
        if tok:
            tok.status = "traded"
        await s.commit()
        pos_id, sym = pos.id, p.get("symbol")
    details = {"position": pos_id, "token": pa.token_address, "usd": usd, "mid": q["price"], "fill": fill.fill_price,
               "fee": fill.fee_usd, "slippage_bps": round(fill.slippage_bps, 1), "quote_source": q.get("source")}
    await audit.record("operator" if operator else "execution", "trade.buy", details)
    await say("execution", f"Simulated BUY {sym}: ${usd:,.2f} at {fill.fill_price:.4g} "
              f"(slippage {fill.slippage_bps:.0f} bps, fee ${fill.fee_usd:.2f}). Stop {params['stop_loss_pct']}%, "
              f"target +{params['take_profit_pct']}%.", "decision", pa.token_address, sym, p.get("evaluation_id"))
    await notify("trade", f"Simulated buy: {sym}", f"${usd:,.2f} at {fill.fill_price:.4g}", "success")
    await bus.publish("trade", {"position_id": pos_id, "side": "buy", "symbol": sym})


async def _fill_sell(pa_id: int, q: dict | None, operator: bool) -> None:
    async with db.session() as s:
        pa = await s.get(db.PendingAction, pa_id)
        if pa is None or pa.status != "pending":
            return
        if not operator:
            await assert_can_trade(s)
        pos = await s.get(db.Position, pa.payload["position_id"])
        if pos is None or pos.status != "open":
            await _resolve(s, pa, "cancelled", "position already closed")
            await s.commit()
            return
        if q is None:
            if pos.last_price is None:
                return
            q = {"price": pos.last_price, "liquidity": pos.last_liquidity, "source": "last mark (no fresh quote)"}
        fill = simulate_sell(pos.qty, q["price"], q.get("liquidity") or pos.last_liquidity, pos.dex)
        proceeds = fill.cash_delta
        pnl = proceeds - pos.cost_usd
        pos.status, pos.closed_at = "closed", db.utcnow()
        pos.exit_price, pos.proceeds_usd, pos.pnl_usd = fill.fill_price, proceeds, pnl
        pos.pnl_pct = pnl / pos.cost_usd * 100 if pos.cost_usd else 0
        pos.exit_reason = pa.payload.get("reason")
        s.add(db.Trade(position_id=pos.id, side="sell", token_address=pos.token_address, symbol=pos.symbol,
                       mid_price=q["price"], fill_price=fill.fill_price, qty=pos.qty, notional_usd=fill.notional_usd,
                       fee_usd=fill.fee_usd, slippage_usd=fill.slippage_usd, slippage_bps=fill.slippage_bps,
                       reason=pos.exit_reason))
        pf = await s.get(db.Portfolio, 1)
        pf.cash += proceeds
        pf.realized_pnl += pnl
        pf.fees_paid += fill.fee_usd
        await _resolve(s, pa, "executed", f"filled at {fill.fill_price:.10g}")
        await s.commit()
        sym, pid, reason, pct = pos.symbol, pos.id, pos.exit_reason, pos.pnl_pct
    await audit.record("operator" if operator else "execution", "trade.sell",
                       {"position": pid, "proceeds": proceeds, "pnl": pnl, "reason": reason, "quote_source": q.get("source")})
    await say("execution", f"Simulated SELL {sym} ({reason}): P&L ${pnl:+,.2f} ({pct:+.1f}%) after fees and slippage.",
              "decision", None, sym)
    await notify("trade", f"Simulated exit: {sym} {pct:+.1f}%", f"{reason}. P&L ${pnl:+,.2f}",
                 "success" if pnl > 0 else "warning")
    await bus.publish("trade", {"position_id": pid, "side": "sell", "symbol": sym, "pnl": pnl})


async def manual_buy(token: str, usd: float, params: dict, actor: str = "operator") -> dict:
    """Operator-placed paper buy from the Token Terminal. Same fill model and Risk Manager limits as the agents."""
    from .risk_manager import pre_trade_check
    async with db.session() as s:
        if await controls.db_mode(s) == "EMERGENCY_STOPPED":
            return {"ok": False, "error": "Emergency stop is active: no new simulated trades."}
        tok = await s.get(db.Token, token)
    if tok is None:
        return {"ok": False, "error": "Unknown token. Open it in the Token Terminal first."}
    block, allowed, det = await pre_trade_check(token, usd, tok.risk_score, tok.symbol)
    if block:
        return {"ok": False, "error": f"Risk Manager blocked the order: {block}", "risk_manager": det}
    quotes = await get_quotes([(token, tok.pool_address)])
    q = quotes.get(token)
    if not q:
        return {"ok": False, "error": "No live quote available for this token right now; order not placed."}
    async with db.session() as s:
        pa = db.PendingAction(kind="buy", token_address=token, payload={
            "evaluation_id": tok.last_evaluation_id, "symbol": tok.symbol, "pool": tok.pool_address, "dex": tok.dex,
            "usd": allowed, "params": params, "epoch": controls.epoch, "reason": "manual paper order",
            "strategy_id": params.get("_strategy_id"), "manual": True})
        s.add(pa)
        await s.commit()
        pa_id = pa.id
    await _fill_buy(pa_id, q, operator=True)
    async with db.session() as s:
        row = await s.get(db.PendingAction, pa_id)
    return {"ok": row.status == "executed", "status": row.status, "note": row.note, "usd": allowed,
            "capped": allowed < usd}


async def close_position_manual(position_id: int, actor: str = "operator") -> dict:
    """Operator-initiated close. Allowed in any mode because it only reduces simulated exposure."""
    async with db.session() as s:
        pos = await s.get(db.Position, position_id)
        if pos is None or pos.status != "open":
            return {"ok": False, "error": "position not open"}
        pa = db.PendingAction(kind="sell", token_address=pos.token_address,
                              payload={"position_id": pos.id, "reason": "manual close", "epoch": controls.epoch})
        s.add(pa)
        await s.commit()
        pa_id, token, pool = pa.id, pos.token_address, pos.pool_address
    quotes = await get_quotes([(token, pool)])
    await _fill_sell(pa_id, quotes.get(token), operator=True)
    return {"ok": True}


async def monitor_positions(params_by_strategy: dict[int, dict]) -> None:
    async with db.session() as s:
        opens = (await s.execute(select(db.Position).where(db.Position.status == "open"))).scalars().all()
    if not opens:
        return
    await set_status("execution", "working", assignment=f"Marking {len(opens)} open simulated position(s)")
    quotes = await get_quotes([(p.token_address, p.pool_address) for p in opens])
    now = datetime.now(timezone.utc)
    to_exit: list[tuple[db.Position, str]] = []
    async with db.session() as s:
        for p0 in opens:
            p = await s.get(db.Position, p0.id)
            q = quotes.get(p.token_address)
            if not q:
                continue
            price = q["price"]
            p.last_price, p.last_marked = price, db.utcnow()
            if q.get("liquidity") is not None:
                p.last_liquidity = q["liquidity"]
            p.peak_price = max(p.peak_price, price)
            p.max_adverse_pct = min(p.max_adverse_pct, (price / p.entry_price - 1) * 100)
            stop = p.stop_loss
            if p.trailing_pct:
                stop = max(stop, p.peak_price * (1 - p.trailing_pct / 100))
            opened = p.opened_at.replace(tzinfo=timezone.utc)
            if price <= stop:
                to_exit.append((p, "trailing stop" if stop > p.stop_loss else "stop loss"))
            elif price >= p.take_profit:
                to_exit.append((p, "take profit"))
            elif p.max_hold_minutes and now - opened > timedelta(minutes=p.max_hold_minutes):
                to_exit.append((p, "time stop"))
            elif p.last_liquidity is not None and p.last_liquidity < 1000:
                to_exit.append((p, "liquidity collapse"))
        await s.commit()
    await bus.publish("positions", {"marked": len(quotes)})
    if controls.agents_active:
        for p, reason in to_exit:
            await say("execution", f"{p.symbol}: exit signal ({reason}). Queuing simulated sell.", "report",
                      p.token_address, p.symbol)
            await queue_sell(p, reason)
    elif to_exit:
        await set_status("execution", controls.mode.lower(),
                         assignment=f"{len(to_exit)} exit signal(s) held: desk is {controls.mode}")
        return
    await set_status("execution", "idle", assignment="Monitoring open simulated positions")
