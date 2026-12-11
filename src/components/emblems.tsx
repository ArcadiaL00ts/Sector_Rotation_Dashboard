import { animate, motion, useAnimationFrame, useMotionValue, useReducedMotion } from "motion/react";
import { arc } from "d3-shape";
import { useEffect } from "react";
import { SECTORS } from "../lib/sectors";

/* Hand-built panel emblems. Each is a small multi-part SVG that plays a short
   animation when its panel is hovered (`active`) and settles back afterwards. */

export type EmblemProps = { active: boolean; color: string; size?: number };

const svgProps = (size: number) => ({
  width: size, height: size, viewBox: "0 0 24 24", fill: "none", "aria-hidden": true, className: "overflow-visible",
});

/* ---------- Heat Map of Flows: thermal tiles ---------- */
const TILE = 5.4, GAP = 1.6, ORIGIN = (24 - (3 * TILE + 2 * GAP)) / 2;
const TILE_OPACITY = [
  [0.28, 0.5, 1],
  [0.45, 0.72, 0.38],
  [0.7, 0.32, 0.55],
];
const HOT = { r: 0, c: 2 };

export function ThermalTiles({ active, color, size = 22 }: EmblemProps) {
  return (
    <svg {...svgProps(size)}>
      {TILE_OPACITY.flatMap((row, r) =>
        row.map((base, c) => {
          const hot = r === HOT.r && c === HOT.c;
          const delay = (r + (2 - c)) * 0.07;
          return (
            <motion.rect
              key={`${r}${c}`} x={ORIGIN + c * (TILE + GAP)} y={ORIGIN + r * (TILE + GAP)}
              width={TILE} height={TILE} rx={1.3} fill={color} style={{ originX: 0.5, originY: 0.5 }}
              initial={false}
              animate={active
                ? hot ? { opacity: 1, scale: [1, 1.28, 0.94, 1.12, 1] } : { opacity: [base, 1, base * 0.6, base] }
                : { opacity: base, scale: 1 }}
              transition={active
                ? { duration: hot ? 0.9 : 0.6, delay: hot ? 0.3 : delay, ease: "easeInOut" }
                : { duration: 0.25 }}
            />
          );
        }),
      )}
    </svg>
  );
}

/* ---------- Rotation Matrix: orbit ---------- */
const ORBIT = { rx: 9.6, ry: 4.4, tilt: (-28 * Math.PI) / 180 };
const PARK_T = -0.55; // about 2 o'clock once tilted
const orbitPoint = (t: number) => {
  const x = ORBIT.rx * Math.cos(t), y = ORBIT.ry * Math.sin(t);
  return {
    x: 12 + x * Math.cos(ORBIT.tilt) - y * Math.sin(ORBIT.tilt),
    y: 12 + x * Math.sin(ORBIT.tilt) + y * Math.cos(ORBIT.tilt),
  };
};
const lap = (t0: number, n = 36) => {
  const pts = Array.from({ length: n + 1 }, (_, i) => orbitPoint(t0 + (2 * Math.PI * i) / n));
  return { cx: pts.map((p) => p.x), cy: pts.map((p) => p.y) };
};
const SATELLITES = [
  { lag: 0, r: 2.1, opacity: 1 },
  { lag: 0.38, r: 1.45, opacity: 0.5 },
  { lag: 0.72, r: 1.05, opacity: 0.25 },
].map((s) => ({ ...s, park: orbitPoint(PARK_T - s.lag), path: lap(PARK_T - s.lag) }));

export function Orbit({ active, color, size = 22 }: EmblemProps) {
  return (
    <svg {...svgProps(size)}>
      <ellipse cx={12} cy={12} rx={ORBIT.rx} ry={ORBIT.ry} stroke={color} strokeOpacity={0.45} strokeWidth={1.3}
        transform={`rotate(${(ORBIT.tilt * 180) / Math.PI} 12 12)`} />
      <motion.circle cx={12} cy={12} r={2.6} fill={color} style={{ originX: 0.5, originY: 0.5 }}
        initial={false} animate={{ scale: active ? 1.15 : 1 }} transition={{ duration: 0.3 }} />
      {SATELLITES.map((s, i) => (
        <motion.circle
          key={i} r={s.r} fill={color} opacity={s.opacity} initial={false}
          animate={active ? s.path : { cx: s.park.x, cy: s.park.y }}
          transition={active ? { duration: 1.4, ease: [0.45, 0, 0.25, 1] } : { duration: 0 }}
        />
      ))}
    </svg>
  );
}

