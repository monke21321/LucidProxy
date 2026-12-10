"""Adapters for public market data. Field names follow each API's documented JSON."""
from datetime import datetime
from typing import Any

from ..config import get_settings
from .http import Source, SourceUnavailable, client

S = get_settings()

gecko = Source("GeckoTerminal", "New pools, pool stats, token security info, holders, OHLCV candles", per_minute=20)
dexscreener = Source("DexScreener", "Pair prices, liquidity, socials, boosts (paid promotion), new token profiles", per_minute=200)
rugcheck = Source("RugCheck", "Mint/freeze authority, top holders, insider networks, creator history, LP locks", per_minute=20)
fomo = Source("Fomo", "Fomo (fomo.family) social trading app. No public API is known", per_minute=10)
fomo.status.configured = bool(S.fomo_api_url)

ALL_SOURCES = [gecko, dexscreener, rugcheck, fomo]


def f(x: Any) -> float | None:
    try:
        if x is None or x == "":
            return None
        return float(x)
    except (TypeError, ValueError):
        return None


def parse_dt(x: str | None) -> datetime | None:
    if not x:
        return None
    try:
        return datetime.fromisoformat(x.replace("Z", "+00:00"))
    except ValueError:
        return None


def platform_for_dex(dex: str | None) -> str:
    d = (dex or "").lower().replace("_", "-")
    if d in ("pump-fun", "pumpfun"):
        return "pump.fun"
    if "pumpswap" in d or "pump-swap" in d:
        return "pumpswap"
    return "other"


# ---------------- GeckoTerminal ----------------

def _normalize_gt_pool(p: dict, included: dict[str, dict]) -> dict | None:
    a = p.get("attributes", {})
    rel = p.get("relationships", {})
    base_id = (rel.get("base_token", {}).get("data") or {}).get("id", "")
    dex_id = (rel.get("dex", {}).get("data") or {}).get("id")
    if not base_id.startswith("solana_"):
        return None
    token_address = base_id.split("_", 1)[1]
    tok = included.get(base_id, {})
    tx = a.get("transactions") or {}
    vol = a.get("volume_usd") or {}
    pc = a.get("price_change_percentage") or {}

    def txw(w):
        t = tx.get(w) or {}
        return {k: t.get(k) for k in ("buys", "sells", "buyers", "sellers")}

    name = a.get("name") or ""
    return {
        "token_address": token_address,
        "pool_address": a.get("address"),
        "dex": dex_id,
        "platform": platform_for_dex(dex_id),
        "symbol": tok.get("symbol") or name.split(" / ")[0],
        "name": tok.get("name"),
        "pool_created_at": parse_dt(a.get("pool_created_at")),
        "price_usd": f(a.get("base_token_price_usd")),
        "fdv_usd": f(a.get("fdv_usd")),
        "market_cap_usd": f(a.get("market_cap_usd")) or f(a.get("fdv_usd")),
        "liquidity_usd": f(a.get("reserve_in_usd")),
        "volume": {w: f(vol.get(w)) for w in ("m5", "m15", "m30", "h1", "h6", "h24")},
        "price_change": {w: f(pc.get(w)) for w in ("m5", "m15", "m30", "h1", "h6", "h24")},
        "txns": {w: txw(w) for w in ("m5", "m15", "m30", "h1", "h6", "h24")},
        "source": "geckoterminal",
    }


async def gt_pools(path: str, pages: int = 1) -> list[dict]:
    out: list[dict] = []
    for page in range(1, pages + 1):
        data = await gecko.get_json(client(), f"{S.geckoterminal_base}{path}",
                                    params={"include": "base_token,dex", "page": page})
        included = {i["id"]: i.get("attributes", {}) for i in (data.get("included") or [])}
        for p in data.get("data") or []:
            n = _normalize_gt_pool(p, included)
            if n:
                out.append(n)
    return out


async def gt_new_pools(pages: int = 1) -> list[dict]:
    return await gt_pools("/networks/solana/new_pools", pages)


async def gt_trending_pools() -> list[dict]:
    return await gt_pools("/networks/solana/trending_pools", 1)


async def gt_dex_pools(dex: str) -> list[dict]:
    """Most active pools on a DEX (e.g. pump-fun bonding curves, pumpswap)."""
    return await gt_pools(f"/networks/solana/dexes/{dex}/pools", 1)


async def gt_multi_pools(pool_addresses: list[str]) -> list[dict]:
    """Refresh up to 30 pools per request."""
    out: list[dict] = []
    for i in range(0, len(pool_addresses), 30):
        chunk = pool_addresses[i:i + 30]
        data = await gecko.get_json(client(), f"{S.geckoterminal_base}/networks/solana/pools/multi/{','.join(chunk)}",
                                    params={"include": "base_token,dex"})
        included = {x["id"]: x.get("attributes", {}) for x in (data.get("included") or [])}
        for p in data.get("data") or []:
            n = _normalize_gt_pool(p, included)
            if n:
                out.append(n)
    return out


