// Pure options analytics. Shared by the Node aggregator (scripts/sync-options.ts) and the browser.
// Yahoo gives no Greeks, and its IV is noisy, so implied volatility is solved from the bid/ask mid with
// Black-Scholes (European, no dividends). ETF options are American, so this is an approximation.
// Missing data is NaN (null in JSON), never 0.

/* ---------- Black-Scholes ---------- */

/** Standard normal CDF (Abramowitz and Stegun 26.2.17, error below 7.5e-8). */
export function normCdf(x: number): number {
  const k = 1 / (1 + 0.2316419 * Math.abs(x));
  const poly = k * (0.31938153 + k * (-0.356563782 + k * (1.781477937 + k * (-1.821255978 + k * 1.330274429))));
  const p = 1 - (Math.exp(-(x * x) / 2) / Math.sqrt(2 * Math.PI)) * poly;
  return x >= 0 ? p : 1 - p;
}

export type Side = "C" | "P";

function d1d2(S: number, K: number, T: number, r: number, sigma: number) {
  const v = sigma * Math.sqrt(T);
  const d1 = (Math.log(S / K) + (r + (sigma * sigma) / 2) * T) / v;
  return [d1, d1 - v] as const;
}

export function bsPrice(side: Side, S: number, K: number, T: number, r: number, sigma: number): number {
  const [d1, d2] = d1d2(S, K, T, r, sigma);
  const df = Math.exp(-r * T);
  return side === "C" ? S * normCdf(d1) - K * df * normCdf(d2) : K * df * normCdf(-d2) - S * normCdf(-d1);
}

export function bsDelta(side: Side, S: number, K: number, T: number, r: number, sigma: number): number {
  const [d1] = d1d2(S, K, T, r, sigma);
  return side === "C" ? normCdf(d1) : normCdf(d1) - 1;
}

/** Implied volatility by bisection. NaN when the price sits outside the no-arbitrage bounds. */
export function impliedVol(side: Side, price: number, S: number, K: number, T: number, r: number): number {
  if (!(price > 0) || !(T > 0) || !(S > 0) || !(K > 0)) return NaN;
  const df = Math.exp(-r * T);
  const lower = side === "C" ? Math.max(0, S - K * df) : Math.max(0, K * df - S);
  const upper = side === "C" ? S : K * df;
  if (price <= lower + 1e-9 || price >= upper) return NaN;
  let lo = 0.001, hi = 5;
  if (bsPrice(side, S, K, T, r, hi) < price) return NaN;
  for (let i = 0; i < 100 && hi - lo > 1e-6; i++) {
    const mid = (lo + hi) / 2;
    if (bsPrice(side, S, K, T, r, mid) > price) hi = mid; else lo = mid;
  }
  return (lo + hi) / 2;
}

/* ---------- quotes, buckets, gates ---------- */

/** Usable mid price, or NaN if the quote is one-sided or the spread is wider than 50% of the mid. */
export function quoteMid(bid: number, ask: number): number {
  if (!(bid > 0) || !(ask > 0) || ask < bid) return NaN;
  const mid = (bid + ask) / 2;
  return (ask - bid) / mid > 0.5 ? NaN : mid;
}

export const BUCKETS = [
  { label: "0-7D", lo: 0, hi: 7 },
  { label: "8-30D", lo: 8, hi: 30 },
  { label: "31-60D", lo: 31, hi: 60 },
  { label: "61-90D", lo: 61, hi: 90 },
  { label: "91-180D", lo: 91, hi: 180 },
  { label: "181D+", lo: 181, hi: Infinity },
] as const;

export function bucketOf(dte: number): number {
  return BUCKETS.findIndex((b) => dte >= b.lo && dte <= b.hi);
}

/** A bucket shows "thin" instead of numbers below these. Set from the Phase 0 probe of sector ETF chains. */
export const GATE = { minOi: 2000, minQuoted: 8 } as const;

/** Percentiles and the Options Sentiment score need this many snapshots. */
export const MIN_HISTORY = 20;
/** Maturity Migration needs this many snapshots. */
export const MIN_MIGRATION = 5;

/* ---------- snapshots (raw collector output) ---------- */

/**
 * One contract: [expiry YYYY-MM-DD, side, strike, bid, ask, last price, volume, open interest, last trade date].
 * Yahoo's volume belongs to the last session the contract traded, so it only counts when the last trade
 * date is the observed session. Rows saved before the date was added have 8 fields.
 */
export type Row = [string, Side, number, number, number, number, number, number, string?];

/** Did this contract trade in the observed session? Unknown (older rows) counts as yes. */
const tradedOn = (row: Row, date: string) => row[8] == null || row[8] === date;

export type Snapshot = {
  ticker: string;
  date: string; // observation date: the session the quotes belong to (New York)
  spot: number;
  rows: Row[];
};

