"""Claude, the central coordinator (internal key "head_trader"). Collects every report and makes the final simulated buy/reject call.

The code enforces, regardless of what the model says:
- a Strategist veto or a Risk Manager block always means reject;
- portfolio limits (open positions, exposure, daily loss) always apply;
- size can only be reduced from the strategy size, never increased.
"""
from pydantic import BaseModel, Field

from .common import SHARED_RULES, compact_features


class HeadTraderDecision(BaseModel):
    decision: str = Field(description="buy or reject")
    size_fraction: float = Field(description="Fraction of the strategy's standard position size to use, 0.0-1.0")
    confidence: int = Field(description="0-100")
    explanation: str = Field(description="Plain-English explanation a non-expert can follow, 2-5 sentences")
    lessons_applied: list[str] = Field(description="Which past lessons or desk statistics influenced this decision")


SYSTEM = SHARED_RULES + (
    " You are Claude, the central coordinator of the desk. You coordinate Scout, Analyst, Sentinel, Strategist and "
    "Risk Manager, and you make the final call on whether a SIMULATED trade happens. Weigh their findings, the Strategist's "
    "review, the desk's own historical performance and lessons, and current market conditions. You are not "
    "optimising win rate; you care about overall profitability, drawdowns and consistency. Rejecting is always "
    "acceptable. Explain your decision in plain language."
)


async def run(f: dict, trend: dict, research: dict, risk: dict, judge: dict, memory: dict, regime: dict,
              params: dict, portfolio_block: str | None) -> dict:
    from .llm import get_llm
    if judge["veto"]:
        return {"decision": "reject", "size_fraction": 0.0, "confidence": 90, "mode": "rule",
                "explanation": "No simulated trade authorized. The Strategist vetoed this opportunity: "
                               + "; ".join(judge["vetoes"][:3]) + ".", "lessons_applied": []}
    if portfolio_block:
        return {"decision": "reject", "size_fraction": 0.0, "confidence": 90, "mode": "rule",
                "explanation": f"No simulated trade authorized. Risk Manager: {portfolio_block}.", "lessons_applied": []}
    payload = {"features": compact_features(f),
               "trend_report": {k: trend.get(k) for k in ("score", "organic_score", "summary", "key_findings", "stance")},
               "research_report": {k: research.get(k) for k in ("headline", "token_history", "creator_history",
                                                                "market_and_liquidity", "peer_comparison",
                                                                "open_questions", "confidence", "stance")},
               "risk_report": {k: risk.get(k) for k in ("score", "flags", "summary", "stance")},
               "judge_review": {k: judge.get(k) for k in ("verdict", "challenges", "reasoning", "economics",
                                                          "disagreements")},
               "desk_memory": memory, "market_regime": regime, "strategy": params}
    d, why = await get_llm().structured(system=SYSTEM, payload=payload, schema=HeadTraderDecision, senior=True)
    if d:
        out = d.model_dump()
        out["size_fraction"] = max(0.0, min(1.0, out["size_fraction"]))
        out["decision"] = "buy" if out["decision"].lower().startswith("buy") and out["size_fraction"] > 0 else "reject"
        out["mode"] = "claude"
        return out
    # Quant fallback: Judge approved; scale size by conviction and regime, and say clearly that Claude is offline.
    conv = max(0.0, min(1.0, (trend["score"] - risk["score"]) / 60))
    regime_mult = {"HOT": 1.0, "ACTIVE": 0.9, "NEUTRAL": 0.7, "COLD": 0.4}.get(regime.get("label"), 0.5)
    frac = round(max(0.25, conv) * regime_mult, 2)
    return {"decision": "buy", "size_fraction": frac, "confidence": int(40 + conv * 40), "mode": "quant",
            "llm_unavailable": why,
            "explanation": (f"Simulated buy at {frac:.0%} of standard size. The Strategist approved (risk {risk['score']:.0f}, "
                            f"popularity {trend['score']:.0f}, reward/risk {judge['economics']['reward_risk']}). "
                            f"Market regime is {regime.get('label')}. Decision made by the quantitative model because "
                            f"Claude is unavailable ({why})."),
            "lessons_applied": []}
