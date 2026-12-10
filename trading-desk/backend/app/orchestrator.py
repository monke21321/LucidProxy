"""The desk's autonomous loop: discovery -> research -> risk -> Head Trader -> Judge -> decision -> execution.

All loops check the control state every cycle. Pause/emergency stop bump `controls.epoch`; an evaluation
started under an older epoch aborts at its next checkpoint and its asyncio task is cancelled.
"""
import asyncio
import logging
import traceback
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select, update

from . import audit, db
from .agents import execution, head_trader, judge, optimizer, research, risk, risk_manager, trend
from .agents.base import say, set_all, set_status
from .agents.llm import get_llm
from .analytics.execution_math import max_position_usd
from .analytics.features import build_features
from .analytics.performance import json_safe
from .analytics.regime import detect_regime
from .config import get_settings
from .controls import controls
from .events import bus
from .market import sources
from .market.http import SourceUnavailable
from .notify import notify
from .strategies import active_strategy, params_of

log = logging.getLogger("orchestrator")
S = get_settings()


class Aborted(Exception):
    pass


class Desk:
    def __init__(self) -> None:
        self.tasks: list[asyncio.Task] = []
        self.current_eval: asyncio.Task | None = None
        self.regime: dict = {"label": "UNKNOWN", "reason": "no data yet"}
        self.last_discovery: datetime | None = None
        self.profiles: set[str] = set()
        self.movement_alerted: dict[str, float] = {}
        self.cycle_errors = 0
        self._cycle = 0
        self._phases: dict[str, str] = {}
        self.phase = "IDLE"
        controls.on_abort(self.abort_inflight)

    # ---------------- lifecycle ----------------
    def start(self) -> None:
        self.tasks = [asyncio.create_task(self._loop("discovery", S.discovery_interval, self.discover)),
                      asyncio.create_task(self._loop("pipeline", S.pipeline_interval, self.pipeline_tick)),
                      asyncio.create_task(self._loop("positions", S.position_interval, self.positions_tick, always=True)),
                      asyncio.create_task(self._loop("equity", S.equity_interval, self.equity_tick, always=True)),
                      asyncio.create_task(self._loop("optimizer", S.optimizer_interval, self.optimizer_tick, delay=120))]

    async def stop(self) -> None:
        for t in self.tasks:
            t.cancel()
        await self.abort_inflight()

    async def abort_inflight(self) -> None:
        t = self.current_eval
        if t and not t.done():
            t.cancel()
        await set_all(controls.mode.lower() if controls.mode != "RUNNING" else "idle",
                      assignment=f"Desk {controls.mode.replace('_', ' ').lower()}")

    async def _loop(self, name: str, interval: int, fn, always: bool = False, delay: int = 0) -> None:
        if delay:
            await asyncio.sleep(delay)
        while True:
            try:
                if always or controls.agents_active:
                    await fn()
            except asyncio.CancelledError:
                raise
            except Exception as e:
                self.cycle_errors += 1
                log.error("%s loop error: %s", name, traceback.format_exc())
                await notify("error", f"{name} loop error", f"{type(e).__name__}: {e}", "warning")
                await audit.record("system", "loop.error", {"loop": name, "error": f"{type(e).__name__}: {e}"})
            await asyncio.sleep(interval)

    PHASE_ORDER = ["SIMULATING", "EVALUATING", "ANALYZING", "SCANNING"]

    async def set_phase(self, loop: str, phase: str | None) -> None:
        """Tracks what the desk is actually doing right now, for the central AI status display."""
        if phase:
            self._phases[loop] = phase
        else:
            self._phases.pop(loop, None)
        await self.publish_phase()

    def current_phase(self) -> str:
        if controls.mode != "RUNNING":
            return {"PAUSED": "PAUSED", "EMERGENCY_STOPPED": "EMERGENCY STOP"}.get(controls.mode, "STOPPED")
        active = set(self._phases.values())
        return next((p for p in self.PHASE_ORDER if p in active), "IDLE")

    async def publish_phase(self) -> None:
        ph = self.current_phase()
        if ph != self.phase:
            self.phase = ph
            await bus.publish("phase", {"phase": ph})

    def checkpoint(self, epoch: int) -> None:
        if controls.epoch != epoch or not controls.agents_active:
            raise Aborted()

    # ---------------- discovery (Trend Analyst) ----------------
    async def discover(self) -> None:
        await self.set_phase("discovery", "SCANNING")
        try:
            await self._discover()
        finally:
            await self.set_phase("discovery", None)

    async def _discover(self) -> None:
        await set_status("trend", "working", assignment="Scanning new Pump.fun / PumpSwap launches")
        pools: list[dict] = []
        errors = []
        self._cycle += 1
        feeds = [sources.gt_new_pools, lambda: sources.gt_dex_pools("pump-fun"), lambda: sources.gt_dex_pools("pumpswap")]
        if self._cycle % 2 == 0:
            feeds.append(sources.gt_trending_pools)
        for fn in feeds:
            try:
                pools += await fn()
            except SourceUnavailable as e:
                errors.append(str(e))
        regime_sample = list(pools)
        # Brand-new launches have no history yet. Keep them on a watchlist and refresh them in batches
        # so they can be evaluated once they are old and liquid enough.
        async with db.session() as s:
            since = db.utcnow() - timedelta(hours=12)
            watch = (await s.execute(select(db.Token.pool_address).where(
                db.Token.status == "discovered", db.Token.first_seen >= since, db.Token.pool_address.is_not(None))
                .order_by(db.Token.last_updated.asc()).limit(60))).scalars().all()
            starred = (await s.execute(select(db.Token.pool_address).join(
                db.WatchlistItem, db.WatchlistItem.token_address == db.Token.address)
                .where(db.Token.pool_address.is_not(None)))).scalars().all()
        fresh = {p["pool_address"] for p in pools}
        watch = list(dict.fromkeys([w for w in list(starred) + list(watch) if w not in fresh]))[:90]
        if watch:
            try:
                pools += await sources.gt_multi_pools(watch)
            except SourceUnavailable as e:
                errors.append(str(e))
        try:
            self.profiles = {p["tokenAddress"] for p in await sources.ds_latest_profiles() if p.get("tokenAddress")}
        except SourceUnavailable as e:
            errors.append(str(e))
        fomo_addrs: set[str] = set()
        try:
            fomo_addrs = {x["token_address"] for x in await sources.fomo_trending()}
        except SourceUnavailable:
            pass  # reported as unavailable in /api/sources

        if regime_sample:
            self.regime = detect_regime(regime_sample)
            async with db.session() as s:
                last = (await s.execute(select(db.MarketRegime).order_by(db.MarketRegime.id.desc()).limit(1))).scalars().first()
                s.add(db.MarketRegime(label=self.regime["label"], details=self.regime))
                await s.commit()
            if last and last.label != self.regime["label"]:
                await notify("market", f"Market conditions: {last.label} -> {self.regime['label']}", self.regime["reason"], "info")
            await bus.publish("regime", self.regime)

        relevant = [p for p in pools if p["platform"] in ("pump.fun", "pumpswap") or p["token_address"].endswith("pump")]
        seen: dict[str, dict] = {}
        for p in relevant:
            if p["token_address"] not in seen or (p.get("liquidity_usd") or 0) > (seen[p["token_address"]].get("liquidity_usd") or 0):
                seen[p["token_address"]] = p
        for a in fomo_addrs:
            seen.setdefault(a, {"token_address": a, "platform": "fomo", "source": "fomo"})

        new_count, queued = 0, []
        now = db.utcnow()
        async with db.session() as s:
            for addr, p in seen.items():
                tok = await s.get(db.Token, addr)
                if tok is None:
                    tok = db.Token(address=addr, discovered_via=p.get("source"), first_seen=now, last_updated=now,
                                   status="discovered", evaluations_count=0)
                    s.add(tok)
                    new_count += 1
                tok.symbol = p.get("symbol") or tok.symbol
                tok.name = p.get("name") or tok.name
                tok.pool_address = p.get("pool_address") or tok.pool_address
                tok.dex = p.get("dex") or tok.dex
                tok.platform = p.get("platform") or tok.platform
                tok.pool_created_at = p.get("pool_created_at") or tok.pool_created_at
                if p.get("price_usd") is not None:
                    prev_price = tok.price_usd
                    tok.price_usd, tok.market_cap_usd = p["price_usd"], p.get("market_cap_usd")
                    tok.liquidity_usd = p.get("liquidity_usd")
                    tok.volume_h1, tok.volume_h24 = p["volume"].get("h1"), p["volume"].get("h24")
                    tok.market = json_safe({k: p.get(k) for k in ("volume", "price_change", "txns", "fdv_usd")})
                    tok.last_updated = now
                    t1 = (p.get("txns") or {}).get("h1") or {}
                    s.add(db.TokenSnapshot(token_address=addr, price_usd=p["price_usd"], market_cap_usd=p.get("market_cap_usd"),
                                           liquidity_usd=p.get("liquidity_usd"), volume_h1=tok.volume_h1,
                                           volume_h24=tok.volume_h24, holders=tok.holders, buys_h1=t1.get("buys"),
                                           sells_h1=t1.get("sells"), source=p.get("source")))
                    ch = (p.get("price_change") or {}).get("h1")
                    if ch is not None and (ch >= 200 or ch <= -60) and tok.evaluations_count > 0:
                        last = self.movement_alerted.get(addr, 0)
                        if abs(ch - last) > 50:
                            self.movement_alerted[addr] = ch
                            await notify("market", f"Major move: {tok.symbol} {ch:+.0f}% in 1h",
                                         f"Liquidity ${tok.liquidity_usd or 0:,.0f}", "warning")
                # pre-screen for full evaluation (cheap, before any Claude spend)
                if tok.status in ("discovered", "rejected") and self._prescreen(tok, p):
                    tok.status = "queued"
                    queued.append(tok.symbol or addr[:6])
            await s.commit()
        self.last_discovery = datetime.now(timezone.utc)
        msg = f"Scanned {len(pools)} live pools, {len(seen)} Pump.fun-family tokens ({new_count} new)."
        if queued:
            msg += f" Queued for research: {', '.join(queued[:6])}{'...' if len(queued) > 6 else ''}."
        if errors:
            msg += f" Data source problems: {'; '.join(errors)[:200]}"
        await say("trend", msg, "report")
        await set_status("trend", "idle", assignment="Waiting for next scan", finding=msg)
        await bus.publish("scanner", {"updated": len(seen)})

    def _prescreen(self, tok: db.Token, p: dict) -> bool:
        st = self._params or {}
        if tok.evaluations_count >= 3:
            return False
        if tok.last_evaluation_id and tok.last_updated and tok.status == "rejected":
            # only re-check a rejected token if it is still active much later
            if tok.evaluations_count and (db.utcnow() - (tok.first_seen.replace(tzinfo=timezone.utc))) < timedelta(minutes=30 * tok.evaluations_count):
                return False
        created = p.get("pool_created_at")
        if created:
            age = (datetime.now(timezone.utc) - created).total_seconds() / 60
            if age < st.get("min_age_minutes", 5) or age > st.get("max_age_minutes", 720):
                return False
        liq = p.get("liquidity_usd") or 0
        t = (p.get("txns") or {}).get("h1") or {}
        txs = (t.get("buys") or 0) + (t.get("sells") or 0)
        return liq >= st.get("min_liquidity_usd", 8000) * 0.5 and txs >= 20

    _params: dict | None = None

    # ---------------- evaluation pipeline ----------------
    async def pipeline_tick(self) -> None:
        st = await active_strategy()
        self._params = params_of(st)
        if self.current_eval and not self.current_eval.done():
            return
        async with db.session() as s:
            tok = (await s.execute(select(db.Token).where(db.Token.status == "queued")
                                   .order_by(db.Token.volume_h1.desc().nullslast()).limit(1))).scalars().first()
            if not tok:
                return
            tok.status = "evaluating"
            await s.commit()
            addr = tok.address
        self.current_eval = asyncio.create_task(self.evaluate(addr, self._params, controls.epoch))

    async def evaluate(self, addr: str, params: dict, epoch: int) -> None:
        ev_id = None
        await self.set_phase("pipeline", "ANALYZING")
        try:
            ev_id = await self._evaluate(addr, params, epoch)
        except (Aborted, asyncio.CancelledError):
            await self._finish(addr, ev_id, "cancelled", "Evaluation aborted: desk paused or stopped")
            if ev_id:
                await audit.record("system", "evaluation.aborted", {"evaluation": ev_id, "token": addr})
        except Exception as e:
            log.error("evaluation failed: %s", traceback.format_exc())
            await self._finish(addr, ev_id, "error", f"{type(e).__name__}: {e}")
            await notify("error", "Evaluation failed", f"{addr}: {type(e).__name__}: {e}", "warning")
        finally:
            await self.set_phase("pipeline", None)

    async def _finish(self, addr: str, ev_id: int | None, decision: str, note: str) -> None:
        async with db.session() as s:
            tok = await s.get(db.Token, addr)
            if tok and tok.status == "evaluating":
                tok.status = "error" if decision == "error" else "discovered"
            if ev_id:
                ev = await s.get(db.Evaluation, ev_id)
                if ev and ev.decision == "pending":
                    ev.decision = decision
                    ev.head_trader = {"explanation": note}
            await s.commit()
        await set_all("idle" if controls.agents_active else controls.mode.lower())

    async def collect_dossier(self, tok: db.Token) -> dict:
        d: dict = {"has_profile": tok.address in self.profiles, "errors": []}

        async def safe(key, coro):
            try:
                d[key] = await coro
            except SourceUnavailable as e:
                d[key] = None
                d["errors"].append(str(e))

        if tok.pool_address:
            await safe("pool", sources.gt_pool(tok.pool_address))
        await safe("info", sources.gt_token_info(tok.address))
        await safe("rc", sources.rc_report(tok.address))
        ds = None
        try:
            ds = (await sources.ds_tokens([tok.address])).get(tok.address)
        except SourceUnavailable as e:
            d["errors"].append(str(e))
        d["ds"] = ds
        if tok.pool_address:
            await safe("candles", sources.gt_ohlcv_minutes(tok.pool_address, limit=60))
            if d.get("candles"):
                await optimizer.store_candles(tok.pool_address, d["candles"])
        async with db.session() as s:
            snaps = (await s.execute(select(db.TokenSnapshot).where(db.TokenSnapshot.token_address == tok.address)
                                     .order_by(db.TokenSnapshot.ts))).scalars().all()
        d["snapshots"] = [{"ts": sn.ts.replace(tzinfo=timezone.utc), "holders": sn.holders, "liquidity": sn.liquidity_usd}
                          for sn in snaps]
        return d

    async def _evaluate(self, addr: str, params: dict, epoch: int) -> int:
        async with db.session() as s:
            tok = await s.get(db.Token, addr)
        sym = tok.symbol or addr[:6]
        await set_status("research", "working", assignment=f"Collecting on-chain and market data for {sym}")
        dossier = await self.collect_dossier(tok)
        self.checkpoint(epoch)
        f = build_features(dossier)
        rc = dossier.get("rc")
        async with db.session() as s:
            ev = db.Evaluation(token_address=addr, symbol=sym, strategy_id=params.get("_strategy_id"),
                               features=json_safe(f), price_at_eval=f.get("price_usd"), pool_address=tok.pool_address)
            s.add(ev)
            t = await s.get(db.Token, addr)
            t.holders = f.get("holders") or t.holders
            t.creator = f.get("creator") or t.creator
            t.evaluations_count += 1
            await s.commit()
            ev_id = ev.id
        await audit.record("system", "evaluation.started", {"evaluation": ev_id, "token": addr, "symbol": sym,
                                                             "data_gaps": f["data_gaps"], "source_errors": dossier["errors"]})

        # 1. Trend & Social Analyst
        await set_status("trend", "working", assignment=f"Scoring attention on {sym}")
        tr = await trend.run(f)
        self.checkpoint(epoch)
        await say("trend", f"{sym}: {tr['summary']}", "report", addr, sym, ev_id)
        await set_status("trend", "idle", finding=tr["summary"], score=tr["score"], score_label="popularity",
                         completed=True, llm_mode=tr["mode"])

        # 2. Research Analyst
        await set_status("research", "working", assignment=f"Researching {sym}: creator, history, peers")
        peers = await optimizer.peer_stats(f)
        rs = await research.run(f, rc, peers)
        self.checkpoint(epoch)
        await say("research", f"{sym}: {rs['headline']} {rs['creator_history']}", "report", addr, sym, ev_id)
        await set_status("research", "idle", finding=rs["headline"], score=rs["confidence"], score_label="confidence",
                         completed=True, llm_mode=rs["mode"])

        # 3. Risk Analyst
        await set_status("risk", "working", assignment=f"Checking {sym} for rug and manipulation risk")
        rk = await risk.run(f)
        self.checkpoint(epoch)
        await say("risk", f"{sym}: {rk['summary']}", "report", addr, sym, ev_id)
        await set_status("risk", "idle", finding=rk["summary"], score=rk["score"], score_label="risk",
                         completed=True, llm_mode=rk["mode"])

        # 4. Findings submitted to the Head Trader
        await set_status("head_trader", "working", assignment=f"Collecting the team's findings on {sym}")
        await say("head_trader", f"{sym}: received reports. Popularity {tr['score']:.0f}, risk {rk['score']:.0f}, "
                  f"research confidence {rs['confidence']}. Sending to the Strategist for a trade plan and independent review.", "report", addr, sym, ev_id)

        # 5. Strategist: trade plan + independent review
        await self.set_phase("pipeline", "EVALUATING")
        async with db.session() as s:
            snap = await execution.portfolio_snapshot(s)
        size_usd = max_position_usd(snap["equity"], params["position_size_pct"], f.get("liquidity_usd"), snap["cash"])
        await set_status("judge", "working", assignment=f"Building a trade plan for {sym} and reviewing it")
        jd = await judge.run(f, tr, rs, rk, params, size_usd)
        self.checkpoint(epoch)
        for d in jd["disagreements"]:
            await say("judge", f"{sym}: disagreement ({d['type']}): {d['detail']}", "challenge", addr, sym, ev_id)
        for c in jd.get("challenges", [])[:3]:
            await say("judge", f"{sym}: challenge: {c}", "challenge", addr, sym, ev_id)
        verdict_text = (f"Opportunity rejected: {'; '.join(jd['vetoes'][:2])}." if jd["veto"]
                        else f"Plan approved for Claude's decision. Reward/risk {jd['economics']['reward_risk']} after "
                             f"{jd['economics']['round_trip_cost_pct']}% estimated round-trip costs.")
        await say("judge", f"{sym}: {verdict_text}", "decision", addr, sym, ev_id)
        await set_status("judge", "idle", finding=verdict_text, score=jd["economics"]["reward_risk"],
                         score_label="reward/risk", completed=True, llm_mode=jd["mode"])

        # 6. Risk Manager: desk-wide limits (also caps the size)
        await set_status("risk_manager", "working", assignment=f"Checking simulation limits for {sym}")
        block, size_usd, rm = await risk_manager.pre_trade_check(addr, size_usd, rk["score"], sym)
        self.checkpoint(epoch)

        # 7. Claude's decision

        async with db.session() as s:
            closed = (await s.execute(select(db.Position).where(db.Position.status == "closed")
                                      .order_by(db.Position.closed_at))).scalars().all()
            ev_ids = [p.evaluation_id for p in closed[-10:] if p.evaluation_id]
            evs = {e.id: e for e in (await s.execute(select(db.Evaluation).where(db.Evaluation.id.in_(ev_ids)))).scalars()} if ev_ids else {}
        memory = optimizer.desk_memory(closed, evs)
        await set_status("head_trader", "working", assignment=f"Deciding on {sym}")
        ht = await head_trader.run(f, tr, rs, rk, jd, memory, self.regime, params, block)
        self.checkpoint(epoch)
        ht["risk_manager"] = rm
        decision = ht["decision"]
        recs = {"trend": tr.get("stance"), "research": rs.get("stance"), "risk": rk.get("stance"),
                "judge": jd["verdict"], "risk_manager": "approve" if rm["passed"] else "reject", "head_trader": decision}
        async with db.session() as s:
            ev = await s.get(db.Evaluation, ev_id)
            ev.trend, ev.research, ev.risk = json_safe(tr), json_safe(rs), json_safe(rk)
            ev.judge, ev.head_trader = json_safe(jd), json_safe(ht)
            ev.disagreements = jd["disagreements"]
            ev.decision = decision
            ev.popularity_score, ev.risk_score = tr["score"], rk["score"]
            t = await s.get(db.Token, addr)
            t.popularity_score, t.risk_score = tr["score"], rk["score"]
            t.last_evaluation_id = ev_id
            t.recommendations = recs
            t.status = "approved" if decision == "buy" else "rejected"
            await s.commit()
        await audit.record("head_trader", "evaluation.decided",
                           {"evaluation": ev_id, "token": addr, "symbol": sym, "decision": decision, "judge_veto": jd["veto"],
                            "risk": rk["score"], "popularity": tr["score"], "modes": {"trend": tr["mode"], "research": rs["mode"],
                            "risk": rk["mode"], "judge": jd["mode"], "head_trader": ht["mode"]}})
        head_text = (f"{sym}: Simulated trade AUTHORIZED at {ht['size_fraction']:.0%} of standard size. {ht['explanation']}"
                     if decision == "buy" else f"{sym}: No simulated trade authorized. {ht['explanation']}")
        await say("head_trader", head_text, "decision", addr, sym, ev_id)
        await set_status("head_trader", "idle", finding=head_text, score=ht.get("confidence"), score_label="confidence",
                         completed=True, llm_mode=ht["mode"])
        await bus.publish("evaluation", {"id": ev_id, "token": addr, "symbol": sym, "decision": decision})

        if decision == "buy":
            await self.set_phase("pipeline", "SIMULATING")
            await notify("opportunity", f"Opportunity approved: {sym}",
                         f"Risk {rk['score']:.0f}, popularity {tr['score']:.0f}. {ht['explanation'][:200]}", "success")
            usd = size_usd * ht["size_fraction"]
            self.checkpoint(epoch)
            await set_status("execution", "working", assignment=f"Preparing simulated entry in {sym}")
            pid = await execution.queue_buy(ev_id, addr, sym, tok.pool_address, f.get("dex"), usd, params, epoch,
                                            ht["explanation"][:500])
            if pid:
                await say("execution", f"{sym}: simulated buy of ${usd:,.2f} queued; will fill on the next fresh quote.",
                          "report", addr, sym, ev_id)
        elif tr["score"] >= 60:
            await notify("rejection", f"Rejected: {sym}", ht["explanation"][:300], "info")
        return ev_id

    # ---------------- positions / equity / optimizer ----------------
    async def positions_tick(self) -> None:
        await self.publish_phase()
        async with db.session() as s:
            busy = (await s.execute(select(func.count()).select_from(db.PendingAction)
                                    .where(db.PendingAction.status == "pending"))).scalar_one()
            busy += (await s.execute(select(func.count()).select_from(db.Position)
                                     .where(db.Position.status == "open"))).scalar_one()
        if busy:
            await self.set_phase("positions", "SIMULATING")
        try:
            if controls.agents_active:
                await execution.process_pending()
            st = await active_strategy()
            await execution.monitor_positions({st.id: params_of(st)})
        finally:
            await self.set_phase("positions", None)

    async def equity_tick(self) -> None:
        async with db.session() as s:
            snap = await execution.portfolio_snapshot(s)
            s.add(db.EquitySnapshot(equity=snap["equity"], cash=snap["cash"], positions_value=snap["positions_value"]))
            await s.commit()
        await bus.publish("equity", snap)
        await risk_manager.periodic_check(snap)

    async def optimizer_tick(self) -> None:
        st = await active_strategy()
        await optimizer.run_cycle(st)


desk = Desk()


async def recover_after_restart() -> None:
    """Make persisted state consistent after a restart."""
    async with db.session() as s:
        await s.execute(update(db.Token).where(db.Token.status == "evaluating").values(status="discovered"))
        await s.execute(update(db.Evaluation).where(db.Evaluation.decision == "pending")
                        .values(decision="cancelled", head_trader={"explanation": "interrupted by restart"}))
        res = await s.execute(update(db.PendingAction).where(db.PendingAction.status == "pending", db.PendingAction.kind == "buy")
                              .values(status="cancelled", resolved_at=db.utcnow(), note="stale after restart"))
        await s.commit()
    if res.rowcount:
        await audit.record("system", "restart.cancelled_stale_buys", {"count": res.rowcount})
