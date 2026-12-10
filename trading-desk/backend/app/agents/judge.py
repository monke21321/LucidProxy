"""Strategist AI (internal key "judge"): combines every agent's findings into a simulated trade plan and explains
why the opportunity was (or was not) identified. Has veto power.

Hard rules run first and cannot be overridden by any model output. Claude (if configured) then reviews
the case and may add a veto, never remove one.
"""
from pydantic import BaseModel, Field

from ..analytics.execution_math import reward_risk, round_trip_cost_pct
from .common import SHARED_RULES, compact_features


class JudgeReview(BaseModel):
    verdict: str = Field(description="approve or reject")
    challenges: list[str] = Field(description="Weak points in the other agents' recommendations")
    reasoning: str = Field(description="Plain-English explanation of the verdict")
    thesis: str = Field(description="Why this opportunity was identified, combining Scout, Analyst and Sentinel findings, 1-3 sentences")


SYSTEM = SHARED_RULES + (
    " You are Strategist AI: you combine Scout, Analyst and Sentinel findings into a simulated trade plan, explain why "
    "the opportunity was identified, and act as a sceptical reviewer with veto power. Challenge weak recommendations, "
    "call out disagreements between agents, detect unrealistic popularity, and reject anything whose potential "
    "reward does not clearly justify the risk. Insufficient evidence of safety is a reason to reject."
)


def find_disagreements(trend: dict, research: dict, risk: dict) -> list[dict]:
    out = []
    stances = {"Scout": trend.get("stance"), "Analyst": research.get("stance"), "Sentinel": risk.get("stance")}
    if len({v for v in stances.values() if v}) > 1:
        out.append({"type": "stance", "detail": ", ".join(f"{k}: {v}" for k, v in stances.items())})
    if trend["score"] >= 65 and risk["score"] >= 50:
        out.append({"type": "trend_vs_risk",
                    "detail": f"Trend sees strong popularity ({trend['score']:.0f}) while Risk scores danger at {risk['score']:.0f}"})
    if trend["score"] >= 65 and trend.get("organic_score", 100) < 50:
        out.append({"type": "popularity_quality",
                    "detail": f"Popularity {trend['score']:.0f} but organic score only {trend['organic_score']:.0f}"})
    if research.get("confidence", 100) < 40 and trend["score"] >= 60:
        out.append({"type": "evidence",
                    "detail": f"Research confidence is low ({research.get('confidence')}) despite high trend score"})
    return out


def hard_rules(f: dict, trend: dict, risk: dict, research: dict, p: dict, size_usd: float) -> tuple[list[str], dict]:
    vetoes = []
    if risk["score"] > p["max_risk_score"]:
        vetoes.append(f"Risk score {risk['score']:.0f} exceeds the strategy limit of {p['max_risk_score']}")
    if trend["score"] < p["min_popularity"]:
        vetoes.append(f"Popularity {trend['score']:.0f} below the strategy minimum of {p['min_popularity']}")
    if trend.get("organic_score", 100) < 40:
        vetoes.append(f"Attention looks manufactured (organic score {trend['organic_score']:.0f})")
    liq = f.get("liquidity_usd")
    if liq is None or liq < p["min_liquidity_usd"]:
        vetoes.append(f"Liquidity {liq or 'unknown'} below minimum {p['min_liquidity_usd']}")
    age = f.get("age_minutes")
    if age is None or age < p["min_age_minutes"] or age > p["max_age_minutes"]:
        vetoes.append(f"Token age {('%.0f min' % age) if age is not None else 'unknown'} outside the strategy window")
    if f.get("top10_pct") is None:
        vetoes.append("Holder concentration could not be verified")
    elif f["top10_pct"] > p["max_top10_pct"]:
        vetoes.append(f"Top-10 holders own {f['top10_pct']:.1f}% (limit {p['max_top10_pct']}%)")
    if f.get("mint_authority") or f.get("freeze_authority"):
        vetoes.append("Mint or freeze authority still enabled")
    if f.get("rugged"):
        vetoes.append("Token is flagged as rugged")
    if research.get("confidence", 0) < 30:
        vetoes.append(f"Insufficient evidence: research confidence {research.get('confidence')}")
    cost = round_trip_cost_pct(size_usd, liq, f.get("dex")) if size_usd > 0 else 100.0
    rr = reward_risk(p["take_profit_pct"], p["stop_loss_pct"], cost)
    if size_usd <= 0:
        vetoes.append("No position size possible within cash and liquidity limits")
    if rr < p["min_reward_risk"]:
        vetoes.append(f"Reward/risk {rr:.2f} after {cost:.1f}% round-trip costs is below {p['min_reward_risk']}")
    return vetoes, {"round_trip_cost_pct": round(cost, 2), "reward_risk": round(rr, 2), "size_usd": round(size_usd, 2)}


