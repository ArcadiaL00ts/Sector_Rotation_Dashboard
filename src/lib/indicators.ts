// Pure indicator functions. Arrays are aligned by session index; NaN marks "not enough history".

export function sma(xs: number[], n: number): number[] {
  const out = new Array(xs.length).fill(NaN);
  let sum = 0;
  for (let i = 0; i < xs.length; i++) {
    sum += xs[i];
    if (i >= n) sum -= xs[i - n];
    if (i >= n - 1) out[i] = sum / n;
  }
  return out;
}

export function ema(xs: number[], n: number): number[] {
  const out = new Array(xs.length).fill(NaN);
  const k = 2 / (n + 1);
  let prev = NaN;
  let start = xs.findIndex((x) => !Number.isNaN(x));
  if (start < 0) return out;
  for (let i = start; i < xs.length; i++) {
    if (i < start + n - 1) continue;
    if (Number.isNaN(prev)) {
      let s = 0;
      for (let j = i - n + 1; j <= i; j++) s += xs[j];
      prev = s / n;
    } else {
      prev = xs[i] * k + prev * (1 - k);
    }
    out[i] = prev;
  }
  return out;
}

/** Wilder RSI. Works on price or volume. */
export function rsi(xs: number[], n = 14): number[] {
  const out = new Array(xs.length).fill(NaN);
  if (xs.length <= n) return out;
  let gain = 0, loss = 0;
  for (let i = 1; i <= n; i++) {
    const d = xs[i] - xs[i - 1];
    if (d > 0) gain += d; else loss -= d;
  }
  gain /= n; loss /= n;
  const val = (g: number, l: number) => (l === 0 ? (g === 0 ? 50 : 100) : 100 - 100 / (1 + g / l));
  out[n] = val(gain, loss);
  for (let i = n + 1; i < xs.length; i++) {
    const d = xs[i] - xs[i - 1];
    gain = (gain * (n - 1) + Math.max(d, 0)) / n;
    loss = (loss * (n - 1) + Math.max(-d, 0)) / n;
    out[i] = val(gain, loss);
  }
  return out;
}

/** Relative volume: today's volume over the average of the prior n sessions. */
export function rvol(v: number[], n = 20): number[] {
  const out = new Array(v.length).fill(NaN);
  let sum = 0;
  for (let i = 0; i < v.length; i++) {
    if (i >= n) out[i] = v[i] / (sum / n);
    sum += v[i];
    if (i >= n) sum -= v[i - n];
  }
  return out;
}

/** Volume on up closes divided by volume on down closes, over a rolling window. */
export function upDownVolRatio(c: number[], v: number[], n = 20): number[] {
  const out = new Array(c.length).fill(NaN);
  for (let i = n; i < c.length; i++) {
    let up = 0, dn = 0;
    for (let j = i - n + 1; j <= i; j++) {
      if (c[j] > c[j - 1]) up += v[j];
      else if (c[j] < c[j - 1]) dn += v[j];
    }
    out[i] = dn === 0 ? up > 0 ? 3 : 1 : up / dn;
  }
  return out;
}

export function pctFrom(c: number[], ma: number[]): number[] {
  return c.map((x, i) => (Number.isNaN(ma[i]) ? NaN : (x / ma[i] - 1) * 100));
}

function rollingZ(xs: number[], n: number): number[] {
  const out = new Array(xs.length).fill(NaN);
  for (let i = n - 1; i < xs.length; i++) {
    let s = 0, s2 = 0, k = 0;
    for (let j = i - n + 1; j <= i; j++) {
      if (Number.isNaN(xs[j])) continue;
      s += xs[j]; s2 += xs[j] * xs[j]; k++;
    }
    if (k < n * 0.8) continue;
    const m = s / k;
    const sd = Math.sqrt(Math.max(s2 / k - m * m, 1e-12));
    out[i] = (xs[i] - m) / sd;
  }
  return out;
}

/**
 * Relative Rotation Graph coordinates (approximation of the JdK method).
 * RS-Ratio: smoothed relative strength vs benchmark, normalized around 100.
 * RS-Momentum: rate of change of RS-Ratio, normalized around 100.
 */
export function rrg(c: number[], bench: number[], smooth = 10, window = 52, mom = 5) {
  const rs = c.map((x, i) => (100 * x) / bench[i]);
  const rsSmooth = ema(rs, smooth);
  const trend = ema(rs, smooth * 3);
  const rel = rsSmooth.map((x, i) => (Number.isNaN(trend[i]) ? NaN : (x / trend[i] - 1) * 100));
  const ratio = rollingZ(rel, window).map((z) => 100 + z);
  const roc = ratio.map((x, i) => (i < mom || Number.isNaN(ratio[i - mom]) ? NaN : x - ratio[i - mom]));
  const momentum = rollingZ(roc, window).map((z) => 100 + z);
  return { ratio, momentum };
}

export type Quadrant = "Leading" | "Weakening" | "Lagging" | "Improving";
export function quadrant(ratio: number, momentum: number): Quadrant {
  if (ratio >= 100) return momentum >= 100 ? "Leading" : "Weakening";
  return momentum >= 100 ? "Improving" : "Lagging";
}

/** Percentile rank of the last value in a trailing window (0..100). */
export function rollingPercentile(xs: number[], n = 120): number[] {
  const out = new Array(xs.length).fill(NaN);
  for (let i = 0; i < xs.length; i++) {
    if (Number.isNaN(xs[i])) continue;
    let below = 0, k = 0;
    for (let j = Math.max(0, i - n + 1); j <= i; j++) {
      if (Number.isNaN(xs[j])) continue;
      k++;
      if (xs[j] <= xs[i]) below++;
    }
    if (k >= 20) out[i] = (below / k) * 100;
  }
  return out;
}

const clamp = (x: number, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, x));

/**
 * Activity and Direction weights. Single source of truth: the scores and the Methodology tab both read these.
 * Activity has no sign (a heavy selloff is high activity); Direction says which way the money leans.
 */
export const ACTIVITY_WEIGHTS = {
  volRsi: 0.5,
  rvol: 0.5,
} as const;

export const DIRECTION_WEIGHTS = {
  upDown: 0.55,
  rsMom: 0.45,
} as const;

/** Maps the up/down volume ratio to 0..100 (1 = 50, 2 = 90, 0.5 = 10). */
export const udToScore = (ratio: number) => clamp(50 + Math.log2(ratio) * 40);
/** Maps RS-Momentum to 0..100 (100 = 50, +2 SD = 100, -2 SD = 0). */
export const momToScore = (rsMom: number) => clamp(50 + (rsMom - 100) * 25);

/** Activity Score 0..100: how unusual and how expanding trading is. Says nothing about buying vs selling. */
export function activityScore(rvolPct: number, volRsi: number): number {
  if ([rvolPct, volRsi].some(Number.isNaN)) return NaN;
  const w = ACTIVITY_WEIGHTS;
  return clamp(w.rvol * rvolPct + w.volRsi * volRsi);
}

/** Direction Score 0..100: above 50 = volume leans to up days and relative strength is improving. */
export function directionScore(udRatio: number, rsMom: number): number {
  if ([udRatio, rsMom].some(Number.isNaN)) return NaN;
  const w = DIRECTION_WEIGHTS;
  return clamp(w.upDown * udToScore(udRatio) + w.rsMom * momToScore(rsMom));
}
