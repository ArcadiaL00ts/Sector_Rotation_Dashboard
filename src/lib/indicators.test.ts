import { describe, expect, it } from "vitest";
import {
  sma, ema, rsi, rvol, upDownVolRatio, rrg, quadrant, activityScore, directionScore, ACTIVITY_WEIGHTS, DIRECTION_WEIGHTS,
} from "./indicators";

describe("activity and direction scores", () => {
  it("each set of weights sums to 1", () => {
    for (const w of [ACTIVITY_WEIGHTS, DIRECTION_WEIGHTS]) {
      expect(Object.values(w).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
    }
  });
  it("neutral inputs score 50, strong inputs score high", () => {
    expect(activityScore(50, 50)).toBeCloseTo(50, 6);
    expect(directionScore(1, 100)).toBeCloseTo(50, 6);
    expect(activityScore(100, 80)).toBeGreaterThan(85);
    expect(directionScore(2, 102)).toBeGreaterThan(85);
  });
  it("a heavy-volume selloff is high Activity but low Direction", () => {
    expect(activityScore(98, 80)).toBeGreaterThan(80);
    expect(directionScore(0.4, 97.5)).toBeLessThan(15);
  });
  it("returns NaN when an input is missing", () => {
    expect(activityScore(NaN, 50)).toBeNaN();
    expect(directionScore(1, NaN)).toBeNaN();
  });
});

// Classic Wilder RSI example series (StockCharts "RSI" ChartSchool table)
const closes = [
  44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.1, 45.42, 45.84, 46.08, 45.89, 46.03, 45.61, 46.28, 46.28,
  46.0, 46.03, 46.41, 46.22, 45.64, 46.21, 46.25, 45.71, 46.45, 45.78, 45.35, 44.03, 44.18, 44.22, 44.57,
  43.42, 42.66, 43.13,
];

describe("indicators", () => {
  it("sma", () => {
    expect(sma([1, 2, 3, 4, 5], 3).slice(2)).toEqual([2, 3, 4]);
    expect(Number.isNaN(sma([1, 2], 3)[1])).toBe(true);
  });

  it("ema seeds with sma", () => {
    const e = ema([1, 2, 3, 4, 5], 3);
    expect(e[2]).toBe(2);
    expect(e[3]).toBeCloseTo(3, 6);
  });

  it("rsi matches the StockCharts reference", () => {
    const r = rsi(closes, 14);
    expect(Math.abs(r[14] - 70.53)).toBeLessThan(0.1);
    expect(Math.abs(r[15] - 66.32)).toBeLessThan(0.1);
    expect(r[32]).toBeCloseTo(37.79, 1);
  });

  it("rvol compares to prior average", () => {
    const v = [10, 10, 10, 10, 20];
    expect(rvol(v, 4)[4]).toBe(2);
  });

  it("up/down volume ratio", () => {
    const c = [1, 2, 1, 2];
    const v = [0, 30, 10, 30];
    expect(upDownVolRatio(c, v, 3)[3]).toBe(6);
  });

  it("rrg: outperforming sector ends with ratio > 100", () => {
    const n = 200;
    const bench = Array.from({ length: n }, (_, i) => 100 + Math.sin(i / 7));
    const sector = bench.map((b, i) => b * (1 + (i > 150 ? (i - 150) * 0.004 : 0)));
    const { ratio, momentum } = rrg(sector, bench);
    expect(ratio[n - 1]).toBeGreaterThan(100);
    expect(Number.isFinite(momentum[n - 1])).toBe(true);
    expect(quadrant(101, 101)).toBe("Leading");
    expect(quadrant(99, 101)).toBe("Improving");
  });
});
