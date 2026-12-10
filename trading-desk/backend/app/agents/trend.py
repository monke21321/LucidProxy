"""Scout AI (internal key "trend"): finds emerging tokens, tracks volume and unusual activity. Produces a popularity score 0-100 and an organic-attention check."""
import math

from .common import SHARED_RULES, AnalystReview, clamp, compact_features
from .llm import get_llm


def quant_popularity(f: dict) -> dict:
    comps: dict[str, dict] = {}
    gaps = []

    def add(name, weight, value, note):
        comps[name] = {"weight": weight, "value": round(value, 3) if value is not None else None,
                       "points": round(weight * value, 1) if value is not None else 0.0, "note": note}
        if value is None:
            gaps.append(name)

    txs = (f.get("buys_h1") or 0) + (f.get("sells_h1") or 0)
    add("trading_activity", 20, clamp(math.log10(txs + 1) / 3), f"{txs} trades in the last hour")
    b = f.get("buyers_h1")
    add("unique_buyers", 15, clamp(math.log10(b + 1) / 2.5) if b is not None else None,
        f"{b} unique buyers in the last hour" if b is not None else "unique buyer count unavailable")
    acc = f.get("volume_acceleration")
    add("volume_acceleration", 15, clamp((acc - 0.5) / 2.5) if acc is not None else None,
        f"last-5m volume pace is {acc:.2f}x the hourly average" if acc is not None else "volume pace unavailable")
    br = f.get("buy_ratio_h1")
    add("buy_pressure", 10, clamp((br - 0.4) / 0.3) if br is not None else None,
        f"{br*100:.0f}% of trades are buys" if br is not None else "buy/sell split unavailable")
    ch = f.get("price_change_h1")
    slope = f.get("candle_slope_pct_per_min")
    mom = None
    if ch is not None or slope is not None:
        mom = 0.6 * clamp((ch or 0) / 100) + 0.4 * clamp((slope or 0) / 2)
    add("momentum", 15, mom, f"1h price change {ch:+.1f}%" if ch is not None else "price change unavailable")
    hg = f.get("holder_growth_per_hour")
    holders = f.get("holders")
    hv = clamp(hg / 200) if hg is not None else (clamp(math.log10(holders + 1) / 3) * 0.6 if holders else None)
    add("holder_growth", 15, hv,
        f"+{hg:.0f} holders/hour" if hg is not None else (f"{holders} holders (growth not yet measured)" if holders else "holder data unavailable"))
    socials = f.get("socials") or []
    sv = clamp(len(socials) / 3 + (0.2 if f.get("websites") else 0))
    add("community_presence", 10, sv, f"socials listed: {', '.join(socials) or 'none'}; websites: {f.get('websites') or 0}")

    score = sum(c["points"] for c in comps.values())

    # organic vs manufactured attention
    flags = []
    organic = 100.0
    tpt = f.get("tx_per_trader_h1")
    if tpt is not None and tpt > 6:
        organic -= 35
        flags.append(f"{tpt:.1f} trades per wallet suggests bot or wash trading")
    if b is not None and b < 15 and txs > 100:
        organic -= 25
        flags.append("high trade count from very few buyers")
    if f.get("dexscreener_boosts"):
        organic -= 15
        flags.append(f"paid DexScreener boosts active ({f['dexscreener_boosts']}); attention is partly purchased")
    if f.get("has_paid_profile"):
        flags.append("has a paid DexScreener token profile")
    if (f.get("insider_pct") or 0) > 10:
        organic -= 20
        flags.append(f"insider wallets hold {f['insider_pct']:.1f}% of supply")
    organic = clamp(organic, 0, 100)
    return {"score": round(clamp(score, 0, 100), 1), "components": comps, "organic_score": organic,
            "manipulation_flags": flags, "gaps": gaps,
            "social_mentions": {"status": "unavailable",
                                "note": "No social media API is configured, so mention counts are not measured."}}


SYSTEM = SHARED_RULES + (
    " You are Scout AI. You find emerging meme coins and judge whether attention, volume and unusual activity on a "
    "token are real and growing, "
    "and whether it looks organic or manufactured (bots, wash trades, paid boosts). Review the quantitative "
    "popularity model and adjust it only when the data clearly justifies it."
)


async def run(features: dict) -> dict:
    q = quant_popularity(features)
    out = {**q, "mode": "quant", "stance": None, "summary": None, "key_findings": []}
    review, why = await get_llm().structured(
        system=SYSTEM, payload={"features": compact_features(features), "quant_model": q}, schema=AnalystReview)
    if review:
        adj = max(-15, min(15, review.score_adjustment))
        out.update(score=round(clamp(q["score"] + adj, 0, 100), 1), mode="claude", stance=review.stance,
                   summary=review.summary, key_findings=review.key_findings, llm_adjustment=adj)
    else:
        out["llm_unavailable"] = why
        s = q["score"]
        out["stance"] = "pursue" if s >= 65 and q["organic_score"] >= 60 else ("caution" if s >= 40 else "avoid")
        top = sorted(q["components"].items(), key=lambda kv: -kv[1]["points"])[:2]
        out["summary"] = (f"Popularity {s:.0f}/100, organic {q['organic_score']:.0f}/100. Strongest signals: "
                          + "; ".join(c["note"] for _, c in top) + ".")
        out["key_findings"] = [c["note"] for c in q["components"].values()] + q["manipulation_flags"]
    return out