/* ---------- Capital Movements: transfer arc ---------- */
const ARC = { p0: [5, 12.5], p1: [6.5, 2.5], p2: [14.5, 0.5], p3: [18.6, 5.2] } as const;
const bez = (t: number, k: 0 | 1) => {
  const u = 1 - t;
  return u * u * u * ARC.p0[k] + 3 * u * u * t * ARC.p1[k] + 3 * u * t * t * ARC.p2[k] + t * t * t * ARC.p3[k];
};
const ARC_D = `M${ARC.p0} C${ARC.p1} ${ARC.p2} ${ARC.p3}`;
const COIN = Array.from({ length: 21 }, (_, i) => i / 20);
const ARROW = (() => {
  const [ex, ey] = ARC.p3, dx = ARC.p3[0] - ARC.p2[0], dy = ARC.p3[1] - ARC.p2[1];
  const len = Math.hypot(dx, dy), bx = -dx / len, by = -dy / len, a = 0.62, L = 3.2;
  const wing = (s: number) => [ex + L * (bx * Math.cos(s * a) - by * Math.sin(s * a)), ey + L * (bx * Math.sin(s * a) + by * Math.cos(s * a))];
  return `M${wing(1)} L${ex},${ey} L${wing(-1)}`;
})();

export function TransferArc({ active, color, size = 22 }: EmblemProps) {
  const bar = (x: number, idle: number, hover: number, opacity: number) => (
    <motion.rect x={x} width={4.6} rx={1.2} fill={color} opacity={opacity} initial={false}
      animate={{ y: 21.5 - (active ? hover : idle), height: active ? hover : idle }}
      transition={{ type: "spring", stiffness: 260, damping: 20, delay: active ? 0.55 : 0 }} />
  );
  return (
    <svg {...svgProps(size)}>
      {bar(2.7, 7, 4.8, 0.55)}
      {bar(16.3, 13.5, 15.5, 1)}
      <motion.path d={ARC_D} stroke={color} strokeWidth={1.5} strokeLinecap="round" initial={false}
        animate={{ pathLength: active ? [0, 1] : 1 }} transition={{ duration: active ? 0.7 : 0, ease: "easeOut" }} />
      <motion.path d={ARROW} stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" initial={false}
        animate={{ opacity: active ? [0, 0, 1] : 1 }} transition={{ duration: active ? 0.75 : 0, times: [0, 0.8, 1] }} />
      <motion.circle r={1.7} fill={color} initial={false}
        animate={active
          ? { cx: COIN.map((t) => bez(t, 0)), cy: COIN.map((t) => bez(t, 1)), opacity: [0, 1, 1, 1, 0] }
          : { cx: ARC.p0[0], cy: ARC.p0[1], opacity: 0 }}
        transition={active ? { duration: 0.8, ease: "easeInOut" } : { duration: 0 }} />
    </svg>
  );
}

/* ---------- Sector Leaderboard: rising steps ---------- */
const STEPS = [
  { x: 2.6, h: 6.5, o: 0.45 },
  { x: 9.2, h: 10.5, o: 0.7 },
  { x: 15.8, h: 14.5, o: 1 },
];
const SPARK = "M0,-3.3 L0.85,-0.85 L3.3,0 L0.85,0.85 L0,3.3 L-0.85,0.85 L-3.3,0 L-0.85,-0.85Z";

export function RisingSteps({ active, color, size = 22 }: EmblemProps) {
  return (
    <svg {...svgProps(size)}>
      {STEPS.map((s, i) => (
        <motion.rect key={i} x={s.x} y={22 - s.h} width={5} height={s.h} rx={1.2} fill={color} opacity={s.o}
          style={{ originX: 0.5, originY: 1 }} initial={false}
          animate={{ scaleY: active ? [0.15, 1.08, 1] : 1 }}
          transition={active ? { duration: 0.55, delay: i * 0.12, ease: "easeOut" } : { duration: 0.2 }} />
      ))}
      <g transform={`translate(${STEPS[2].x + 2.5} 3.6)`}>
        <motion.path d={SPARK} fill={color} style={{ originX: 0.5, originY: 0.5 }} initial={false}
          animate={active ? { rotate: [0, 180], scale: [1, 0.4, 1.35, 1], opacity: [1, 0.35, 1, 1] } : { rotate: 0, scale: 1, opacity: 1 }}
          transition={active ? { duration: 0.9, delay: 0.3, ease: "easeInOut" } : { duration: 0.25 }} />
      </g>
    </svg>
  );
}

/* ---------- header brand mark: sector wheel ---------- */
const WHEEL = { inner: 10.5, outer: 18, pad: 0.07 };
const segArc = arc<{ a0: number; a1: number }>()
  .innerRadius(WHEEL.inner).outerRadius(WHEEL.outer).cornerRadius(1.4)
  .startAngle((d) => d.a0 + WHEEL.pad / 2).endAngle((d) => d.a1 - WHEEL.pad / 2);
const SEGMENTS = SECTORS.map((s, i) => {
  const step = (2 * Math.PI) / SECTORS.length, a0 = i * step, a1 = a0 + step, mid = (a0 + a1) / 2;
  return { ticker: s.ticker, color: s.color, d: segArc({ a0, a1 }) ?? "", ux: Math.sin(mid), uy: -Math.cos(mid) };
});
const IDLE_SPEED = 360 / 40; // degrees per second, one turn every 40s