export const dayDiff = (a: string, b: string) =>
  Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5);

/* ---------- aggregates ---------- */

export type BucketStats = {
  callVol: number; putVol: number; callOi: number; putOi: number;
  quoted: number; // contracts with a usable price (two-sided quote, or a trade in the session)
  expiries: number; // listed expiries in this bucket; 0 means "no expiry", which is not the same as thin
  stale: number; // expiries whose data looked frozen (no trade within STALE_DAYS), left out of IV, skew and OI change
  atmIv: number; // percent
  rr25: number; // 25-delta put IV minus 25-delta call IV, vol points; positive = downside protection is pricier
  deltaNotional: number; // Σ volume × delta × 100 × spot (calls add, puts subtract), dollars
  oiChg: number; // contract-matched OI change since the previous snapshot
  oiChgPct: number; // oiChg as % of the matched contracts' previous OI
  thin: boolean;
};

export type TermPoint = { exp: string; dte: number; atmIv: number; rr25: number };

export type TickerDay = {
  spot: number;
  prevDate: string | null; // snapshot the OI change is measured against
  iv30: number; // 30-day constant-maturity ATM IV, percent
  rr30: number; // 30-day constant-maturity 25-delta risk reversal, vol points
  buckets: BucketStats[];
  term: TermPoint[];
};

type Priced = { side: Side; K: number; iv: number; delta: number };

/** Above this the solved IV is treated as a bad quote, not a market view. */
const MAX_IV = 3;
/** A smile point this far above (or below) both neighbours is a bad print, not a kink in the smile. */
const SPIKE = { up: 1.4, down: 0.6 };

/** Drops isolated spikes from a strike-sorted smile, e.g. an adjusted contract or a stale quote. */
export function despike<T extends { K: number; iv: number }>(pts: T[]): T[] {
  const s = [...pts].sort((a, b) => a.K - b.K);
  if (s.length < 3) return s;
  return s.filter((p, i) => {
    const nb = [s[i - 1], s[i + 1]].filter(Boolean).map((q) => q.iv);
    return !(p.iv > SPIKE.up * Math.max(...nb) || p.iv < SPIKE.down * Math.min(...nb));
  });
}

function expiryStats(rows: Row[], S: number, T: number, r: number, date: string) {
  // The smile is read from out-of-the-money options only (calls at or above the forward, puts at or below):
  // in-the-money quotes are thin and often stale after hours. Both sides of a strike then share that IV
  // (put-call parity), which gives a delta for in-the-money contracts too.
  // Price: the bid/ask mid; if the quote is unusable (quotes are often pulled after the close), the last
  // trade, but only if it happened in the observed session.
  const F = S * Math.exp(r * T);
  const raw: { side: Side; K: number; iv: number }[] = [];
  let quoted = 0;
  for (const row of rows) {
    const [, side, K, bid, ask, last] = row;
    let px = quoteMid(bid, ask);
    if (!Number.isFinite(px) && last > 0 && row[8] === date) px = last;
    if (!Number.isFinite(px)) continue;
    quoted++;
    const otm = side === "C" ? K >= F : K <= F;
    if (!otm) continue;
    const iv = impliedVol(side, px, S, K, T, r);
    if (!Number.isFinite(iv) || iv > MAX_IV) continue;
    raw.push({ side, K, iv });
  }
  const priced: Priced[] = (["C", "P"] as const).flatMap((side) =>
    despike(raw.filter((p) => p.side === side)).map((p) => ({ ...p, delta: bsDelta(side, S, p.K, T, r, p.iv) })));
  const smile = new Map(priced.map((p) => [p.K, p.iv]));
  // ATM: the out-of-the-money call and put struck closest to the forward, averaged. Both are required:
  // a single side after hours is too often a stale print.
  const nearest = (side: Side) =>
    priced.filter((p) => p.side === side).sort((a, b) => Math.abs(a.K - F) - Math.abs(b.K - F))[0];
  const atm = [nearest("C"), nearest("P")].filter((p): p is Priced => !!p && Math.abs(p.K / F - 1) < 0.05);
  const atmIv = atm.length === 2 ? ((atm[0].iv + atm[1].iv) / 2) * 100 : NaN;
  // 25-delta wings: the contract whose delta is closest to +/-0.25, if one lands within 0.10..0.40.
  // A wing more than 2x (or under half) the ATM level is a bad print, so skew is left blank rather than wild.
  const ref = Number.isFinite(atmIv) ? atmIv / 100 : NaN;
  const wing = (side: Side, target: number) => {
    const c = priced.filter((p) => p.side === side && Math.abs(p.delta) >= 0.1 && Math.abs(p.delta) <= 0.4)
      .sort((a, b) => Math.abs(a.delta - target) - Math.abs(b.delta - target))[0];
    return c && c.iv >= ref * 0.5 && c.iv <= ref * 2 ? c.iv : NaN;
  };
  const rr25 = (wing("P", -0.25) - wing("C", 0.25)) * 100;
  const deltaOf = (side: Side, K: number) => {
    const iv = smile.get(K);
    return iv == null ? null : bsDelta(side, S, K, T, r, iv);
  };
  return { atmIv, rr25, quoted, deltaOf };
}

