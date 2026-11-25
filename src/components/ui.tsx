import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { createContext, useContext, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { line } from "d3-shape";
import { scaleLinear } from "d3-scale";
import { fadeUp, spring } from "../lib/motion";
import type { Quadrant } from "../lib/indicators";
import { EMBLEMS, type EmblemName } from "./emblems";

/* ---------- shared hover/selection context ---------- */
type DashCtx = {
  hoverTicker: string | null;
  setHoverTicker: (t: string | null) => void;
  openSector: (t: string) => void;
};
export const DashContext = createContext<DashCtx>({ hoverTicker: null, setHoverTicker: () => {}, openSector: () => {} });
export const useDash = () => useContext(DashContext);

/* ---------- icons (stroke icons, 24 grid) ---------- */
const ICONS = {
  compass: "M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20zM16.2 7.8l-2.1 6.3-6.3 2.1 2.1-6.3z",
  pie: "M21.2 15.9A10 10 0 1 1 8 2.8M22 12A10 10 0 0 0 12 2v10z",
  refresh: "M21 12a9 9 0 1 1-2.6-6.4M21 3v6h-6",
  play: "M7 4l13 8-13 8z",
  pause: "M7 4h3v16H7zM14 4h3v16h-3z",
  close: "M6 6l12 12M18 6L6 18",
  spark: "M3 12h4l3-8 4 16 3-8h4",
  arrowUp: "M12 19V5M5 12l7-7 7 7",
  arrowDown: "M12 5v14M5 12l7 7 7-7",
  pulse: "M2 12h4l2-5 4 10 2-5h8",
  history: "M3 12a9 9 0 1 0 3-6.7M3 4v5h5M12 7v5l3 3",
  shuffle: "M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5",
} as const;
export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 16, className = "" }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={ICONS[name]} />
    </svg>
  );
}

/* ---------- panel shell ---------- */
/* Circular emblem badge: a conic ring of the panel tint that spins while the panel is hovered. */
const RING_MASK = "radial-gradient(farthest-side, transparent calc(100% - 1.25px), #000 calc(100% - 1px))";

export function EmblemBadge({ emblem, tint, active }: { emblem: EmblemName; tint: string; active: boolean }) {
  const reduce = useReducedMotion();
  const Emblem = EMBLEMS[emblem];
  return (
    <div className="relative grid h-10 w-10 shrink-0 place-items-center">
      <motion.span
        aria-hidden className="absolute inset-0 rounded-full"
        style={{ background: `conic-gradient(from 0deg, ${tint}, ${tint}55 35%, transparent 70%, ${tint}22 85%, ${tint})`, mask: RING_MASK, WebkitMask: RING_MASK }}
        initial={false}
        animate={active && !reduce ? { rotate: [0, 360] } : { rotate: 0 }}
        transition={active && !reduce ? { duration: 5, ease: "linear", repeat: Infinity } : spring.soft}
      />
      <motion.span
        aria-hidden className="absolute inset-[3px] rounded-full"
        initial={false}
        animate={{ boxShadow: active ? `inset 0 0 12px ${tint}40` : `inset 0 0 0px ${tint}00`, opacity: active ? 1 : 0.6 }}
        transition={{ duration: 0.35 }}
      />
      <Emblem active={active} color={tint} />
    </div>
  );
}

export function Panel({
  emblem, title, subtitle, actions, children, index = 0, className = "", tint = "#7c8cff",
}: {
  emblem: EmblemName; title: string; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode;
  index?: number; className?: string; tint?: string;
}) {
  const [active, setActive] = useState(false);
  return (
    <motion.section
      variants={fadeUp} initial="hidden" animate="show" custom={index}
      onHoverStart={() => setActive(true)} onHoverEnd={() => setActive(false)}
      className={`relative min-w-0 rounded-2xl hover:z-20 border border-line bg-surface/85 shadow-[0_1px_0_rgba(255,255,255,0.04)_inset,0_20px_40px_-24px_rgba(0,0,0,0.7)] backdrop-blur-sm ${className}`}
    >
      <header className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-4">
        <EmblemBadge emblem={emblem} tint={tint} active={active} />
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-semibold tracking-tight text-ink">{title}</h2>
          {subtitle && <p className="truncate text-xs text-ink-2">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
      <div className="p-4 sm:p-5">{children}</div>
    </motion.section>
  );
}

/* ---------- segmented control with sliding pill ---------- */
export function Segmented<T extends string>({
  options, value, onChange, size = "sm",
}: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; size?: "sm" | "xs" }) {
  const id = useId();
  return (
    <div className="relative flex flex-wrap rounded-xl border border-line bg-surface-2 p-1">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <motion.button
            key={o.value} onClick={() => onChange(o.value)} whileTap={{ scale: 0.94 }}
            className={`relative z-0 cursor-pointer rounded-lg font-medium transition-colors ${size === "sm" ? "px-3 py-1.5 text-xs" : "px-2.5 py-1 text-[11px]"} ${active ? "text-ink" : "text-ink-3 hover:text-ink-2"}`}
          >
            {active && (
              <motion.span layoutId={`pill-${id}`} transition={spring.snappy}
                className="absolute inset-0 -z-10 rounded-lg bg-surface-3 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]" />
            )}
            {o.label}
          </motion.button>
        );
      })}
    </div>
  );
}

