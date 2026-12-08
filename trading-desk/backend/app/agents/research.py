"""Agent 3: Research Analyst. Writes a research report from token, creator and peer-group history."""
from pydantic import BaseModel, Field

from .common import SHARED_RULES, compact_features, fmt_usd
from .llm import get_llm


class ResearchReport(BaseModel):
    headline: str = Field(description="One-line thesis or verdict")
    token_history: str
    creator_history: str
    market_and_liquidity: str
    peer_comparison: str
    open_questions: list[str]
    confidence: int = Field(description="0-100 confidence in the research given data quality")
    stance: str = Field(description="One of: pursue, caution, avoid")


SYSTEM = SHARED_RULES + (
    " You are the Research Analyst. Write a concise, factual research report on the token: its history so far, "
    "the creator's track record, market and liquidity conditions, and how similar tokens the desk has observed "
    "actually performed afterwards. Separate facts from inference and list what is still unknown."
)


def creator_summary(rc: dict | None) -> dict:
    if not rc or not rc.get("creator_tokens_known"):
        return {"known": False, "count": None, "note": "Creator launch history unavailable from RugCheck"}
    toks = rc.get("creator_tokens") or []
    caps = [t["market_cap"] for t in toks if t.get("market_cap")]
    return {"known": True, "count": len(toks),
            "max_market_cap": max(caps) if caps else None,
            "note": (f"Creator has {len(toks)} other known token launches"
                     + (f"; best reached {fmt_usd(max(caps))} market cap" if caps else "")) if toks
            else "No other launches found for this creator"}


def quant_report(f: dict, creator: dict, peers: dict) -> dict:
    gaps = f.get("data_gaps") or []
    conf = max(10, 90 - 12 * len(gaps) - (0 if creator["known"] else 10) - (0 if peers.get("n", 0) >= 5 else 10))
    age = f.get("age_minutes")
    hist = (f"{f.get('symbol')} launched {age:.0f} minutes ago on {f.get('platform') or f.get('dex')}." if age is not None
            else "Launch time unknown.")
    if f.get("graduation_pct") is not None:
        hist += f" Bonding curve {f['graduation_pct']:.1f}% complete" + (" (graduated)." if f.get("graduated") else ".")
    mkt = (f"Market cap {fmt_usd(f.get('market_cap_usd'))}, liquidity {fmt_usd(f.get('liquidity_usd'))}, "
           f"1h volume {fmt_usd(f.get('volume_h1'))}, {f.get('holders') or 'unknown'} holders.")
    if peers.get("n"):
        peer = (f"{peers['n']} similar tokens observed by the desk had a median {peers['horizon_min']}-minute return of "
                f"{peers['median_return_pct']:+.1f}% ({peers['share_positive']:.0f}% finished higher).")
    else:
        peer = "Not enough completed observations of similar tokens yet to compare."
    stance = "caution"
    if peers.get("n", 0) >= 5 and peers.get("median_return_pct", 0) < -20:
        stance = "avoid"
    return {"headline": f"{f.get('symbol')}: {mkt}", "token_history": hist, "creator_history": creator["note"],
            "market_and_liquidity": mkt, "peer_comparison": peer,
            "open_questions": [f"{g} unavailable" for g in gaps] + ["Social media mention volume (no social API configured)"],
            "confidence": conf, "stance": stance}


async def run(features: dict, rc: dict | None, peers: dict) -> dict:
    creator = creator_summary(rc)
    base = quant_report(features, creator, peers)
    rep, why = await get_llm().structured(
        system=SYSTEM,
        payload={"features": compact_features(features), "creator_history": creator, "peer_group_outcomes": peers},
        schema=ResearchReport)
    if rep:
        out = rep.model_dump()
        out["confidence"] = max(0, min(100, out["confidence"]))
        out["mode"] = "claude"
    else:
        out = {**base, "mode": "quant", "llm_unavailable": why}
    out["creator"] = creator
    out["peers"] = peers
    out["summary"] = out["headline"]
    return out
