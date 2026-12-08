`BTC_USD_1D.csv`: daily BTC/USD candles, UTC days.

- 2021-11-22 to 2026-11-20: Bitstamp, from the public mirror `rcaljouw/btc-price-history`
  (as bundled in roan-maverick/MIT-trader-skill's test fixtures).
- 2026-11-21 onward: Crypto.com Exchange public API. `paper_trade.py` appends new days.

On the 8 overlapping days the two sources' closes differ by at most 0.05%.