async def gt_pool(pool_address: str) -> dict | None:
    data = await gecko.get_json(client(), f"{S.geckoterminal_base}/networks/solana/pools/{pool_address}",
                                params={"include": "base_token,dex"}, allow_404=True)
    if not data:
        return None
    included = {i["id"]: i.get("attributes", {}) for i in (data.get("included") or [])}
    return _normalize_gt_pool(data["data"], included)


async def gt_token_info(token_address: str) -> dict | None:
    data = await gecko.get_json(client(), f"{S.geckoterminal_base}/networks/solana/tokens/{token_address}/info",
                                allow_404=True)
    if not data:
        return None
    a = data.get("data", {}).get("attributes", {})
    holders = a.get("holders") or {}
    return {
        "name": a.get("name"), "symbol": a.get("symbol"),
        "holders_count": holders.get("count"),
        "holders_distribution": holders.get("distribution_percentage"),
        "mint_authority": a.get("mint_authority"),
        "freeze_authority": a.get("freeze_authority"),
        "is_honeypot": a.get("is_honeypot"),
        "developer_address": a.get("developer_address"),
        "developer_holding_pct": f(a.get("developer_holding_percentage")),
        "launchpad": a.get("launchpad_details"),
        "gt_score": f(a.get("gt_score")),
        "websites": a.get("websites") or [],
        "twitter": a.get("twitter_handle"),
        "telegram": a.get("telegram_handle"),
        "description": a.get("description"),
        "categories": a.get("categories") or [],
    }


TIMEFRAMES = {"1m": ("minute", 1), "5m": ("minute", 5), "15m": ("minute", 15), "1h": ("hour", 1),
              "4h": ("hour", 4), "1d": ("day", 1)}


async def gt_ohlcv(pool_address: str, tf: str = "1m", limit: int = 300) -> list[list[float]]:
    period, agg = TIMEFRAMES.get(tf, TIMEFRAMES["1m"])
    data = await gecko.get_json(client(), f"{S.geckoterminal_base}/networks/solana/pools/{pool_address}/ohlcv/{period}",
                                params={"aggregate": agg, "limit": limit, "currency": "usd"}, allow_404=True)
    if not data:
        return []
    rows = (data.get("data") or {}).get("attributes", {}).get("ohlcv_list") or []
    return sorted([[float(x) for x in r] for r in rows], key=lambda r: r[0])


async def gt_ohlcv_minutes(pool_address: str, limit: int = 300, before_ts: int | None = None) -> list[list[float]]:
    params: dict[str, Any] = {"aggregate": 1, "limit": limit, "currency": "usd"}
    if before_ts:
        params["before_timestamp"] = before_ts
    data = await gecko.get_json(client(), f"{S.geckoterminal_base}/networks/solana/pools/{pool_address}/ohlcv/minute",
                                params=params, allow_404=True)
    if not data:
        return []
    rows = (data.get("data") or {}).get("attributes", {}).get("ohlcv_list") or []
    return sorted([[float(x) for x in r] for r in rows], key=lambda r: r[0])


# ---------------- DexScreener ----------------

def _normalize_ds_pair(p: dict) -> dict:
    info = p.get("info") or {}
    txns = p.get("txns") or {}
    return {
        "token_address": (p.get("baseToken") or {}).get("address"),
        "symbol": (p.get("baseToken") or {}).get("symbol"),
        "name": (p.get("baseToken") or {}).get("name"),
        "pool_address": p.get("pairAddress"),
        "dex": p.get("dexId"),
        "price_usd": f(p.get("priceUsd")),
        "liquidity_usd": f((p.get("liquidity") or {}).get("usd")),
        "market_cap_usd": f(p.get("marketCap")) or f(p.get("fdv")),
        "fdv_usd": f(p.get("fdv")),
        "volume": {w: f((p.get("volume") or {}).get(w)) for w in ("m5", "h1", "h6", "h24")},
        "price_change": {w: f((p.get("priceChange") or {}).get(w)) for w in ("m5", "h1", "h6", "h24")},
        "txns": {w: {"buys": (txns.get(w) or {}).get("buys"), "sells": (txns.get(w) or {}).get("sells")}
                 for w in ("m5", "h1", "h6", "h24")},
        "pair_created_at": p.get("pairCreatedAt"),
        "socials": [s.get("type") for s in info.get("socials") or [] if s.get("type")],
        "websites": [w.get("url") for w in info.get("websites") or []],
        "boosts_active": (p.get("boosts") or {}).get("active"),
        "url": p.get("url"),
        "source": "dexscreener",
    }


