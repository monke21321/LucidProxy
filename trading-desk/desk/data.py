"""Daily candles: a local CSV, topped up from Crypto.com's public API (no key needed)."""
from __future__ import annotations

import json
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
API = "https://api.crypto.com/exchange/v1/public/get-candlestick"
COLUMNS = ["Open", "High", "Low", "Close", "Volume"]


def csv_path(instrument: str) -> Path:
    return DATA_DIR / f"{instrument}_1D.csv"


def load(instrument: str = "BTC_USD", path: Path | None = None) -> pd.DataFrame:
    df = pd.read_csv(path or csv_path(instrument), index_col="Date", parse_dates=True)
    return df[COLUMNS].sort_index()


def fetch(instrument: str = "BTC_USD", count: int = 300) -> pd.DataFrame:
    """Up to 300 most recent daily candles from Crypto.com Exchange."""
    qs = urllib.parse.urlencode({"instrument_name": instrument, "timeframe": "1D", "count": count})
    req = urllib.request.Request(f"{API}?{qs}", headers={"User-Agent": "paper-desk/0.1"})
    with urllib.request.urlopen(req, timeout=20) as r:
        body = json.load(r)
    if body.get("code") != 0:
        raise RuntimeError(f"Crypto.com API error: {body}")
    rows = body["result"]["data"]
    df = pd.DataFrame({
        "Date": pd.to_datetime([int(x["t"]) for x in rows], unit="ms").normalize(),
        "Open": [float(x["o"]) for x in rows], "High": [float(x["h"]) for x in rows],
        "Low": [float(x["l"]) for x in rows], "Close": [float(x["c"]) for x in rows],
        "Volume": [float(x["v"]) for x in rows],
    }).set_index("Date")
    return df.sort_index()


def closed_only(df: pd.DataFrame, now: datetime | None = None) -> pd.DataFrame:
    """Drop today's candle: it is still moving and would leak a price that isn't final."""
    today = pd.Timestamp((now or datetime.now(timezone.utc)).date())
    return df[df.index < today]


def update(instrument: str = "BTC_USD") -> pd.DataFrame:
    """Merge fresh candles into the local CSV and return closed candles only."""
    path = csv_path(instrument)
    fresh = fetch(instrument)
    df = fresh.combine_first(load(instrument)) if path.exists() else fresh
    df = closed_only(df)
    df.index.name = "Date"
    df.round(2).to_csv(path)
    return df
