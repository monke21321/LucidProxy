"""Turn raw market data into the measurable features the agents reason over.

Missing inputs stay None and are listed in `data_gaps`; agents treat gaps as risk, not as safety.
"""
import math
import statistics
from datetime import datetime, timezone


def _num(x):
    return x if isinstance(x, (int, float)) and not (isinstance(x, float) and math.isnan(x)) else None


def candle_stats(candles: list[list[float]]) -> dict:
    """candles: [[ts, o, h, l, c, v], ...] ascending, 1-minute."""
    if len(candles) < 3:
        return {"candles": len(candles)}
    closes = [c[4] for c in candles if c[4] > 0]
    if len(closes) < 3:
        return {"candles": len(candles)}
    rets = [math.log(closes[i] / closes[i - 1]) for i in range(1, len(closes)) if closes[i - 1] > 0]

    def ret(n):
        return (closes[-1] / closes[-n - 1] - 1) * 100 if len(closes) > n else None

    # slope of log price per minute over the last 30 bars
    tail = [math.log(c) for c in closes[-30:]]
    n = len(tail)
    xs = list(range(n))
    xm, ym = sum(xs) / n, sum(tail) / n
    denom = sum((x - xm) ** 2 for x in xs) or 1
    slope = sum((x - xm) * (y - ym) for x, y in zip(xs, tail)) / denom
    peak = max(closes)
    vols = [c[5] for c in candles]
    recent_vol = sum(vols[-5:])
    prior_vol = sum(vols[-20:-5]) / 3 if len(vols) >= 20 else None
    def ma(n):
        return sum(closes[-n:]) / n if len(closes) >= n else None
    ma7, ma25 = ma(7), ma(25)
    trend = None
    if ma7 and ma25:
        trend = "bullish" if closes[-1] > ma7 > ma25 else "bearish" if closes[-1] < ma7 < ma25 else "mixed"
    return {
        "candles": len(candles),
        "ma7": ma7, "ma25": ma25, "ma_trend": trend,
        "price_vs_ma25_pct": (closes[-1] / ma25 - 1) * 100 if ma25 else None,
        "ret_5m": ret(5), "ret_15m": ret(15), "ret_30m": ret(30),
        "slope_pct_per_min": (math.exp(slope) - 1) * 100,
        "volatility_1m_pct": statistics.pstdev(rets) * 100 if len(rets) > 2 else None,
        "drawdown_from_peak_pct": (closes[-1] / peak - 1) * 100,
        "volume_5m_vs_prior": (recent_vol / prior_vol) if prior_vol else None,
    }


