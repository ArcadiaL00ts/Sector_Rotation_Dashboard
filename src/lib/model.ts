import {
  flowScore, pctFrom, quadrant, rollingPercentile, rrg, rsi, rvol, sma, upDownVolRatio, type Quadrant,
} from "./indicators";
import { BENCHMARK, SECTORS, type Sector } from "./sectors";

export type RawData = {
  fetchedAt: string;
  dates: string[];
  series: Record<string, { o: number[]; h: number[]; l: number[]; c: number[]; v: number[] }>;
};

export type SectorSeries = {
  sector: Sector;
  close: number[];
  volume: number[];
  ma20: number[];
  ma50: number[];
  volMa20: number[];
  chg1d: number[];
  rvol: number[];
  volRsi: number[];
  priceRsi: number[];
  pct20: number[];
  share: number[]; // % of total sector dollar volume
  share5: number[]; // 5-session average of share, for the smoothed area chart
  shareDev: number[]; // % deviation of share vs its 60D average
  udRatio: number[];
  rsRatio: number[];
  rsMom: number[];
  quadrant: (Quadrant | null)[];
  flow: number[];
};

export type Model = {
  fetchedAt: string;
  dates: string[];
  sectors: SectorSeries[];
  bench: { close: number[]; chg1d: number[] };
};

const chg = (c: number[]) => c.map((x, i) => (i === 0 ? NaN : (x / c[i - 1] - 1) * 100));

export function buildModel(raw: RawData): Model {
  const n = raw.dates.length;
  const bench = raw.series[BENCHMARK].c;

  const dollar = SECTORS.map(({ ticker }) => {
    const s = raw.series[ticker];
    return s.c.map((c, i) => c * s.v[i]);
  });
  const totals = Array.from({ length: n }, (_, i) => dollar.reduce((a, d) => a + d[i], 0));

  const sectors = SECTORS.map((sector, k) => {
    const { c, v } = raw.series[sector.ticker];
    const ma20 = sma(c, 20);
    const share = dollar[k].map((d, i) => (d / totals[i]) * 100);
    const shareAvg = sma(share, 60);
    const rv = rvol(v, 20);
    const volRsi = rsi(v, 14);
    const ud = upDownVolRatio(c, v, 20);
    const { ratio, momentum } = rrg(c, bench);
    const rvPct = rollingPercentile(rv, 120);
    return {
      sector,
      close: c,
      volume: v,
      ma20,
      ma50: sma(c, 50),
      volMa20: sma(v, 20),
      chg1d: chg(c),
      rvol: rv,
      volRsi,
      priceRsi: rsi(c, 14),
      pct20: pctFrom(c, ma20),
      share,
      share5: sma(share, 5),
      shareDev: share.map((s, i) => (Number.isNaN(shareAvg[i]) ? NaN : (s / shareAvg[i] - 1) * 100)),
      udRatio: ud,
      rsRatio: ratio,
      rsMom: momentum,
      quadrant: ratio.map((r, i) => (Number.isFinite(r) && Number.isFinite(momentum[i]) ? quadrant(r, momentum[i]) : null)),
      flow: rv.map((_, i) => flowScore(rvPct[i], volRsi[i], ud[i], momentum[i])),
    } satisfies SectorSeries;
  });

  return { fetchedAt: raw.fetchedAt, dates: raw.dates, sectors, bench: { close: bench, chg1d: chg(bench) } };
}

/** Heat calendar metrics. Each maps a value to a signed intensity in [-1, 1]. */
export type MetricKey = "rvol" | "volRsi" | "flow" | "shareDev" | "pct20" | "priceRsi";

export const METRICS: Record<
  MetricKey,
  { label: string; blurb: string; lo: string; hi: string; intensity: (x: number) => number; fmt: (x: number) => string }
> = {
  rvol: {
    label: "Relative Volume",
    blurb: "Volume vs its 20-day average, by session",
    lo: "0.5x", hi: "2x",
    intensity: (x) => Math.max(-1, Math.min(1, Math.log2(x))),
    fmt: (x) => `${x.toFixed(2)}x`,
  },
  volRsi: {
    label: "Volume RSI",
    blurb: "14-day RSI of volume, expanding vs drying up",
    lo: "30", hi: "70",
    intensity: (x) => Math.max(-1, Math.min(1, (x - 50) / 20)),
    fmt: (x) => x.toFixed(0),
  },
  flow: {
    label: "Flow Score",
    blurb: "Composite of RVOL, volume RSI, up/down volume and relative momentum",
    lo: "20", hi: "80",
    intensity: (x) => Math.max(-1, Math.min(1, (x - 50) / 30)),
    fmt: (x) => x.toFixed(0),
  },
  shareDev: {
    label: "Capital Share Shift",
    blurb: "Share of sector dollar volume vs its 60-day norm",
    lo: "-40%", hi: "+40%",
    intensity: (x) => Math.max(-1, Math.min(1, x / 40)),
    fmt: (x) => `${x > 0 ? "+" : ""}${x.toFixed(0)}%`,
  },
  pct20: {
    label: "vs 20D MA",
    blurb: "Price distance from its 20-day moving average",
    lo: "-5%", hi: "+5%",
    intensity: (x) => Math.max(-1, Math.min(1, x / 5)),
    fmt: (x) => `${x > 0 ? "+" : ""}${x.toFixed(1)}%`,
  },
  priceRsi: {
    label: "Price RSI",
    blurb: "14-day RSI of closing price",
    lo: "30", hi: "70",
    intensity: (x) => Math.max(-1, Math.min(1, (x - 50) / 20)),
    fmt: (x) => x.toFixed(0),
  },
};

export const TIMEFRAMES = { "1M": 21, "3M": 63, "6M": 126, "1Y": 252 } as const;
export type Timeframe = keyof typeof TIMEFRAMES;