async def ds_tokens(addresses: list[str]) -> dict[str, dict]:
    """Best (highest-liquidity) pair per token address. Up to 30 addresses per call."""
    out: dict[str, dict] = {}
    for i in range(0, len(addresses), 30):
        chunk = addresses[i:i + 30]
        data = await dexscreener.get_json(client(), f"{S.dexscreener_base}/tokens/v1/solana/{','.join(chunk)}")
        for p in data or []:
            n = _normalize_ds_pair(p)
            addr = n["token_address"]
            if not addr:
                continue
            if addr not in out or (n["liquidity_usd"] or 0) > (out[addr]["liquidity_usd"] or 0):
                out[addr] = n
    return out


async def ds_latest_profiles() -> list[dict]:
    data = await dexscreener.get_json(client(), f"{S.dexscreener_base}/token-profiles/latest/v1")
    return [d for d in (data or []) if d.get("chainId") == "solana"]


async def ds_latest_boosts() -> list[dict]:
    data = await dexscreener.get_json(client(), f"{S.dexscreener_base}/token-boosts/latest/v1")
    return [d for d in (data or []) if d.get("chainId") == "solana"]


# ---------------- RugCheck ----------------

async def rc_report(token_address: str) -> dict | None:
    data = await rugcheck.get_json(client(), f"{S.rugcheck_base}/tokens/{token_address}/report", allow_404=True)
    if not data:
        return None
    known = data.get("knownAccounts") or {}
    amm_owners = {k for k, v in known.items() if (v or {}).get("type") in ("AMM", "LOCKER")}
    market_pools = {m.get("pubkey") for m in data.get("markets") or []}
    holders = []
    for h in data.get("topHolders") or []:
        is_pool = h.get("owner") in amm_owners or h.get("owner") in market_pools or h.get("address") in amm_owners
        holders.append({"owner": h.get("owner"), "pct": f(h.get("pct")) or 0.0,
                        "insider": bool(h.get("insider")), "is_pool": bool(is_pool)})
    creator_tokens = data.get("creatorTokens") or []
    token = data.get("token") or {}
    return {
        "creator": data.get("creator"),
        "creator_balance": data.get("creatorBalance"),
        "supply": token.get("supply"),
        "decimals": token.get("decimals"),
        "mint_authority": data.get("mintAuthority"),
        "freeze_authority": data.get("freezeAuthority"),
        "top_holders": holders,
        "risks": [{"name": r.get("name"), "level": r.get("level"), "score": r.get("score"),
                   "description": r.get("description"), "value": r.get("value")} for r in data.get("risks") or []],
        "score_normalised": f(data.get("score_normalised")),
        "rugged": bool(data.get("rugged")),
        "total_holders": data.get("totalHolders"),
        "insiders_detected": data.get("graphInsidersDetected") or 0,
        "insider_networks": len(data.get("insiderNetworks") or []),
        "total_market_liquidity": f(data.get("totalMarketLiquidity")),
        "lp_locked_pct": max([f((m.get("lp") or {}).get("lpLockedPct")) or 0.0 for m in data.get("markets") or []] or [0.0]),
        "transfer_fee_pct": f((data.get("transferFee") or {}).get("pct")),
        "mutable_metadata": bool((data.get("tokenMeta") or {}).get("mutable")),
        "creator_tokens": [{"mint": t.get("mint"), "created_at": t.get("createdAt"),
                            "market_cap": f(t.get("marketCap"))} for t in creator_tokens][:50],
        "creator_tokens_known": data.get("creatorTokens") is not None,
        "launchpad": (data.get("launchpad") or {}).get("name"),
        "detected_at": data.get("detectedAt"),
    }


# ---------------- Fomo ----------------

async def fomo_trending() -> list[dict]:
    """Fomo (fomo.family) has no documented public API. If FOMO_API_URL is set we expect it to return
    a JSON list of objects with a Solana `address` (mint) field; otherwise the source is reported as
    unavailable and nothing is fabricated."""
    if not S.fomo_api_url:
        fomo.status.ok = None
        fomo.status.last_error = "Not configured: Fomo publishes no public API. Set FOMO_API_URL if you have one."
        raise SourceUnavailable("Fomo not configured")
    data = await fomo.get_json(client(), S.fomo_api_url)
    items = data if isinstance(data, list) else (data or {}).get("data") or []
    return [{"token_address": i.get("address") or i.get("mint")} for i in items if (i.get("address") or i.get("mint"))]


__all__ = ["SourceUnavailable", "ALL_SOURCES", "gt_new_pools", "gt_trending_pools", "gt_dex_pools", "gt_multi_pools", "gt_pool", "gt_token_info",
           "gt_ohlcv_minutes", "ds_tokens", "ds_latest_profiles", "ds_latest_boosts", "rc_report", "fomo_trending"]