export function SectorWheel({ active, size = 40 }: { active: boolean; size?: number }) {
  const reduce = useReducedMotion();
  const rotate = useMotionValue(0);
  const speed = useMotionValue(IDLE_SPEED);

  useAnimationFrame((_, delta) => {
    if (reduce) return;
    rotate.set((rotate.get() + (speed.get() * delta) / 1000) % 360);
  });

  useEffect(() => {
    if (!active || reduce) return;
    const ctl = animate(speed, [speed.get(), 240, IDLE_SPEED], { duration: 1.6, times: [0, 0.2, 1], ease: "easeOut" });
    return () => ctl.stop();
  }, [active, reduce, speed]);

  return (
    <svg width={size} height={size} viewBox="-20 -20 40 40" aria-hidden className="overflow-visible">
      <motion.g style={{ rotate }}>
        {SEGMENTS.map((s, i) => (
          <motion.path key={s.ticker} d={s.d} fill={s.color} initial={false}
            animate={active ? { x: [0, s.ux * 2.6, 0], y: [0, s.uy * 2.6, 0] } : { x: 0, y: 0 }}
            transition={active ? { duration: 0.9, delay: i * 0.025, ease: "easeInOut" } : { duration: 0.3 }} />
        ))}
      </motion.g>
      <circle r={6.2} fill="var(--color-bg)" />
      <circle r={3.4} fill="none" stroke="var(--color-ink)" strokeWidth={1.5} />
      <circle r={1.2} fill="var(--color-ink)" />
    </svg>
  );
}

/* ---------- Term Structure: maturity ladder (columns widen with maturity, a light sweeps across) ---------- */
const LADDER_COLS = [{ x: 2, w: 3 }, { x: 6.5, w: 4 }, { x: 12, w: 4.6 }, { x: 18.1, w: 4 }];
const LADDER_ROWS = [3, 9.5, 16];
const LADDER_BASE = [[0.3, 0.55, 0.8, 0.45], [0.6, 0.35, 0.5, 0.9], [0.45, 0.75, 0.3, 0.6]];

export function MaturityLadder({ active, color, size = 22 }: EmblemProps) {
  return (
    <svg {...svgProps(size)}>
      {LADDER_ROWS.map((y, r) => LADDER_COLS.map((c, k) => (
        <motion.rect key={`${r}${k}`} x={c.x} y={y} width={c.w} height={5} rx={1.2} fill={color} initial={false}
          animate={{ opacity: active ? [LADDER_BASE[r][k], 1, LADDER_BASE[r][k]] : LADDER_BASE[r][k] }}
          transition={active ? { duration: 0.5, delay: k * 0.12 + r * 0.03, ease: "easeInOut" } : { duration: 0.2 }} />
      )))}
    </svg>
  );
}

/* ---------- Options Premium: implied vs realised, the gap between them brackets in ---------- */
export function PremiumGap({ active, color, size = 22 }: EmblemProps) {
  return (
    <svg {...svgProps(size)}>
      <rect x={3} y={13} width={5.5} height={8.5} rx={1.2} fill={color} opacity={0.4} />
      <motion.rect x={11} width={5.5} rx={1.2} fill={color} initial={false}
        animate={{ y: active ? 4 : 7, height: active ? 17.5 : 14.5 }}
        transition={{ type: "spring", stiffness: 260, damping: 18 }} />
      <motion.path d="M19.5 7 h1.6 v6 h-1.6" stroke={color} strokeWidth={1.3} strokeLinecap="round" strokeLinejoin="round" initial={false}
        animate={{ pathLength: active ? [0, 1] : 1, d: active ? "M19.5 4 h1.6 v9 h-1.6" : "M19.5 7 h1.6 v6 h-1.6" }}
        transition={{ duration: active ? 0.5 : 0.2, delay: active ? 0.15 : 0 }} />
    </svg>
  );
}

/* ---------- Maturity Migration: positions drift from short-dated lanes to longer ones ---------- */
const LANES = [5, 12, 19];
const DRIFT = [{ from: 5, to: 10 }, { from: 9, to: 15.5 }, { from: 13, to: 19.5 }];

export function MaturityDrift({ active, color, size = 22 }: EmblemProps) {
  return (
    <svg {...svgProps(size)}>
      {LANES.map((y) => <line key={y} x1={2.5} x2={21.5} y1={y} y2={y} stroke={color} strokeOpacity={0.3} strokeWidth={1.2} strokeLinecap="round" />)}
      {DRIFT.map((d, i) => (
        <motion.circle key={i} cy={LANES[i]} r={2.3} fill={color} opacity={0.5 + i * 0.25} initial={false}
          animate={{ cx: active ? [d.from, d.to] : d.from }}
          transition={active ? { duration: 0.7, delay: i * 0.1, ease: [0.45, 0, 0.25, 1] } : { duration: 0.25 }} />
      ))}
    </svg>
  );
}

/* ---------- registry used by Panel ---------- */
export const EMBLEMS = {
  thermal: ThermalTiles,
  orbit: Orbit,
  transfer: TransferArc,
  steps: RisingSteps,
  ladder: MaturityLadder,
  premium: PremiumGap,
  drift: MaturityDrift,
} as const;
export type EmblemName = keyof typeof EMBLEMS;