const mean = (xs: number[]) => {
  const v = xs.filter(Number.isFinite);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN;
};

/** Interpolates a term structure to a constant maturity. Variance-time for IV, linear for skew. */
export function constantMaturity(term: { dte: number; v: number }[], target = 30, variance = true): number {
  const pts = term.filter((p) => Number.isFinite(p.v) && p.dte > 0).sort((a, b) => a.dte - b.dte);
  if (!pts.length) return NaN;
  const below = [...pts].reverse().find((p) => p.dte <= target);
  const above = pts.find((p) => p.dte >= target);
  if (below && above) {
    if (below.dte === above.dte) return below.v;
    const w = (target - below.dte) / (above.dte - below.dte);
    if (!variance) return below.v + w * (above.v - below.v);
    const v0 = below.v * below.v * below.dte, v1 = above.v * above.v * above.dte;
    return Math.sqrt(Math.max(0, v0 + w * (v1 - v0)) / target);
  }
  // no bracket: only extrapolate flat from an expiry within 15 days of the target
  const near = below ?? above!;
  return Math.abs(near.dte - target) <= 15 ? near.v : NaN;
}

const key = (r: Row) => `${r[0]}|${r[1]}|${r[2]}`;

/**
 * Yahoo sometimes serves a frozen chain for an expiry: every contract's last trade is days old, even on
 * liquid monthlies. If the newest trade in an expiry is more than this many days before the session, its
 * quotes are not trusted. Older rows without trade dates are never called stale.
 */
export const STALE_DAYS = 3;
export function isStaleExpiry(rows: Row[], date: string): boolean {
  const dates = rows.map((r) => r[8]).filter((d): d is string => !!d);
  if (!dates.length) return rows.some((r) => r.length > 8);
  return dayDiff(dates.reduce((a, b) => (a > b ? a : b)), date) > STALE_DAYS;
}

/**
 * Turns one snapshot into per-bucket stats. `prev` is the previous snapshot of the same ticker:
 * OI change is summed only over contracts present in both and not yet expired, so contracts rolling
 * off at expiry are never read as positions being closed.
 */
export function analyzeSnapshot(snap: Snapshot, ratePct: number, prev: Snapshot | null): TickerDay {
  const r = Number.isFinite(ratePct) ? ratePct / 100 : 0.04;
  const S = snap.spot;
  const buckets: BucketStats[] = BUCKETS.map(() => ({
    callVol: 0, putVol: 0, callOi: 0, putOi: 0, quoted: 0, expiries: 0, stale: 0, atmIv: NaN, rr25: NaN,
    deltaNotional: 0, oiChg: prev ? 0 : NaN, oiChgPct: NaN, thin: false,
  }));
  const prevOi = new Map(prev ? prev.rows.map((x) => [key(x), x[7]]) : []);
  const prevBase = BUCKETS.map(() => 0);
  const byExp = new Map<string, Row[]>();
  for (const row of snap.rows) {
    if (row[0] < snap.date) continue;
    const list = byExp.get(row[0]) ?? [];
    list.push(row);
    byExp.set(row[0], list);
  }

  const term: TermPoint[] = [];
  const perBucket: { atm: number[]; rr: number[] }[] = BUCKETS.map(() => ({ atm: [], rr: [] }));
  for (const [exp, rows] of [...byExp].sort((a, b) => a[0].localeCompare(b[0]))) {
    const dte = dayDiff(snap.date, exp);
    const b = bucketOf(dte);
    if (b < 0) continue;
    // time to the 16:00 ET close on expiry day; a same-day expiry gets a floor of a few hours
    const T = Math.max(dte, 0.25) / 365;
    const stale = isStaleExpiry(rows, snap.date);
    const st = stale ? { atmIv: NaN, rr25: NaN, quoted: 0, deltaOf: () => null } : expiryStats(rows, S, T, r, snap.date);
    const B = buckets[b];
    B.quoted += st.quoted;
    B.expiries++;
    if (stale) B.stale++;
    for (const row of rows) {
      const [, side, K, , , , rawVol, oi] = row;
      const vol = tradedOn(row, snap.date) ? rawVol : 0;
      if (side === "C") { B.callVol += vol; B.callOi += oi; } else { B.putVol += vol; B.putOi += oi; }
      const d = st.deltaOf(side, K);
      if (d != null) B.deltaNotional += vol * d * 100 * S;
      if (prev && !stale) {
        const p = prevOi.get(key(row));
        if (p != null) { B.oiChg += oi - p; prevBase[b] += p; }
      }
    }
    perBucket[b].atm.push(st.atmIv);
    perBucket[b].rr.push(st.rr25);
    term.push({ exp, dte, atmIv: st.atmIv, rr25: st.rr25 });
  }

  buckets.forEach((B, b) => {
    B.thin = B.expiries > 0 && (B.callOi + B.putOi < GATE.minOi || B.quoted < GATE.minQuoted);
    B.atmIv = mean(perBucket[b].atm);
    B.rr25 = mean(perBucket[b].rr);
    B.oiChgPct = prev && prevBase[b] > 0 ? (B.oiChg / prevBase[b]) * 100 : NaN;
  });

  return {
    spot: S,
    prevDate: prev?.date ?? null,
    iv30: constantMaturity(term.map((t) => ({ dte: t.dte, v: t.atmIv }))),
    rr30: constantMaturity(term.map((t) => ({ dte: t.dte, v: t.rr25 })), 30, false),
    buckets,
    term,
  };
}

