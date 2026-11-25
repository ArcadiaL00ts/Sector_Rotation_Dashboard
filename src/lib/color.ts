import { interpolateRgb } from "d3-interpolate";

// Diverging: coral (negative) <- neutral slate -> teal green (positive).
// Poles differ in lightness as well as hue so they stay apart for red-green colorblind readers.
const NEG = "#f0605a";
const MID = "#262b34";
const POS = "#1fbf8f";
const toNeg = interpolateRgb(MID, NEG);
const toPos = interpolateRgb(MID, POS);

export function diverging(t: number): string {
  if (!Number.isFinite(t)) return "#16191f";
  const a = Math.pow(Math.min(1, Math.abs(t)), 0.85);
  return t >= 0 ? toPos(a) : toNeg(a);
}

export const DIVERGING_STOPS = [NEG, MID, POS];

export function withAlpha(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}
