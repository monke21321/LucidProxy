"""Pick parameters on older data, then test them on newer data they never saw.

    python research.py               # writes reports/REPORT.md and reports/equity_oos.csv
    python research.py --tearsheet breakout   # also a quantstats HTML tear sheet of one paper book
"""
from __future__ import annotations

import argparse
from pathlib import Path

import pandas as pd

from desk import backtest, data, strategies
from desk.config import BOOKS, INSTRUMENT

IN_SAMPLE = ("2022-06-10", "2024-05-31")   # starts after 200 days of warm-up history
OUT_OF_SAMPLE = ("2024-06-01", None)        # never used to choose anything
REPORTS = Path(__file__).resolve().parent / "reports"


def pct(x: float) -> str:
    return f"{x:+.1%}"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--tearsheet", metavar="BOOK", choices=sorted(BOOKS))
    args = ap.parse_args()

    df = data.load(INSTRUMENT)
    REPORTS.mkdir(exist_ok=True)
    rows, curves = [], {}
    for name, grid in strategies.GRIDS.items():
        scored = []
        for params in grid:
            c, a, t = backtest.run(df, name, params, *IN_SAMPLE)
            scored.append((backtest.metrics(c, a, t)["sharpe"], params))
        is_sharpe, best = max(scored, key=lambda s: s[0])

        # Out of sample: the chosen params, plus every grid point (is the edge robust or lucky?)
        c, a, t = backtest.run(df, name, best, *OUT_OF_SAMPLE)
        m = backtest.metrics(c, a, t)
        curves[name] = c / c.iloc[0]
        oos_all = [backtest.metrics(*backtest.run(df, name, p, *OUT_OF_SAMPLE))["sharpe"] for p in grid]
        rows.append({"strategy": name, "params": best, "is_sharpe": is_sharpe, **m,
                     "grid_median_oos_sharpe": pd.Series(oos_all).median(), "grid_size": len(grid)})

    bh = next(r for r in rows if r["strategy"] == "buy_and_hold")
    lines = [
        f"# Backtest report: {INSTRUMENT}, daily candles",
        "",
        f"Data: {df.index[0].date()} to {df.index[-1].date()} ({len(df)} days).  ",
        f"Parameters chosen on {IN_SAMPLE[0]} to {IN_SAMPLE[1]}; "
        f"results below are from {OUT_OF_SAMPLE[0]} to {df.index[-1].date()}, which played no part in choosing them.  ",
        "Costs: 0.10% fee + 0.05% slippage on every fill. Long-only, never leveraged, starting with $10,000.",
        "",
        "| Strategy | Return | Yearly | Sharpe | Worst drawdown | Trades | Time in market | Fees | Median Sharpe, all settings |",
        "|---|---|---|---|---|---|---|---|---|",
    ]
    for r in rows:
        lines.append(f"| {r['strategy']} | {pct(r['return'])} | {pct(r['cagr'])} | {r['sharpe']:.2f} | "
                     f"{r['max_dd']:.1%} | {r['trades']} | {r['in_market']:.0%} | ${r['fees']:,.0f} | "
                     f"{r['grid_median_oos_sharpe']:.2f} (of {r['grid_size']}) |")
    lines += ["", "Chosen settings:", ""]
    lines += [f"- **{r['strategy']}**: `{r['params']}` (in-sample Sharpe {r['is_sharpe']:.2f})" for r in rows]
    beat = [r["strategy"] for r in rows if r["strategy"] != "buy_and_hold" and r["sharpe"] > bh["sharpe"]]
    lines += ["", f"Beat buy-and-hold on risk-adjusted return (Sharpe) out of sample: {', '.join(beat) or 'none'}."]
    (REPORTS / "REPORT.md").write_text("\n".join(lines) + "\n")
    pd.DataFrame(curves).to_csv(REPORTS / "equity_oos.csv", float_format="%.5f")
    print("\n".join(lines))

    if args.tearsheet:
        import quantstats as qs
        name, params = BOOKS[args.tearsheet]
        c, _, _ = backtest.run(df, name, params, *OUT_OF_SAMPLE)
        bench = curves["buy_and_hold"].pct_change().dropna()
        qs.reports.html(c.pct_change().dropna(), benchmark=bench, periods_per_year=365,
                        output=str(REPORTS / "tearsheet.html"), title=f"{name} {params}")
        print(f"\nTear sheet: {REPORTS / 'tearsheet.html'}")


if __name__ == "__main__":
    main()