def build_features(dossier: dict) -> dict:
    pool = dossier.get("pool") or {}
    ds = dossier.get("ds") or {}
    info = dossier.get("info") or {}
    rc = dossier.get("rc") or {}
    snaps = dossier.get("snapshots") or []
    now = datetime.now(timezone.utc)
    gaps: list[str] = []

    created = pool.get("pool_created_at")
    if created is None and ds.get("pair_created_at"):
        created = datetime.fromtimestamp(ds["pair_created_at"] / 1000, tz=timezone.utc)
    age_min = (now - created).total_seconds() / 60 if created else None
    if age_min is None:
        gaps.append("token age")

    price = pool.get("price_usd") or ds.get("price_usd")
    liq = pool.get("liquidity_usd") or ds.get("liquidity_usd")
    mcap = pool.get("market_cap_usd") or ds.get("market_cap_usd")
    if liq is None:
        gaps.append("liquidity")
    if mcap is None:
        gaps.append("market cap")

    vol = pool.get("volume") or ds.get("volume") or {}
    tx = pool.get("txns") or {}
    h1 = tx.get("h1") or (ds.get("txns") or {}).get("h1") or {}
    m5 = tx.get("m5") or (ds.get("txns") or {}).get("m5") or {}
    buys, sells = h1.get("buys") or 0, h1.get("sells") or 0
    buyers, sellers = h1.get("buyers"), h1.get("sellers")
    traders = (buyers or 0) + (sellers or 0)
    txs = buys + sells
    vol_h1 = vol.get("h1")
    vol_m5 = vol.get("m5")
    if buyers is None:
        gaps.append("unique trader counts")

    # holders: prefer RugCheck count, then GeckoTerminal
    holders = rc.get("total_holders") or info.get("holders_count")
    if not holders:
        gaps.append("holder count")
    holder_growth = None
    hist = [(sn["ts"], sn["holders"]) for sn in snaps if sn.get("holders")]
    if holders and hist:
        t0, h0 = hist[0]
        hours = (now - t0).total_seconds() / 3600
        if hours >= 0.05 and h0:
            holder_growth = (holders - h0) / hours

    # suspicious liquidity changes: compare with the highest liquidity the desk recorded in the last 2 hours
    liq_change = None
    recent_liq = [sn["liquidity"] for sn in snaps if sn.get("liquidity") and (now - sn["ts"]).total_seconds() < 7200]
    if liq and recent_liq:
        liq_change = (liq / max(recent_liq) - 1) * 100

    top = [h for h in rc.get("top_holders") or [] if not h.get("is_pool")]
    top10 = sum(h["pct"] for h in top[:10]) if top else None
    top1 = top[0]["pct"] if top else None
    insider_pct = sum(h["pct"] for h in top if h.get("insider")) if top else None
    if not rc:
        gaps.append("RugCheck security report")
    if not info:
        gaps.append("GeckoTerminal token security info")

    supply = rc.get("supply") or 0
    creator_pct = None
    if rc.get("creator_balance") is not None and supply:
        creator_pct = rc["creator_balance"] / supply * 100
    elif info.get("developer_holding_pct") is not None:
        creator_pct = info["developer_holding_pct"]

    risks = rc.get("risks") or []
    launch = info.get("launchpad") or {}
    cs = candle_stats(dossier.get("candles") or [])
    if cs.get("candles", 0) < 3:
        gaps.append("price candles")

    socials = set(ds.get("socials") or [])
    if info.get("twitter"):
        socials.add("twitter")
    if info.get("telegram"):
        socials.add("telegram")
    websites = len(set((ds.get("websites") or []) + (info.get("websites") or [])))

    return {
        "symbol": pool.get("symbol") or ds.get("symbol") or info.get("symbol"),
        "name": pool.get("name") or ds.get("name") or info.get("name"),
        "platform": pool.get("platform"),
        "dex": pool.get("dex") or ds.get("dex"),
        "age_minutes": _num(age_min),
        "price_usd": price,
        "liquidity_usd": liq,
        "market_cap_usd": mcap,
        "liq_to_mcap": (liq / mcap) if liq and mcap else None,
        "liquidity_change_pct": liq_change,
        "volume_m5": vol_m5, "volume_h1": vol_h1, "volume_h24": vol.get("h24"),
        "volume_acceleration": (vol_m5 * 12 / vol_h1) if vol_m5 is not None and vol_h1 else None,
        "price_change_m5": (pool.get("price_change") or ds.get("price_change") or {}).get("m5"),
        "price_change_h1": (pool.get("price_change") or ds.get("price_change") or {}).get("h1"),
        "buys_h1": buys, "sells_h1": sells, "buyers_h1": buyers, "sellers_h1": sellers,
        "buys_m5": m5.get("buys"), "sells_m5": m5.get("sells"),
        "buy_ratio_h1": buys / txs if txs else None,
        "tx_per_trader_h1": txs / traders if traders else None,
        "holders": holders,
        "holder_growth_per_hour": holder_growth,
        "top10_pct": top10, "top1_pct": top1, "insider_pct": insider_pct,
        "insiders_detected": rc.get("insiders_detected"),
        "insider_networks": rc.get("insider_networks"),
        "creator": rc.get("creator") or info.get("developer_address"),
        "creator_pct": creator_pct,
        "creator_prev_tokens": len(rc.get("creator_tokens") or []) if rc.get("creator_tokens_known") else None,
        "mint_authority": rc.get("mint_authority") if rc else info.get("mint_authority"),
        "freeze_authority": rc.get("freeze_authority") if rc else info.get("freeze_authority"),
        "is_honeypot": info.get("is_honeypot"),
        "rugged": rc.get("rugged"),
        "rugcheck_score": rc.get("score_normalised"),
        "rugcheck_danger": [r["name"] for r in risks if r.get("level") == "danger"],
        "rugcheck_warn": [r["name"] for r in risks if r.get("level") == "warn"],
        "transfer_fee_pct": rc.get("transfer_fee_pct"),
        "mutable_metadata": rc.get("mutable_metadata"),
        "lp_locked_pct": rc.get("lp_locked_pct"),
        "graduation_pct": launch.get("graduation_percentage"),
        "graduated": launch.get("completed"),
        "socials": sorted(socials),
        "websites": websites,
        "dexscreener_boosts": ds.get("boosts_active"),
        "has_paid_profile": dossier.get("has_profile", False),
        "gt_score": info.get("gt_score"),
        **{f"candle_{k}": v for k, v in cs.items()},
        "data_gaps": gaps,
    }
