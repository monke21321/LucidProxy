"use client";
import { Watchlist } from "@/components/Watchlist";

export default function WatchlistPage() {
  return (
    <div className="card" style={{ maxWidth: 900 }}>
      <h3>Watchlist</h3>
      <div className="dim small mb-3">
        Starred tokens are kept in the database and refreshed with live prices every scan, so the agents keep evaluating them.
        Each row shows how fresh its market data is.
      </div>
      <Watchlist />
    </div>
  );
}
