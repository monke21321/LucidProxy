"""Writes the website's data files: backtest results and equity curves, with this code attached.

    python site_data.py OUT_DIR
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

from desk import backtest, data, strategies
from desk.config import BOOKS, INSTRUMENT
from research import IN_SAMPLE, OUT_OF_SAMPLE

HERE = Path(__file__).resolve().parent
NAMES = {"buy_and_hold": "Buy and hold", "breakout": "Breakout", "trend": "Trend", "mean_reversion": "Buy the dip"}


def clean(v):
    return None if isinstance(v, float) and math.isnan(v) else v


def main(out: Path) -> None:
    df = data.load(INSTRUMENT).loc[:"2026-12-07"]   # the exact data the published report used
    code = [{"label": f, "value": (HERE / f).read_text(), "type": "code", "lang": "python"}
            for f in ("site_data.py", "desk/strategies.py", "desk/backtest.py", "desk/broker.py", "desk/config.py")]
    window = [{"label": "Settings chosen on", "value": f"{IN_SAMPLE[0]} to {IN_SAMPLE[1]}"},
              {"label": "Tested on", "value": f"{OUT_OF_SAMPLE[0]} to {df.index[-1].date()}"},
              {"label": "Input", "value": "trading-desk/data/BTC_USD_1D.csv"}]

    rows, curves = [], {}
    for book, (name, params) in BOOKS.items():
        grid = strategies.GRIDS[name]
        is_sharpe = backtest.metrics(*backtest.run(df, name, params, *IN_SAMPLE))["sharpe"]
        c, a, t = backtest.run(df, name, params, *OUT_OF_SAMPLE)
        m = backtest.metrics(c, a, t)
        med = sorted(backtest.metrics(*backtest.run(df, name, p, *OUT_OF_SAMPLE))["sharpe"] for p in grid)
        curves[book] = c
        rows.append({"strategy": book, "name": NAMES[book], "params": json.dumps(params),
                     "return": round(m["return"], 4), "cagr": round(m["cagr"], 4),
                     "sharpe": round(m["sharpe"], 2), "max_dd": round(m["max_dd"], 4),
                     "trades": m["trades"], "in_market": round(m["in_market"], 4),
                     "fees": round(m["fees"], 2), "is_sharpe": round(is_sharpe, 2),
                     "grid_median_sharpe": round(med[len(med) // 2] if len(med) % 2 else
                                                 (med[len(med) // 2 - 1] + med[len(med) // 2]) / 2, 2),
                     "settings_tried": len(grid)})
    out.mkdir(parents=True, exist_ok=True)
    (out / "backtest_results.json").write_text(json.dumps({"rows": rows, "meta": window + code}))

    eq = [{"date": str(d.date()), **{b: round(float(curves[b].loc[d]), 2) for b in BOOKS}}
          for d in curves["buy_and_hold"].index]
    (out / "equity_oos.json").write_text(json.dumps({"rows": eq, "meta": window + code}))

    full = data.load(INSTRUMENT)[["Open", "High", "Low", "Close"]]
    full.to_csv(out / "btc_history.csv", float_format="%.2f")
    print(f"{len(rows)} results, {len(eq)} equity days, {len(full)} history days -> {out}")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
