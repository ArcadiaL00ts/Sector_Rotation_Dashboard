// Browser-side helpers that join options aggregates with the price model.
import type { Model, SectorSeries } from "./model";
import { ratio, type BucketStats, type OptionsData, type TickerDay } from "./options";

export const dayFor = (data: OptionsData | null, ticker: string, date: string): TickerDay | null =>
  data?.tickers[ticker]?.[date] ?? null;

/** 30D implied vol minus 20D realised vol, in vol points. Positive = options price bigger moves than recent ones. */
export const ivPremium = (d: TickerDay | null, s: SectorSeries, i: number) => (d ? d.iv30 - s.rv20[i] : NaN);

const median = (xs: number[]) => {
  const v = xs.filter(Number.isFinite).sort((a, b) => a - b);
  if (!v.length) return NaN;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};

const clamp1 = (x: number) => Math.max(-1, Math.min(1, x));

export type TermMetricKey = "pcVol" | "pcOi" | "skew" | "oiChg" | "atmIv";

/**
 * Term Structure heat map metrics. `relative` metrics are colored against the median sector in the same
 * maturity bucket on the same day, so the map works from the first snapshot; OI change is colored around zero.
 * Intensity sign: positive (teal) reads as calmer or building, negative (coral) as more hedging or pricier protection.
 */
export const TERM_METRICS: Record<TermMetricKey, {
  label: string; blurb: string; value: (b: BucketStats) => number; fmt: (x: number) => string;
  relative: boolean; intensity: (x: number, med: number) => number; lo: string; hi: string;
}> = {
  pcVol: {
    label: "Put/call volume", blurb: "Puts traded per call traded",
    value: (b) => ratio(b.putVol, b.callVol), fmt: (x) => x.toFixed(2), relative: true,
    intensity: (x, m) => clamp1(-Math.log2(x / m)), lo: "2x median", hi: "half the median",
  },
  pcOi: {
    label: "Put/call OI", blurb: "Open put contracts per open call contract",
    value: (b) => ratio(b.putOi, b.callOi), fmt: (x) => x.toFixed(2), relative: true,
    intensity: (x, m) => clamp1(-Math.log2(x / m)), lo: "2x median", hi: "half the median",
  },
  skew: {
    label: "Downside skew", blurb: "25-delta put IV minus 25-delta call IV, vol points",
    value: (b) => b.rr25, fmt: (x) => `${x > 0 ? "+" : ""}${x.toFixed(1)}`, relative: true,
    intensity: (x, m) => clamp1(-(x - m) / 3), lo: "+3 pts vs median", hi: "-3 pts",
  },
  oiChg: {
    label: "Net OI change", blurb: "Open interest change since the previous snapshot, same contracts only",
    value: (b) => b.oiChgPct, fmt: (x) => `${x > 0 ? "+" : ""}${x.toFixed(1)}%`, relative: false,
    intensity: (x) => clamp1(x / 5), lo: "-5%", hi: "+5%",
  },
  atmIv: {
    label: "ATM IV", blurb: "At-the-money implied volatility",
    value: (b) => b.atmIv, fmt: (x) => `${x.toFixed(1)}%`, relative: true,
    intensity: (x, m) => clamp1(-(x / m - 1) / 0.3), lo: "+30% vs median", hi: "-30%",
  },
};

/** Per bucket median across sectors for a metric on one day (thin buckets excluded). */
export function bucketMedians(model: Model, data: OptionsData, date: string, key: TermMetricKey): number[] {
  const m = TERM_METRICS[key];
  return Array.from({ length: 6 }, (_, b) => median(model.sectors.map((s) => {
    const d = dayFor(data, s.sector.ticker, date);
    return d && !d.buckets[b].thin && d.buckets[b].expiries > 0 ? m.value(d.buckets[b]) : NaN;
  })));
}

export { median };
