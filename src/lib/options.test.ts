import { describe, expect, it } from "vitest";
import {
  analyzeSnapshot, bsDelta, bsPrice, bucketOf, despike, constantMaturity, GATE, historyPercentile, impliedVol, MIN_HISTORY,
  normCdf, oiNotUpdated, optionsSentiment, quoteMid, totals, type OptionsData, type Row, type Snapshot, type TickerDay,
} from "./options";
import { alignToDates } from "../../scripts/fetch-core";
import { buildThemes, realisedVol, type Model, type RawThemes, type SectorSeries } from "./model";

describe("Black-Scholes", () => {
  it("normal CDF", () => {
    expect(normCdf(0)).toBeCloseTo(0.5, 7);
    expect(normCdf(1.96)).toBeCloseTo(0.975, 4);
    expect(normCdf(-1)).toBeCloseTo(0.158655, 5);
  });

  it("prices match Hull's textbook example", () => {
    // Hull, Options Futures and Other Derivatives: S=42, K=40, r=10%, sigma=20%, T=0.5
    expect(bsPrice("C", 42, 40, 0.5, 0.1, 0.2)).toBeCloseTo(4.76, 2);
    expect(bsPrice("P", 42, 40, 0.5, 0.1, 0.2)).toBeCloseTo(0.81, 2);
  });

  it("put-call parity holds", () => {
    const c = bsPrice("C", 100, 105, 0.3, 0.04, 0.25), p = bsPrice("P", 100, 105, 0.3, 0.04, 0.25);
    expect(c - p).toBeCloseTo(100 - 105 * Math.exp(-0.04 * 0.3), 8);
  });

  it("deltas: ATM call near 0.5, call minus put is 1", () => {
    const dc = bsDelta("C", 100, 100, 0.25, 0, 0.2), dp = bsDelta("P", 100, 100, 0.25, 0, 0.2);
    expect(dc).toBeGreaterThan(0.5);
    expect(dc).toBeLessThan(0.53);
    expect(dc - dp).toBeCloseTo(1, 10);
  });

  it("implied vol recovers the input vol", () => {
    for (const sigma of [0.08, 0.2, 0.55, 1.2]) {
      for (const [side, K] of [["C", 90], ["C", 110], ["P", 95], ["P", 120]] as const) {
        const px = bsPrice(side, 100, K, 0.2, 0.03, sigma);
        expect(impliedVol(side, px, 100, K, 0.2, 0.03)).toBeCloseTo(sigma, 4);
      }
    }
  });

  it("implied vol is NaN below intrinsic or above the bound", () => {
    expect(impliedVol("C", 9, 110, 100, 0.2, 0)).toBeNaN();
    expect(impliedVol("P", 120, 100, 110, 0.2, 0)).toBeNaN();
    expect(impliedVol("C", 0, 100, 100, 0.2, 0)).toBeNaN();
  });
});

describe("quotes, buckets", () => {
  it("rejects one-sided and wide quotes", () => {
    expect(quoteMid(0, 1)).toBeNaN();
    expect(quoteMid(1, 2)).toBeNaN(); // spread 1 on a mid of 1.5 is 67%
    expect(quoteMid(1, 1.2)).toBeCloseTo(1.1, 10);
  });

  it("assigns DTE buckets at the edges", () => {
    expect(bucketOf(0)).toBe(0);
    expect(bucketOf(7)).toBe(0);
    expect(bucketOf(8)).toBe(1);
    expect(bucketOf(30)).toBe(1);
    expect(bucketOf(31)).toBe(2);
    expect(bucketOf(90)).toBe(3);
    expect(bucketOf(180)).toBe(4);
    expect(bucketOf(400)).toBe(5);
  });

  it("constant maturity interpolates in variance-time and refuses to extrapolate far", () => {
    const v = constantMaturity([{ dte: 20, v: 20 }, { dte: 40, v: 20 }]);
    expect(v).toBeCloseTo(20, 8);
    const w = constantMaturity([{ dte: 20, v: 10 }, { dte: 40, v: 30 }]);
    expect(w).toBeGreaterThan(20); // variance weighting lifts it above the simple average
    expect(constantMaturity([{ dte: 60, v: 20 }])).toBeNaN();
    expect(constantMaturity([{ dte: 40, v: 20 }])).toBe(20);
  });
});

