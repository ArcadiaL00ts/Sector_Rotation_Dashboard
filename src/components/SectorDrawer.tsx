import { AnimatePresence, motion } from "motion/react";
import { scaleBand, scaleLinear } from "d3-scale";
import { line } from "d3-shape";
import { useState } from "react";
import { fmtDate, fmtPct, fmtVol, fmtX } from "../lib/format";
import type { Model, SectorSeries, ThemeSeries } from "../lib/model";
import type { OptionsData } from "../lib/options";
import { DrawerOptions } from "./DrawerOptions";
import { ThemeSection } from "./ThemeSection";
import { spring } from "../lib/motion";
import { Icon, QuadrantPill, tone, useWidth } from "./ui";

type Extra = { themes: ThemeSeries[]; themesLoaded: boolean; options: OptionsData | null };
type Props = Extra & { model: Model; ticker: string | null; start: number; end: number; asOf: number; onClose: () => void };

export function SectorDrawer({ model, ticker, start, end, asOf, onClose, ...extra }: Props) {
  const s = model.sectors.find((x) => x.sector.ticker === ticker) ?? null;
  return (
    <AnimatePresence>
      {s && (
        <>
          <motion.div key="backdrop" className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px]"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.aside key="drawer"
            initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={spring.soft}
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[680px] flex-col overflow-y-auto border-l border-line-2 bg-[#0d0f14] shadow-2xl">
            <DrawerBody s={s} model={model} start={Math.min(start, end - 62)} end={end} asOf={asOf} onClose={onClose} {...extra} />
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

function DrawerBody({ s, model, start, end, asOf, onClose, themes, themesLoaded, options }: Extra & { s: SectorSeries; model: Model; start: number; end: number; asOf: number; onClose: () => void }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hi, setHi] = useState<number | null>(null);
  const i = hi ?? asOf;
  const c = s.sector.color;
  const lo = Math.max(0, start);
  const idx = Array.from({ length: end - lo + 1 }, (_, k) => lo + k);

  const stats = [
    { label: "Close", value: s.close[i].toFixed(2) },
    { label: "1D", value: fmtPct(s.chg1d[i], 2), tone: tone(s.chg1d[i]) },
    { label: "vs 20D MA", value: fmtPct(s.pct20[i]), tone: tone(s.pct20[i]) },
    { label: "Volume", value: fmtVol(s.volume[i]) },
    { label: "RVOL", value: fmtX(s.rvol[i]) },
    { label: "Activity", value: Number.isFinite(s.activity[i]) ? s.activity[i].toFixed(0) : "n/a" },
    { label: "Direction", value: Number.isFinite(s.direction[i]) ? s.direction[i].toFixed(0) : "n/a",
      tone: tone(s.direction[i] - 50) },
  ];

  return (
    <div className="flex flex-col">
      <div className="sticky top-0 z-10 border-b border-line bg-[#0d0f14]/90 px-6 py-5 backdrop-blur">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="h-3 w-3 rounded-full" style={{ background: c, boxShadow: `0 0 12px ${c}` }} />
              <h3 className="text-xl font-semibold tracking-tight text-ink">{s.sector.name}</h3>
              <QuadrantPill q={s.quadrant[i]} />
            </div>
            <p className="mt-0.5 text-sm text-ink-2">Proxy: {s.sector.ticker} · {fmtDate(model.dates[i], { weekday: "short", month: "short", day: "numeric", year: "numeric" })}</p>
          </div>
          <motion.button whileHover={{ rotate: 90, scale: 1.1 }} whileTap={{ scale: 0.9 }} transition={spring.snappy}
            onClick={onClose} className="grid h-9 w-9 cursor-pointer place-items-center rounded-xl border border-line-2 text-ink-2 hover:text-ink" aria-label="Close">
            <Icon name="close" size={16} />
          </motion.button>
        </div>
        <div className="mt-4 grid grid-cols-4 gap-2 sm:grid-cols-7">
          {stats.map((st) => (
            <div key={st.label} className="rounded-lg bg-surface-2 px-2.5 py-2">
              <div className="truncate text-[10px] uppercase tracking-wider text-ink-3">{st.label}</div>
              <div className={`tabular text-sm font-semibold ${st.tone === "pos" ? "text-pos" : st.tone === "neg" ? "text-neg" : "text-ink"}`}>{st.value}</div>
            </div>
          ))}
        </div>
      </div>

      <div ref={ref} className="px-6 py-5" onMouseLeave={() => setHi(null)}>
        {width > 0 && (
          <>
            <Pane title="Price with 20D and 50D moving averages" legend={[["Close", c], ["20D MA", "#e8eaed"], ["50D MA", "#6b717c"]]}>
              <LinePane width={width} height={200} idx={idx} hi={hi} setHi={setHi}
                series={[
                  { v: s.ma50, color: "#6b717c", w: 1.5, dash: "4 4" },
                  { v: s.ma20, color: "#e8eaed", w: 1.5 },
                  { v: s.close, color: c, w: 2 },
                ]} />
            </Pane>
            <Pane title="Volume vs 20D average (brighter bars = above average)" legend={[["Volume", c], ["20D avg", "#e8eaed"]]}>
              <VolumePane width={width} height={130} idx={idx} s={s} hi={hi} setHi={setHi} />
            </Pane>
            <Pane title="RSI(14): price and volume" legend={[["Price RSI", c], ["Volume RSI", "#c9ced6"]]}>
              <LinePane width={width} height={130} idx={idx} hi={hi} setHi={setHi} domain={[0, 100]} refs={[30, 50, 70]}
                series={[
                  { v: s.volRsi, color: "#c9ced6", w: 1.5, dash: "4 3" },
                  { v: s.priceRsi, color: c, w: 2 },
                ]} />
            </Pane>
            <Pane title="Rotation history">
              <div className="flex h-6 w-full overflow-hidden rounded-md">
                {idx.map((k) => {
                  const q = s.quadrant[k];
                  const col = q === "Leading" ? "#1fbf8f" : q === "Weakening" ? "#e9b949" : q === "Lagging" ? "#f0605a" : q === "Improving" ? "#5b9dff" : "#1c2029";
                  return <div key={k} className="h-full flex-1" style={{ background: col, opacity: hi === k ? 1 : 0.75 }}
                    onMouseEnter={() => setHi(k)} title={`${fmtDate(model.dates[k])}: ${q ?? "n/a"}`} />;
                })}
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {(["Leading", "Weakening", "Lagging", "Improving"] as const).map((q) => <QuadrantPill key={q} q={q} />)}
              </div>
            </Pane>
            <Pane title={`Inside ${s.sector.name}: themes vs ${s.sector.ticker}`}>
              <ThemeSection parent={s} themes={themes} loaded={themesLoaded} i={i} width={width} />
            </Pane>
            <Pane title={`Options on ${s.sector.ticker}`}>
              <DrawerOptions s={s} data={options} date={model.dates[i]} i={i} width={width} />
            </Pane>
          </>
        )}
      </div>
    </div>
  );
}

function Pane({ title, legend, children }: { title: string; legend?: [string, string][]; children: React.ReactNode }) {
  return (
    <div className="mb-6">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-medium text-ink-2">{title}</h4>
        {legend && (
          <div className="flex gap-3 text-[11px] text-ink-3">
            {legend.map(([l, col]) => (
              <span key={l} className="flex items-center gap-1.5"><span className="h-0.5 w-3 rounded" style={{ background: col }} />{l}</span>
            ))}
          </div>
        )}
      </div>
      {children}
    </div>
  );
}

const PADL = 44;

function makeX(width: number, idx: number[]) {
  return scaleLinear().domain([idx[0], idx[idx.length - 1]]).range([PADL, width - 6]);
}

function hoverHandler(width: number, idx: number[], setHi: (i: number | null) => void) {
  const x = makeX(width, idx);
  return (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const k = Math.round(x.invert(e.clientX - r.left));
    setHi(k >= idx[0] && k <= idx[idx.length - 1] ? k : null);
  };
}

function Crosshair({ x, height, hi }: { x: (n: number) => number; height: number; hi: number | null }) {
  return (
    <AnimatePresence>
      {hi != null && (
        <motion.line initial={{ opacity: 0 }} animate={{ opacity: 0.6, x1: x(hi), x2: x(hi) }} exit={{ opacity: 0 }}
          transition={{ x1: spring.snappy, x2: spring.snappy, opacity: { duration: 0.15 } }}
          y1={0} y2={height} stroke="#e8eaed" strokeWidth={1} pointerEvents="none" />
      )}
    </AnimatePresence>
  );
}

function LinePane({ width, height, idx, series, hi, setHi, domain, refs }: {
  width: number; height: number; idx: number[]; hi: number | null; setHi: (i: number | null) => void;
  series: { v: number[]; color: string; w: number; dash?: string }[]; domain?: [number, number]; refs?: number[];
}) {
  const x = makeX(width, idx);
  const vals = series.flatMap((s) => idx.map((k) => s.v[k])).filter(Number.isFinite);
  const [mn, mx] = domain ?? [Math.min(...vals), Math.max(...vals)];
  const pad = domain ? 0 : (mx - mn) * 0.06;
  const y = scaleLinear().domain([mn - pad, mx + pad]).range([height - 6, 6]);
  const onMove = hoverHandler(width, idx, setHi);
  return (
    <svg width={width} height={height} onMouseMove={onMove} className="block cursor-crosshair">
      {(refs ?? y.ticks(4)).map((t) => (
        <g key={t}>
          <line x1={PADL} x2={width - 6} y1={y(t)} y2={y(t)} stroke="#20242d" strokeDasharray={refs && t !== 50 ? "3 4" : undefined} />
          <text x={PADL - 8} y={y(t)} dy="0.35em" textAnchor="end" className="tabular fill-ink-3 text-[10px]">{t}</text>
        </g>
      ))}
      {series.map((s, k) => {
        const d = line<number>().defined((i) => Number.isFinite(s.v[i])).x((i) => x(i)).y((i) => y(s.v[i]))(idx) ?? "";
        return (
          <motion.path key={k} d={d} fill="none" stroke={s.color} strokeWidth={s.w} strokeDasharray={s.dash}
            strokeLinejoin="round" initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 0.8, ease: "easeOut", delay: k * 0.08 }} />
        );
      })}
      <Crosshair x={x} height={height} hi={hi} />
      {hi != null && series.map((s, k) => Number.isFinite(s.v[hi]) && (
        <motion.circle key={k} initial={false} animate={{ cx: x(hi), cy: y(s.v[hi]) }} transition={spring.snappy}
          r={3.5} fill={s.color} stroke="#0d0f14" strokeWidth={2} pointerEvents="none" />
      ))}
      {hi != null && (
        <text x={width - 6} y={12} textAnchor="end" className="tabular fill-ink text-[11px] font-medium">
          {series.slice().reverse().map((s) => (Number.isFinite(s.v[hi]) ? s.v[hi].toFixed(domain ? 0 : 2) : "n/a")).join("   ")}
        </text>
      )}
    </svg>
  );
}

function VolumePane({ width, height, idx, s, hi, setHi }: {
  width: number; height: number; idx: number[]; s: SectorSeries; hi: number | null; setHi: (i: number | null) => void;
}) {
  const x = makeX(width, idx);
  const band = scaleBand<number>().domain(idx).range([PADL, width - 6]).paddingInner(0.25);
  const mx = Math.max(...idx.map((k) => s.volume[k]));
  const y = scaleLinear().domain([0, mx * 1.05]).range([height - 2, 6]);
  const onMove = hoverHandler(width, idx, setHi);
  const ma = line<number>().defined((k) => Number.isFinite(s.volMa20[k])).x((k) => x(k)).y((k) => y(s.volMa20[k]))(idx) ?? "";
  return (
    <svg width={width} height={height} onMouseMove={onMove} className="block cursor-crosshair">
      {y.ticks(3).map((t) => (
        <g key={t}>
          <line x1={PADL} x2={width - 6} y1={y(t)} y2={y(t)} stroke="#20242d" />
          <text x={PADL - 8} y={y(t)} dy="0.35em" textAnchor="end" className="tabular fill-ink-3 text-[10px]">{fmtVol(t)}</text>
        </g>
      ))}
      {idx.map((k, j) => {
        const above = s.volume[k] > s.volMa20[k];
        const bw = Math.max(1, band.bandwidth());
        return (
          <motion.rect key={k} x={x(k) - bw / 2} width={bw} rx={Math.min(2, bw / 2)}
            initial={{ height: 0, y: height - 2 }}
            animate={{ height: height - 2 - y(s.volume[k]), y: y(s.volume[k]) }}
            transition={{ ...spring.soft, delay: j * 0.004 }}
            fill={s.sector.color} fillOpacity={hi === k ? 1 : above ? 0.85 : 0.3} />
        );
      })}
      <path d={ma} fill="none" stroke="#e8eaed" strokeWidth={1.5} />
      <Crosshair x={x} height={height} hi={hi} />
      {hi != null && (
        <text x={width - 6} y={12} textAnchor="end" className="tabular fill-ink text-[11px] font-medium">
          {fmtVol(s.volume[hi])} vs avg {fmtVol(s.volMa20[hi])}
        </text>
      )}
    </svg>
  );
}
