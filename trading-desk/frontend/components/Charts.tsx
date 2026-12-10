"use client";
import {
  AreaSeries, CandlestickSeries, ColorType, HistogramSeries, LineSeries, createChart, createSeriesMarkers,
  type IChartApi, type SeriesMarker, type Time, type UTCTimestamp,
} from "lightweight-charts";
import { useEffect, useRef } from "react";

const base = (el: HTMLElement, height: number) => ({
  width: el.clientWidth, height,
  layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: "#8fb8a5", fontFamily: "ui-monospace, Menlo, monospace", fontSize: 11 },
  grid: { vertLines: { color: "rgba(52,211,153,0.05)" }, horzLines: { color: "rgba(52,211,153,0.07)" } },
  rightPriceScale: { borderColor: "rgba(52,211,153,0.2)" },
  timeScale: { borderColor: "rgba(52,211,153,0.2)", timeVisible: true, secondsVisible: false },
  crosshair: { mode: 0 },
});

function useResize(ref: React.RefObject<HTMLDivElement | null>, chart: React.RefObject<IChartApi | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => chart.current?.applyOptions({ width: el.clientWidth }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, chart]);
}

const fmtPrice = (p: number) => (p === 0 ? "0" : p < 0.0001 ? p.toExponential(3) : p < 1 ? p.toPrecision(4) : p.toFixed(2));

function sma(closes: { time: Time; value: number }[], n: number) {
  const out: { time: Time; value: number }[] = [];
  let sum = 0;
  closes.forEach((c, i) => {
    sum += c.value;
    if (i >= n) sum -= closes[i - n].value;
    if (i >= n - 1) out.push({ time: c.time, value: sum / n });
  });
  return out;
}

export type TradeMark = { time: number; side: "buy" | "sell"; price: number; label: string };

/** Candles + volume + MA7/MA25 + simulated entry/exit markers. Candles are real trades from GeckoTerminal. */
export function CandleChart({ candles, marks = [], height = 420, showMA = true, showVolume = true }: {
  candles: number[][]; marks?: TradeMark[]; height?: number; showMA?: boolean; showVolume?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);
  useResize(ref, chart);
  useEffect(() => {
    const el = ref.current;
    if (!el || candles.length === 0) return;
    const c = createChart(el, { ...base(el, height), localization: { priceFormatter: fmtPrice } } as any);
    chart.current = c;
    const cs = c.addSeries(CandlestickSeries, {
      upColor: "#00ff9c", downColor: "#ff4d7a", borderUpColor: "#00ff9c", borderDownColor: "#ff4d7a",
      wickUpColor: "#00ff9c", wickDownColor: "#ff4d7a",
    });
    const data = candles.map((r) => ({ time: r[0] as UTCTimestamp, open: r[1], high: r[2], low: r[3], close: r[4] }));
    cs.setData(data);
    if (showVolume) {
      const vs = c.addSeries(HistogramSeries, { priceScaleId: "vol", priceFormat: { type: "volume" } });
      c.priceScale("vol").applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
      vs.setData(candles.map((r) => ({ time: r[0] as UTCTimestamp, value: r[5], color: r[4] >= r[1] ? "rgba(0,255,156,0.35)" : "rgba(255,77,122,0.35)" })));
      cs.priceScale().applyOptions({ scaleMargins: { top: 0.08, bottom: 0.25 } });
    }
    if (showMA) {
      const closes = data.map((d) => ({ time: d.time as Time, value: d.close }));
      c.addSeries(LineSeries, { color: "#4cc9ff", lineWidth: 2, priceLineVisible: false, lastValueVisible: false, title: "MA7" }).setData(sma(closes, 7));
      c.addSeries(LineSeries, { color: "#fbbf24", lineWidth: 2, priceLineVisible: false, lastValueVisible: false, title: "MA25" }).setData(sma(closes, 25));
    }
    if (marks.length) {
      const t0 = data[0].time as number, t1 = data[data.length - 1].time as number;
      const ms: SeriesMarker<Time>[] = marks
        .filter((m) => m.time >= t0 - 3600 && m.time <= t1 + 3600)
        .map((m) => {
          // snap the marker to the candle that contains the fill
          const bar = [...data].reverse().find((d) => (d.time as number) <= m.time) || data[0];
          return {
            time: bar.time, position: m.side === "buy" ? "belowBar" : "aboveBar", shape: m.side === "buy" ? "arrowUp" : "arrowDown",
            color: m.side === "buy" ? "#00ff9c" : "#ff4d7a", text: m.label,
          } as SeriesMarker<Time>;
        })
        .sort((a, b) => (a.time as number) - (b.time as number));
      createSeriesMarkers(cs, ms);
    }
    c.timeScale().fitContent();
    return () => { c.remove(); chart.current = null; };
  }, [candles, marks, height, showMA, showVolume]);
  if (!candles.length) return <div className="empty" style={{ height }}>No candles available for this timeframe yet.</div>;
  return <div ref={ref} style={{ width: "100%", height }} />;
}

/** Simulated portfolio value over time. */
export function EquityChart({ points, height = 240 }: { points: { t: number; v: number }[]; height?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);
  useResize(ref, chart);
  useEffect(() => {
    const el = ref.current;
    if (!el || points.length < 2) return;
    const c = createChart(el, base(el, height) as any);
    chart.current = c;
    const s = c.addSeries(AreaSeries, { lineColor: "#00ff9c", topColor: "rgba(0,255,156,0.28)", bottomColor: "rgba(0,255,156,0)", lineWidth: 2 });
    const seen = new Set<number>();
    s.setData(points.map((p) => ({ time: Math.floor(p.t / 1000) as UTCTimestamp, value: p.v }))
      .filter((p) => (seen.has(p.time) ? false : (seen.add(p.time), true))));
    c.timeScale().fitContent();
    return () => { c.remove(); chart.current = null; };
  }, [points, height]);
  if (points.length < 2) return <div className="empty" style={{ height }}>Not enough history yet. The chart fills in as the desk records the simulated portfolio every minute.</div>;
  return <div ref={ref} style={{ width: "100%", height }} />;
}