/* builds a synthetic chain priced off a smile: puts richer than calls (downside skew) */
function chain(date: string, spot: number, exps: string[], oi: (exp: string, side: string, K: number) => number): Snapshot {
  const rows: Row[] = [];
  for (const exp of exps) {
    const T = Math.max(1, (Date.parse(exp) - Date.parse(date)) / 864e5) / 365;
    for (let K = spot * 0.8; K <= spot * 1.2 + 1e-9; K += spot * 0.025) {
      const k = +K.toFixed(2);
      for (const side of ["C", "P"] as const) {
        const sigma = 0.2 + 0.25 * Math.max(0, 1 - k / spot); // more vol below spot
        const px = bsPrice(side, spot, k, T, 0.04, sigma);
        rows.push([exp, side, k, +(px * 0.98).toFixed(4), +(px * 1.02).toFixed(4), px, 100, oi(exp, side, k)]);
      }
    }
  }
  return { ticker: "TEST", date, spot, rows };
}

describe("analyzeSnapshot", () => {
  const exps = ["2026-12-14", "2026-12-24", "2027-01-15", "2027-03-19"];
  const today = chain("2026-12-10", 100, exps, () => 1000);

  it("puts the 4 expiries in their buckets and finds downside skew", () => {
    const d = analyzeSnapshot(today, 4, null);
    expect(d.term.map((t) => t.dte)).toEqual([4, 14, 36, 99]);
    expect(d.buckets[0].callOi).toBeGreaterThan(0);
    expect(d.buckets[2].quoted).toBeGreaterThan(0);
    expect(d.iv30).toBeGreaterThan(18);
    expect(d.iv30).toBeLessThan(26);
    expect(d.rr30).toBeGreaterThan(0);
    expect(d.buckets[1].rr25).toBeGreaterThan(0);
  });

  it("a stale in-the-money quote does not move ATM IV", () => {
    const base = analyzeSnapshot(today, 4, null);
    // an after-hours ITM call quoted far above any sane price
    const stale = { ...today, rows: today.rows.map((r): Row => (r[0] === "2027-01-15" && r[1] === "C" && r[2] === 95 ? [r[0], "C", 95, 31, 33, 0, 0, 1000] : r)) };
    const d = analyzeSnapshot(stale, 4, null);
    expect(d.buckets[2].atmIv).toBeCloseTo(base.buckets[2].atmIv, 8);
    expect(d.iv30).toBeCloseTo(base.iv30, 8);
  });

  it("volume only counts for contracts that traded in the observed session", () => {
    const tagged = { ...today, rows: today.rows.map((r, i): Row => [r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], i % 2 ? "2026-12-10" : "2026-12-04"]) };
    const d = analyzeSnapshot(tagged, 4, null);
    const all = analyzeSnapshot(today, 4, null);
    const vol = (x: typeof d) => x.buckets.reduce((a, b) => a + b.callVol + b.putVol, 0);
    expect(vol(d)).toBe(vol(all) / 2);
  });

  it("falls back to the last trade only when the quote is unusable and the trade is from the session", () => {
    const pulled = (lastDate: string) => ({ ...today, rows: today.rows.map((r): Row => [r[0], r[1], r[2], 0, 4.9, r[5], r[6], r[7], lastDate]) });
    expect(analyzeSnapshot(pulled("2026-12-10"), 4, null).buckets[2].atmIv).toBeCloseTo(analyzeSnapshot(today, 4, null).buckets[2].atmIv, 1);
    expect(analyzeSnapshot(pulled("2026-12-03"), 4, null).buckets[2].atmIv).toBeNaN();
  });

  it("an expiry with no trade in the last few days is stale: no IV from it, OI still counted", () => {
    const tag = (r: Row, d: string): Row => [r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], d];
    const rows = today.rows.map((r) => tag(r, r[0] === "2027-01-15" ? "2026-12-04" : "2026-12-10"));
    const d = analyzeSnapshot({ ...today, rows }, 4, null);
    expect(d.buckets[2].stale).toBe(1);
    expect(d.buckets[2].atmIv).toBeNaN();
    expect(d.buckets[2].callOi).toBeGreaterThan(0);
    expect(d.buckets[1].stale).toBe(0);
    expect(Number.isFinite(d.buckets[1].atmIv)).toBe(true);
  });

  it("despike drops an isolated bad print but keeps a smooth smile", () => {
    const smooth = [90, 95, 100, 105, 110].map((K, i) => ({ K, iv: 0.3 - i * 0.02 }));
    expect(despike(smooth)).toHaveLength(5);
    const bad = smooth.map((p) => (p.K === 100 ? { ...p, iv: 1.2 } : p));
    expect(despike(bad).map((p) => p.K)).toEqual([90, 95, 105, 110]);
  });

  it("missing previous snapshot leaves OI change as NaN, not 0", () => {
    const d = analyzeSnapshot(today, 4, null);
    expect(d.buckets[1].oiChg).toBeNaN();
    expect(d.prevDate).toBeNull();
  });

  it("OI change is matched by contract and ignores contracts that expired", () => {
    // previous day had an extra expiry (2026-12-09) that has since rolled off with a huge OI
    const prev = chain("2026-12-09", 100, ["2026-12-09", ...exps], (e) => (e === "2026-12-09" ? 500000 : 1000));
    // today: one 8-30D expiry gained 10 contracts per row
    const cur = chain("2026-12-10", 100, exps, (e) => (e === "2026-12-24" ? 1010 : 1000));
    const d = analyzeSnapshot(cur, 4, prev);
    expect(d.prevDate).toBe("2026-12-09");
    expect(d.buckets[0].oiChg).toBe(0); // the expired 500k is not read as unwinding
    const rows = cur.rows.filter((r) => r[0] === "2026-12-24").length;
    expect(d.buckets[1].oiChg).toBe(rows * 10);
    expect(d.buckets[1].oiChgPct).toBeCloseTo(1, 6);
  });

  it("liquidity gate marks thin buckets", () => {
    const thin = chain("2026-12-10", 100, ["2027-01-15"], () => 1);
    const d = analyzeSnapshot(thin, 4, null);
    expect(d.buckets[2].thin).toBe(true);
    expect(d.buckets[2].callOi + d.buckets[2].putOi).toBeLessThan(GATE.minOi);
    const ok = analyzeSnapshot(today, 4, null);
    expect(ok.buckets[2].thin).toBe(false);
  });

  it("empty bucket: no expiry there means NaN IV, not 0, and is not called thin", () => {
    const d = analyzeSnapshot(today, 4, null);
    expect(d.buckets[5].atmIv).toBeNaN();
    expect(d.buckets[5].expiries).toBe(0);
    expect(d.buckets[5].thin).toBe(false);
  });
});

