"""Sentinel AI (internal key "risk"): scam indicators, honeypots, liquidity changes, token risk. Produces a risk score 0-100 (higher = more dangerous)."""
from .common import SHARED_RULES, AnalystReview, clamp, compact_features, fmt_usd
from .llm import get_llm


def quant_risk(f: dict) -> dict:
    flags: list[dict] = []

    def flag(cat, pts, text, sev="medium"):
        flags.append({"category": cat, "points": pts, "severity": sev, "text": text})

    if f.get("rugged"):
        flag("rug", 100, "RugCheck marks this token as rugged", "critical")
    danger = f.get("rugcheck_danger") or []
    warn = f.get("rugcheck_warn") or []
    if danger:
        flag("contract", min(45, 15 * len(danger)), "RugCheck danger: " + ", ".join(danger), "high")
    if warn:
        flag("contract", min(15, 5 * len(warn)), "RugCheck warnings: " + ", ".join(warn), "low")
    if f.get("mint_authority"):
        flag("contract", 30, "Mint authority is still enabled (supply can be inflated)", "high")
    if f.get("freeze_authority"):
        flag("contract", 25, "Freeze authority is enabled (holders can be frozen)", "high")
    hp = f.get("is_honeypot")
    if hp in (True, "yes", "true"):
        flag("contract", 60, "Flagged as a honeypot", "critical")
    if (f.get("transfer_fee_pct") or 0) > 0:
        flag("contract", 15, f"Transfer fee of {f['transfer_fee_pct']}%", "medium")
    t10 = f.get("top10_pct")
    if t10 is not None:
        if t10 > 50:
            flag("ownership", 25, f"Top 10 non-pool wallets hold {t10:.1f}%", "high")
        elif t10 > 30:
            flag("ownership", 15, f"Top 10 non-pool wallets hold {t10:.1f}%", "medium")
        elif t10 > 20:
            flag("ownership", 7, f"Top 10 non-pool wallets hold {t10:.1f}%", "low")
    if (f.get("top1_pct") or 0) > 15:
        flag("ownership", 10, f"Largest non-pool wallet holds {f['top1_pct']:.1f}%", "medium")
    cp = f.get("creator_pct")
    if cp is not None and cp > 10:
        flag("ownership", 15, f"Creator still holds {cp:.1f}% of supply", "high")
    elif cp is not None and cp > 5:
        flag("ownership", 8, f"Creator holds {cp:.1f}% of supply", "medium")
    ins = f.get("insiders_detected") or 0
    if ins:
        flag("insiders", min(20, 5 * ins), f"{ins} insider wallets detected by RugCheck graph analysis", "high")
    if f.get("insider_networks"):
        flag("insiders", 10, f"{f['insider_networks']} linked insider network(s)", "medium")
    liq = f.get("liquidity_usd")
    if liq is None:
        flag("liquidity", 20, "Liquidity unknown", "high")
    elif liq < 5_000:
        flag("liquidity", 20, f"Very thin liquidity ({fmt_usd(liq)})", "high")
    elif liq < 15_000:
        flag("liquidity", 10, f"Thin liquidity ({fmt_usd(liq)})", "medium")
    if f.get("platform") != "pump.fun" and f.get("liq_to_mcap") is not None and f["liq_to_mcap"] < 0.05:
        flag("liquidity", 10, f"Liquidity is only {f['liq_to_mcap']*100:.1f}% of market cap", "medium")
    lc = f.get("liquidity_change_pct")
    if lc is not None and lc <= -30:
        flag("liquidity", 20, f"Liquidity fell {lc:.0f}% from its recent high (possible liquidity pull)", "high")
    elif lc is not None and lc <= -15:
        flag("liquidity", 8, f"Liquidity fell {lc:.0f}% from its recent high", "medium")
    age = f.get("age_minutes")
    if age is not None and age < 10:
        flag("timing", 10, f"Only {age:.0f} minutes old; little history", "medium")
    prev = f.get("creator_prev_tokens")
    if prev is not None and prev >= 20:
        flag("creator", 25, f"Creator has launched {prev} other tokens (serial launcher)", "high")
    elif prev is not None and prev >= 5:
        flag("creator", 15, f"Creator has launched {prev} other tokens", "medium")
    tpt = f.get("tx_per_trader_h1")
    if tpt is not None and tpt > 6:
        flag("trading", 10, f"{tpt:.1f} trades per wallet: possible wash trading", "medium")
    b, s = f.get("buys_h1") or 0, f.get("sells_h1") or 0
    if b and s > b * 1.5:
        flag("trading", 8, f"Sells outnumber buys {s} to {b} in the last hour", "medium")
    dd = f.get("candle_drawdown_from_peak_pct")
    if dd is not None and dd < -50:
        flag("trading", 10, f"Price is {dd:.0f}% below its recent peak", "medium")
    if f.get("mutable_metadata"):
        flag("contract", 3, "Token metadata is mutable", "low")
    gaps = f.get("data_gaps") or []
    if gaps:
        flag("data", min(25, 5 * len(gaps)), "Missing data treated as risk: " + ", ".join(gaps), "medium")
    score = clamp(sum(x["points"] for x in flags), 0, 100)
    return {"score": round(score, 1), "flags": sorted(flags, key=lambda x: -x["points"])}


SYSTEM = SHARED_RULES + (
    " You are Sentinel AI. Look for scam indicators, honeypot warnings, suspicious liquidity changes, rug-pull setups, concentrated or insider ownership, contract "
    "permissions, liquidity traps, suspicious wallet behaviour and manipulation. Review the quantitative risk "
    "model; you may raise the score freely within the allowed range but lower it only with concrete evidence."
)


async def run(features: dict) -> dict:
    q = quant_risk(features)
    out = {**q, "mode": "quant"}
    review, why = await get_llm().structured(
        system=SYSTEM, payload={"features": compact_features(features), "quant_model": q}, schema=AnalystReview)
    if review:
        adj = max(-15, min(15, review.score_adjustment))
        out.update(score=round(clamp(q["score"] + adj, 0, 100), 1), mode="claude", stance=review.stance,
                   summary=review.summary, key_findings=review.key_findings, llm_adjustment=adj)
    else:
        out["llm_unavailable"] = why
        s = q["score"]
        out["stance"] = "avoid" if s >= 60 else ("caution" if s >= 35 else "pursue")
        top = [x["text"] for x in q["flags"][:3]]
        out["summary"] = f"Risk {s:.0f}/100. " + ("; ".join(top) + "." if top else "No specific red flags in available data.")
        out["key_findings"] = [x["text"] for x in q["flags"]]
    return out