/* ---------- floating tooltip (position relative to a positioned parent) ---------- */
export function FloatingTip({
  show, x, y, containerWidth, children, width = 240,
}: { show: boolean; x: number; y: number; containerWidth: number; children: ReactNode; width?: number }) {
  const flip = x + width + 24 > containerWidth;
  const left = Math.max(0, flip ? x - width - 16 : x + 16);
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0, scale: 0.92, left, top: y }}
          animate={{ opacity: 1, scale: 1, left, top: y }}
          exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.12 } }}
          transition={spring.soft}
          style={{ width, transformOrigin: flip ? "right top" : "left top" }}
          className="pointer-events-none absolute z-30 rounded-xl border border-line-2 bg-[#12151c]/95 p-3 text-xs shadow-2xl shadow-black/60 backdrop-blur-md"
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function TipRow({ label, value, tone }: { label: string; value: ReactNode; tone?: "pos" | "neg" | null }) {
  return (
    <div className="flex items-center justify-between gap-3 py-0.5">
      <span className="text-ink-2">{label}</span>
      <span className={`tabular font-medium ${tone === "pos" ? "text-pos" : tone === "neg" ? "text-neg" : "text-ink"}`}>{value}</span>
    </div>
  );
}

export const tone = (x: number) => (!Number.isFinite(x) || x === 0 ? null : x > 0 ? "pos" : "neg");

/* ---------- sparkline ---------- */
export function Sparkline({
  values, color, width = 96, height = 28, fill = true,
}: { values: number[]; color: string; width?: number; height?: number; fill?: boolean }) {
  const id = useId().replace(/:/g, "");
  const v = values.filter(Number.isFinite);
  if (v.length < 2) return <svg width={width} height={height} />;
  const x = scaleLinear().domain([0, v.length - 1]).range([1, width - 1]);
  const lo = Math.min(...v), hi = Math.max(...v);
  const y = scaleLinear().domain([lo, hi === lo ? lo + 1 : hi]).range([height - 3, 3]);
  const d = line<number>().x((_, i) => x(i)).y((p) => y(p))(v) ?? "";
  return (
    <svg width={width} height={height} className="overflow-visible">
      <defs>
        <linearGradient id={`g${id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.3} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      {fill && <path d={`${d}L${x(v.length - 1)},${height}L${x(0)},${height}Z`} fill={`url(#g${id})`} />}
      <motion.path d={d} fill="none" stroke={color} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round"
        initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.9, ease: "easeOut" }} />
      <circle cx={x(v.length - 1)} cy={y(v[v.length - 1])} r={2.5} fill={color} />
    </svg>
  );
}

/* ---------- quadrant pill (label + color, never color alone) ---------- */
export const QUAD_COLORS: Record<Quadrant, string> = {
  Leading: "#1fbf8f",
  Weakening: "#e9b949",
  Lagging: "#f0605a",
  Improving: "#5b9dff",
};

export function QuadrantPill({ q }: { q: Quadrant | null }) {
  if (!q) return <span className="text-ink-3">n/a</span>;
  const c = QUAD_COLORS[q];
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium"
      style={{ background: `${c}1a`, color: c, boxShadow: `inset 0 0 0 1px ${c}40` }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: c }} />
      {q}
    </span>
  );
}

/* ---------- element width hook ---------- */
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    if (!ref.current) return;
    setW(ref.current.getBoundingClientRect().width);
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}
