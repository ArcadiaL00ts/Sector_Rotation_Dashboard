import {
  activityScore, directionScore, pctFrom, quadrant, rollingPercentile, rrg, rsi, rvol, sma, upDownVolRatio, type Quadrant,
} from "./indicators";
import { BENCHMARK, SECTORS, THEMES, type Sector, type Theme } from "./sectors";

export type RawData = {
  fetchedAt: string;
  dates: string[];
  // c = dividend-adjusted close, rc = raw close (absent in files fetched before it was added)
  series: Record<string, { o: number[]; h: number[]; l: number[]; c: number[]; rc?: number[]; v: number[] }>;
};

/** themes.json: per-theme series aligned to the core dates; null before a theme's first bar. */
export type RawThemes = {
  fetchedAt: string;
  dates: string[];
  series: Record<string, { c: (number | null)[]; rc: (number | null)[]; v: (number | null)[] }>;
  excluded: { ticker: string; reason: string }[];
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
  rv20: number[]; // 20-day realised volatility, annualised percent (compared with option IV)
  share: number[]; // % of total sector dollar volume
  share5: number[]; // 5-session average of share, for the smoothed area chart
  shareDev: number[]; // % deviation of share vs its 60D average
  udRatio: number[];
  rsRatio: number[];
  rsMom: number[];
  quadrant: (Quadrant | null)[];
  activity: number[]; // Activity Score: RVOL percentile + Volume RSI, no direction
  direction: number[]; // Direction Score: up/down volume + RS-Momentum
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
    // dollar volume uses the raw close: the adjusted close shrinks older prices by later dividends
    const s = raw.series[ticker];
    const px = s.rc ?? s.c;
    return px.map((c, i) => c * s.v[i]);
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
      rv20: realisedVol(c, 20),
      share,
      share5: sma(share, 5),
      shareDev: share.map((s, i) => (Number.isNaN(shareAvg[i]) ? NaN : (s / shareAvg[i] - 1) * 100)),
      udRatio: ud,
      rsRatio: ratio,
      rsMom: momentum,
      quadrant: ratio.map((r, i) => (Number.isFinite(r) && Number.isFinite(momentum[i]) ? quadrant(r, momentum[i]) : null)),
      activity: rv.map((_, i) => activityScore(rvPct[i], volRsi[i])),
      direction: rv.map((_, i) => directionScore(ud[i], momentum[i])),
    } satisfies SectorSeries;
  });

  return { fetchedAt: raw.fetchedAt, dates: raw.dates, sectors, bench: { close: bench, chg1d: chg(bench) } };
}

/** Heat calendar metrics. Each maps a value to a signed intensity in [-1, 1]. */
export type MetricKey = "rvol" | "volRsi" | "activity" | "direction" | "shareDev" | "pct20" | "priceRsi";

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
  activity: {
    label: "Activity",
    blurb: "Activity Score: RVOL percentile and volume RSI, no direction",
    lo: "20", hi: "80",
    intensity: (x) => Math.max(-1, Math.min(1, (x - 50) / 30)),
    fmt: (x) => x.toFixed(0),
  },
  direction: {
    label: "Direction",
    blurb: "Direction Score: up/down volume and relative momentum",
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

/* ---------- thematic sub-sectors ---------- */

export type ThemeSeries = {
  theme: Theme;
  parent: SectorSeries;
  first: number; // first session with data; everything before it is NaN
  close: number[];
  chg1d: number[];
  rvol: number[];
  volRsi: number[];
  udRatio: number[];
  rsRatio: number[]; // vs the parent sector ETF, not SPY
  rsMom: number[];
  quadrant: (Quadrant | null)[];
  activity: number[];
  direction: number[]; // momentum term measured vs the parent
};

export function buildThemes(rawThemes: RawThemes | null, model: Model): ThemeSeries[] {
  if (!rawThemes) return [];
  // a themes file from a different fetch (other core dates) is ignored rather than misaligned
  const n = model.dates.length;
  if (rawThemes.dates.length !== n || rawThemes.dates[n - 1] !== model.dates[n - 1]) return [];
  const out: ThemeSeries[] = [];
  for (const theme of THEMES) {
    const r = rawThemes.series[theme.ticker];
    const parent = model.sectors.find((s) => s.sector.ticker === theme.parent);
    if (!r || !parent) continue;
    const first = r.c.findIndex((x) => x != null);
    if (first < 0) continue;
    // indicators run on the part with data, then the front is padded with NaN to keep index alignment
    const c = r.c.slice(first) as number[];
    const v = r.v.slice(first) as number[];
    const rv = rvol(v, 20);
    const volRsi = rsi(v, 14);
    const ud = upDownVolRatio(c, v, 20);
    const { ratio, momentum } = rrg(c, parent.close.slice(first));
    const rvPct = rollingPercentile(rv, 120);
    const pad = (xs: number[]) => [...new Array(first).fill(NaN), ...xs];
    const rsRatio = pad(ratio), rsMom = pad(momentum);
    out.push({
      theme, parent, first,
      close: pad(c),
      chg1d: pad(chg(c)),
      rvol: pad(rv),
      volRsi: pad(volRsi),
      udRatio: pad(ud),
      rsRatio, rsMom,
      quadrant: rsRatio.map((x, i) => (Number.isFinite(x) && Number.isFinite(rsMom[i]) ? quadrant(x, rsMom[i]) : null)),
      activity: pad(rv.map((_, i) => activityScore(rvPct[i], volRsi[i]))),
      direction: pad(rv.map((_, i) => directionScore(ud[i], momentum[i]))),
    });
  }
  return out;
}

/** Annualised close-to-close realised volatility over n sessions, in percent. */
export function realisedVol(c: number[], n = 20): number[] {
  const out = new Array(c.length).fill(NaN);
  for (let i = n; i < c.length; i++) {
    let s = 0, s2 = 0;
    for (let j = i - n + 1; j <= i; j++) {
      const r = Math.log(c[j] / c[j - 1]);
      s += r; s2 += r * r;
    }
    const m = s / n;
    out[i] = Math.sqrt(Math.max(0, (s2 - n * m * m) / (n - 1)) * 252) * 100;
  }
  return out;
}