def trade_plan(f: dict, p: dict, econ: dict) -> dict:
    px = f.get("price_usd")
    return {"entry_reference_price": px, "size_usd": econ["size_usd"],
            "stop_loss_price": px * (1 - p["stop_loss_pct"] / 100) if px else None,
            "take_profit_price": px * (1 + p["take_profit_pct"] / 100) if px else None,
            "stop_loss_pct": p["stop_loss_pct"], "take_profit_pct": p["take_profit_pct"],
            "trailing_stop_pct": p.get("trailing_stop_pct"), "max_hold_minutes": p.get("max_hold_minutes"),
            "reward_risk": econ["reward_risk"], "round_trip_cost_pct": econ["round_trip_cost_pct"],
            "fill_model": "next fresh quote after approval, AMM price impact + latency slippage + venue fee"}


def quant_thesis(f: dict, trend: dict, research: dict, risk: dict) -> str:
    comps = sorted((trend.get("components") or {}).values(), key=lambda c: -c.get("points", 0))[:2]
    why = "; ".join(c["note"] for c in comps) if comps else "activity signals"
    chart = research.get("chart_analysis") or ""
    return (f"Scout flagged it for {why}. Analyst: {chart} Sentinel risk {risk['score']:.0f}/100"
            + (f" ({risk['flags'][0]['text']})." if risk.get("flags") else " with no specific red flags."))


async def run(f: dict, trend: dict, research: dict, risk: dict, params: dict, size_usd: float) -> dict:
    from .llm import get_llm
    disagreements = find_disagreements(trend, research, risk)
    vetoes, econ = hard_rules(f, trend, risk, research, params, size_usd)
    out = {"vetoes": vetoes, "economics": econ, "disagreements": disagreements, "mode": "quant", "challenges": []}
    out["plan"] = trade_plan(f, params, econ)
    out["thesis"] = quant_thesis(f, trend, research, risk)
    payload = {"features": compact_features(f),
               "trend": {k: trend.get(k) for k in ("score", "organic_score", "manipulation_flags", "summary", "stance")},
               "research": {k: research.get(k) for k in ("headline", "creator_history", "peer_comparison", "confidence", "stance")},
               "risk": {k: risk.get(k) for k in ("score", "flags", "summary", "stance")},
               "economics": econ, "hard_rule_vetoes": vetoes, "disagreements": disagreements,
               "strategy": params}
    review = None
    if not vetoes:  # only spend a Claude call when the rules alone did not already reject
        review, why = await get_llm().structured(system=SYSTEM, payload=payload, schema=JudgeReview, senior=True)
        if not review:
            out["llm_unavailable"] = why
    if review:
        out["mode"] = "claude"
        out["challenges"] = review.challenges
        out["reasoning"] = review.reasoning
        out["thesis"] = review.thesis
        if review.verdict.lower().startswith("rej"):
            out["vetoes"].append("Strategist review: " + review.reasoning)
    out["veto"] = bool(out["vetoes"])
    out["verdict"] = "reject" if out["veto"] else "approve"
    if "reasoning" not in out:
        out["reasoning"] = ("Rejected: " + "; ".join(out["vetoes"])) if out["veto"] else (
            f"Approved by rules: risk {risk['score']:.0f}, popularity {trend['score']:.0f}, reward/risk {econ['reward_risk']}.")
    return out