/* ---------- options.json (aggregate shipped to the browser) ---------- */

export type OptionsData = {
  builtAt: string;
  dates: string[]; // snapshot dates, ascending
  tickers: Record<string, Record<string, TickerDay>>;
  failures: Record<string, string[]>; // date -> tickers that failed that day
};

/** JSON turns NaN into null; this turns it back so every consumer sees NaN for missing. */
export function hydrate(data: OptionsData): OptionsData {
  const n = (x: unknown) => (x == null ? NaN : (x as number));
  for (const days of Object.values(data.tickers)) {
    for (const d of Object.values(days)) {
      d.iv30 = n(d.iv30); d.rr30 = n(d.rr30); d.spot = n(d.spot);
      for (const b of d.buckets) {
        for (const k of ["callVol", "putVol", "callOi", "putOi", "quoted", "expiries", "stale", "atmIv", "rr25", "deltaNotional", "oiChg", "oiChgPct"] as const) b[k] = n(b[k]);
      }
      for (const t of d.term) { t.atmIv = n(t.atmIv); t.rr25 = n(t.rr25); }
    }
  }
  return data;
}

export const ratio = (num: number, den: number) => (den > 0 ? num / den : NaN);

/** Whole-chain totals for a day (thin buckets included: totals are counts, not estimates). */
export function totals(d: TickerDay) {
  const s = (k: keyof BucketStats) => d.buckets.reduce((a, b) => a + (b[k] as number || 0), 0);
  const callOi = s("callOi"), putOi = s("putOi"), callVol = s("callVol"), putVol = s("putVol");
  return { callOi, putOi, callVol, putVol, pcOi: ratio(putOi, callOi), pcVol: ratio(putVol, callVol), oi: callOi + putOi, vol: callVol + putVol };
}

/** Snapshots on or before a date, for "building history: N of 20". */
export const sessionsUpTo = (data: OptionsData, date: string) => data.dates.filter((d) => d <= date).length;

/**
 * True when open interest did not move in any bucket of any ticker since the previous snapshot. That does not
 * happen across a whole session: it means Yahoo had not published new open interest when the snapshot was
 * taken, so the change is unknown, not zero.
 */
export function oiNotUpdated(data: OptionsData, date: string): boolean {
  const compared = Object.values(data.tickers).flatMap((days) => days[date]?.buckets ?? []).filter((b) => Number.isFinite(b.oiChgPct));
  return compared.length > 0 && compared.every((b) => b.oiChg === 0);
}

/** Percentile (0..100) of the value on `date` within this ticker's own snapshot history, or NaN below MIN_HISTORY. */
export function historyPercentile(data: OptionsData, ticker: string, date: string, get: (d: TickerDay) => number): number {
  const days = data.tickers[ticker];
  if (!days?.[date]) return NaN;
  const xs = data.dates.filter((d) => d <= date && days[d]).map((d) => get(days[d])).filter(Number.isFinite);
  const x = get(days[date]);
  if (xs.length < MIN_HISTORY || !Number.isFinite(x)) return NaN;
  return (xs.filter((v) => v <= x).length / xs.length) * 100;
}

/**
 * Options Sentiment (0..100), never blended into the Activity or Direction scores.
 * Low = downside protection is unusually in demand for this ticker (skew and put/call OI both high vs its own history).
 * NaN until MIN_HISTORY snapshots exist.
 */
export function optionsSentiment(data: OptionsData, ticker: string, date: string): number {
  const skew = historyPercentile(data, ticker, date, (d) => d.rr30);
  const pc = historyPercentile(data, ticker, date, (d) => totals(d).pcOi);
  if (!Number.isFinite(skew) || !Number.isFinite(pc)) return NaN;
  return 100 - (skew + pc) / 2;
}
