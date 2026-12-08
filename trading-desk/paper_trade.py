"""One paper-trading run. Safe to schedule as often as you like: it acts once per daily candle.

    python paper_trade.py                 # fetch candles, run every paper book
    python paper_trade.py --offline       # use data/ only (no network)
    python paper_trade.py --status        # show the books, change nothing
    python paper_trade.py --clear-halt BOOK   # a human, after reading why it halted

No real money moves here. There is no exchange key and no order code.
"""
from __future__ import annotations

import argparse
import csv
import sys
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd

from desk import data, risk, strategies
from desk.broker import Account, rebalance
from desk.config import BOOKS, COSTS, INSTRUMENT, LIMITS, STARTING_CASH

STATE = Path(__file__).resolve().parent / "state"


def tick(book: str, df: pd.DataFrame, state_dir: Path = STATE, stop_file: Path = risk.STOP_FILE) -> str:
    """Act on the latest closed candle for one book. Returns a one-line summary."""
    name, params = BOOKS[book]
    bar, price = df.index[-1], float(df["Close"].iloc[-1])
    path = state_dir / f"{book}.json"
    acct = Account.load(path, STARTING_CASH)

    if acct.last_bar == str(bar.date()):
        return f"{book}: already acted on {bar.date()}"
    if acct.halted:
        return f"{book}: HALTED ({acct.halted}). Read the journal, then --clear-halt {book}"

    action, note = "hold", ""
    reason = risk.check(acct, price, LIMITS, stop_file)
    if reason:
        acct.halted = reason
        fill = rebalance(acct, 0.0, price, COSTS, LIMITS.min_trade_frac, str(bar.date()))
        action, note, want = ("sell all" if fill else "halt"), reason, 0.0
    else:
        want = risk.clamp(strategies.target(df, name, params).iloc[-1], LIMITS)
        fill = rebalance(acct, want, price, COSTS, LIMITS.min_trade_frac, str(bar.date()))
        if fill:
            action = f"{fill['side']} {fill['qty']:.6f} @ {fill['price']:,.2f}"

    eq = acct.equity(price)
    acct.last_bar, acct.last_equity = str(bar.date()), eq
    acct.save(path)
    _journal(state_dir, [str(bar.date()), book, f"{price:.2f}", f"{want:.3f}",
                         f"{acct.exposure(price):.3f}", f"{eq:.2f}", action, note])
    flag = f"  !! {note}" if note else ""
    return f"{book}: {bar.date()} close {price:,.0f}  target {want:.0%}  equity ${eq:,.2f}  {action}{flag}"


def _journal(state_dir: Path, row: list) -> None:
    path = state_dir / "journal.csv"
    new = not path.exists()
    with path.open("a", newline="") as f:
        w = csv.writer(f)
        if new:
            w.writerow(["bar", "book", "close", "target", "exposure", "equity", "action", "note"])
        w.writerow(row)


def status(state_dir: Path = STATE) -> None:
    for book in BOOKS:
        path = state_dir / f"{book}.json"
        if not path.exists():
            print(f"{book}: no runs yet")
            continue
        a = Account.load(path, STARTING_CASH)
        print(f"{book}: equity ${a.last_equity:,.2f} ({a.last_equity / STARTING_CASH - 1:+.1%})  "
              f"trades {len(a.trades)}  fees ${a.fees_paid:,.2f}  last bar {a.last_bar}"
              + (f"  HALTED: {a.halted}" if a.halted else ""))


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--offline", action="store_true")
    ap.add_argument("--status", action="store_true")
    ap.add_argument("--clear-halt", metavar="BOOK", choices=sorted(BOOKS))
    args = ap.parse_args()

    if args.status:
        status()
        return 0
    if args.clear_halt:
        path = STATE / f"{args.clear_halt}.json"
        a = Account.load(path, STARTING_CASH)
        print(f"Clearing halt on {args.clear_halt}: {a.halted}")
        a.halted, a.peak_equity = None, a.last_equity   # drawdown is measured from here on
        a.save(path)
        return 0

    df = data.closed_only(data.load(INSTRUMENT)) if args.offline else data.update(INSTRUMENT)
    age = (pd.Timestamp(datetime.now(timezone.utc).date()) - df.index[-1]).days
    if not args.offline and age > 2:
        print(f"Latest closed candle is {age} days old: data looks stale, not trading.")
        return 1
    for book in BOOKS:
        print(tick(book, df))
    return 0


if __name__ == "__main__":
    sys.exit(main())
