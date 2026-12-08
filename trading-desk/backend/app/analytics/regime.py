"""Market condition detection from the live flow of new Solana pools the desk observes."""
import statistics


def detect_regime(pools: list[dict]) -> dict:
    if len(pools) < 5:
        return {"label": "UNKNOWN", "reason": "not enough live pool data", "sample": len(pools)}
    ch = [p["price_change"].get("h1") for p in pools if p.get("price_change", {}).get("h1") is not None]
    vols = [p["volume"].get("h1") or 0 for p in pools if p.get("volume")]
    trs = []
    for p in pools:
        t = (p.get("txns") or {}).get("h1") or {}
        trs.append((t.get("buys") or 0) + (t.get("sells") or 0))
    up_share = sum(1 for c in ch if c > 0) / len(ch) if ch else 0
    med_vol = statistics.median(vols) if vols else 0
    med_tx = statistics.median(trs) if trs else 0
    big_runners = sum(1 for c in ch if c > 100)
    if up_share > 0.55 and med_vol > 2_000:
        label = "HOT"
    elif up_share > 0.45 and med_vol > 500:
        label = "ACTIVE"
    elif up_share < 0.3 or med_vol < 100:
        label = "COLD"
    else:
        label = "NEUTRAL"
    return {"label": label, "sample": len(pools), "share_up_h1": round(up_share * 100, 1),
            "median_volume_h1": round(med_vol, 2), "median_txns_h1": med_tx, "runners_over_100pct": big_runners,
            "reason": f"{round(up_share*100)}% of {len(pools)} recent pools are up over 1h; median 1h volume ${med_vol:,.0f}"}