describe("history gates", () => {
  const day = (rr: number, pc: number): TickerDay => ({
    spot: 100, prevDate: null, iv30: 20, rr30: rr, term: [],
    buckets: [{ callVol: 0, putVol: 0, callOi: 100, putOi: 100 * pc, quoted: 10, expiries: 1, stale: 0, atmIv: 20, rr25: rr, deltaNotional: 0, oiChg: NaN, oiChgPct: NaN, thin: false }],
  });
  const make = (n: number): OptionsData => {
    const dates = Array.from({ length: n }, (_, i) => `2026-01-${String(i + 1).padStart(2, "0")}`);
    return { builtAt: "", dates, failures: {}, tickers: { XLF: Object.fromEntries(dates.map((d, i) => [d, day(i, 1 + i / 10)])) } };
  };

  it("no percentile or sentiment before 20 sessions", () => {
    const data = make(MIN_HISTORY - 1);
    const last = data.dates[data.dates.length - 1];
    expect(historyPercentile(data, "XLF", last, (d) => d.rr30)).toBeNaN();
    expect(optionsSentiment(data, "XLF", last)).toBeNaN();
  });

  it("highest skew and put/call on record reads as the lowest sentiment", () => {
    const data = make(25);
    const last = data.dates[24];
    expect(historyPercentile(data, "XLF", last, (d) => d.rr30)).toBe(100);
    expect(optionsSentiment(data, "XLF", last)).toBe(0);
    expect(totals(data.tickers.XLF[last]).pcOi).toBeCloseTo(3.4, 8);
  });
});

