from app.agents.judge import find_disagreements, hard_rules
from app.agents.risk import quant_risk
from app.agents.trend import quant_popularity
from app.analytics.features import build_features
from app.strategies import DEFAULT_PARAMS

from .conftest import candles_fixture, pool_fixture, rc_fixture


def feats(**kw):
    return build_features({"pool": pool_fixture(**kw), "rc": rc_fixture(), "info": {"holders_count": 650},
                           "candles": candles_fixture(), "snapshots": []})


def test_features_and_scores_reasonable():
    f = feats()
    assert f["top10_pct"] == 15.0  # pool wallet excluded
    assert f["data_gaps"] == []
    pop = quant_popularity(f)
    assert 50 < pop["score"] <= 100
    assert pop["social_mentions"]["status"] == "unavailable"
    r = quant_risk(f)
    assert r["score"] < 30


def test_missing_data_is_risk_not_safety():
    f = build_features({"pool": pool_fixture(), "rc": None, "info": None, "candles": [], "snapshots": []})
    assert "RugCheck security report" in f["data_gaps"]
    r = quant_risk(f)
    assert any(x["category"] == "data" for x in r["flags"])
    _, = [x for x in r["flags"] if x["category"] == "data"]
    vetoes, _ = hard_rules(f, {"score": 90, "organic_score": 90}, {"score": 10}, {"confidence": 80}, DEFAULT_PARAMS, 100)
    assert any("concentration could not be verified" in v for v in vetoes)


def test_mint_authority_and_wash_trading_flagged():
    f = build_features({"pool": pool_fixture(buyers=5, sellers=5, buys=600, sells=500), "rc": rc_fixture(mint="X"),
                        "info": {}, "candles": candles_fixture(), "snapshots": []})
    r = quant_risk(f)
    assert any("Mint authority" in x["text"] for x in r["flags"])
    pop = quant_popularity(f)
    assert pop["organic_score"] < 60 and pop["manipulation_flags"]


def test_disagreements_surface():
    d = find_disagreements({"score": 80, "stance": "pursue", "organic_score": 40},
                           {"stance": "caution", "confidence": 30}, {"score": 70, "stance": "avoid"})
    types = {x["type"] for x in d}
    assert {"stance", "trend_vs_risk", "popularity_quality", "evidence"} <= types