describe("oiNotUpdated", () => {
  const prev = chain("2026-12-09", 100, ["2026-12-24"], () => 1000);
  const same = chain("2026-12-10", 100, ["2026-12-24"], () => 1000);
  const moved = chain("2026-12-10", 100, ["2026-12-24"], () => 1010);
  const make = (...days: TickerDay[]): OptionsData => ({
    builtAt: "", dates: ["2026-12-10"], failures: {},
    tickers: Object.fromEntries(days.map((d, i) => [`T${i}`, { "2026-12-10": d }])),
  });

  it("flags a session where no ticker's open interest moved", () => {
    expect(oiNotUpdated(make(analyzeSnapshot(same, 4, prev), analyzeSnapshot(same, 4, prev)), "2026-12-10")).toBe(true);
  });

  it("one ticker moving is enough to trust the zeros elsewhere", () => {
    expect(oiNotUpdated(make(analyzeSnapshot(same, 4, prev), analyzeSnapshot(moved, 4, prev)), "2026-12-10")).toBe(false);
  });

  it("does not flag a first snapshot or a date without one", () => {
    const data = make(analyzeSnapshot(same, 4, null));
    expect(oiNotUpdated(data, "2026-12-10")).toBe(false);
    expect(oiNotUpdated(data, "2026-12-11")).toBe(false);
  });
});

describe("themes", () => {
  it("alignToDates pads a late starter with null and rejects interior gaps", () => {
    const dates = ["d1", "d2", "d3", "d4"];
    const bar = { c: 1, rc: 1, v: 1 };
    const late = alignToDates(new Map([["d3", bar], ["d4", bar]]), dates);
    expect(late.ok && late.series.c).toEqual([null, null, 1, 1]);
    const gap = alignToDates(new Map([["d1", bar], ["d3", bar], ["d4", bar]]), dates);
    expect(gap.ok).toBe(false);
  });

  it("a short-history theme keeps the core dates and stays NaN before its start", () => {
    const n = 300;
    const dates = Array.from({ length: n }, (_, i) => `d${i}`);
    const pc = Array.from({ length: n }, (_, i) => 100 + Math.sin(i / 9) * 3 + i * 0.01);
    const parent = { sector: { ticker: "XLK" }, close: pc } as unknown as SectorSeries;
    const model = { dates, sectors: [parent] } as unknown as Model;
    const first = 120;
    const raw: RawThemes = {
      fetchedAt: "", dates, excluded: [],
      series: { SMH: {
        c: pc.map((x, i) => (i < first ? null : x * (1 + Math.max(0, i - 260) * 0.004))),
        rc: pc.map((x, i) => (i < first ? null : x)),
        v: pc.map((_, i) => (i < first ? null : 1000 + (i % 7) * 50)),
      } },
    };
    const [t] = buildThemes(raw, model);
    expect(t.close.length).toBe(n);
    expect(t.first).toBe(first);
    expect(t.rvol[first + 5]).toBeNaN();
    expect(t.close[first - 1]).toBeNaN();
    expect(Number.isFinite(t.rvol[n - 1])).toBe(true);
    expect(t.rsRatio[n - 1]).toBeGreaterThan(100); // outperforming its parent
  });

  it("a themes file from another fetch is ignored", () => {
    const model = { dates: ["a", "b"], sectors: [] } as unknown as Model;
    expect(buildThemes({ fetchedAt: "", dates: ["a"], series: {}, excluded: [] }, model)).toEqual([]);
  });
});

describe("realised vol", () => {
  it("constant returns give zero vol, alternating returns give positive", () => {
    const flat = Array.from({ length: 30 }, (_, i) => 100 * 1.01 ** i);
    expect(realisedVol(flat)[29]).toBeCloseTo(0, 6);
    const zig = Array.from({ length: 30 }, (_, i) => (i % 2 ? 101 : 99));
    expect(realisedVol(zig)[29]).toBeGreaterThan(20);
    expect(realisedVol(zig)[10]).toBeNaN();
  });
});
