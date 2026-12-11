import { motion } from "motion/react";
import { scaleLinear } from "d3-scale";
import { line } from "d3-shape";
import { useMemo, useState } from "react";
import { fmtDate } from "../lib/format";
import type { Model } from "../lib/model";
import { spring } from "../lib/motion";
import { BUCKETS, MIN_MIGRATION, type OptionsData, type TickerDay } from "../lib/options";
import { Panel, Segmented, useDash, useWidth } from "./ui";

type Mode = "share" | "skew";
const MODES: Record<Mode, { label: string; get: (d: TickerDay, b: number) => number; fmt: (x: number) => string; unit: string }> = {
  share: {
    label: "OI share",
    get: (d, b) => {
      const tot = d.buckets.reduce((a, x) => a + x.callOi + x.putOi, 0);
      return tot > 0 ? ((d.buckets[b].callOi + d.buckets[b].putOi) / tot) * 100 : NaN;
    },
    fmt: (x) => `${x.toFixed(0)}%`, unit: "share of open interest",
  },
  skew: {
    label: "Skew",
    get: (d, b) => (d.buckets[b].thin ? NaN : d.buckets[b].rr25),
    fmt: (x) => `${x > 0 ? "+" : ""}${x.toFixed(1)}`, unit: "25-delta skew, vol points",
  },
};
const WINDOW = 30;
const H = 74;

/** Is positioning moving out along the curve? One small chart per maturity bucket, for one sector. */
export function MaturityMigration({ model, data, date, index }: { model: Model; data: OptionsData; date: string; index?: number }) {
  const { hoverTicker } = useDash();
  const [picked, setPicked] = useState<string>("XLF");
  const [mode, setMode] = useState<Mode>("share");
  const [hi, setHi] = useState<number | null>(null);
  const [ref, width] = useWidth<HTMLDivElement>();
  const isSector = (t: string | null) => !!t && model.sectors.some((s) => s.sector.ticker === t);
  const ticker = isSector(hoverTicker) ? hoverTicker! : picked;
  const sector = model.sectors.find((s) => s.sector.ticker === ticker)!.sector;
  const M = MODES[mode];

  const dates = useMemo(() => data.dates.filter((d) => d <= date && data.tickers[ticker]?.[d]).slice(-WINDOW), [data, date, ticker]);
  const series = useMemo(() => BUCKETS.map((_, b) => dates.map((d) => M.get(data.tickers[ticker][d], b))), [dates, data, ticker, M]);
  const all = series.flat().filter(Number.isFinite);
  const lo = mode === "share" ? 0 : Math.min(0, ...all), hiV = Math.max(mode === "share" ? 10 : 1, ...all);
  const enough = dates.length >= MIN_MIGRATION;
  const cols = width >= 560 ? 3 : 2;
  const cw = Math.max(80, (width - (cols - 1) * 12) / cols);
  const x = scaleLinear().domain([0, Math.max(1, dates.length - 1)]).range([4, cw - 4]);
  const y = scaleLinear().domain([lo, hiV]).nice().range([H - 4, 6]);
  const k = hi ?? dates.length - 1;

  return (
    <Panel index={index} emblem="drift" title="Maturity Migration" tint="#1fbf8f"
      subtitle={`${sector.name} (${sector.ticker}) · ${M.unit} by days to expiry, last ${WINDOW} snapshots${isSector(hoverTicker) ? " · following hover" : ""}`}
      actions={
        <>
          <Segmented<Mode> size="xs" value={mode} onChange={setMode} options={(Object.keys(MODES) as Mode[]).map((m) => ({ value: m, label: MODES[m].label }))} />
          <select value={picked} onChange={(e) => setPicked(e.target.value)} aria-label="Sector"
            className="cursor-pointer rounded-lg border border-line bg-surface-2 px-2 py-1 text-[11px] text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
            {model.sectors.map((s) => <option key={s.sector.ticker} value={s.sector.ticker}>{s.sector.short}</option>)}
          </select>
        </>
      }>
      <div ref={ref}>
        {!enough ? (
          <div className="rounded-xl border border-dashed border-line-2 px-4 py-8 text-center">
            <div className="tabular text-2xl font-semibold text-ink">{dates.length} <span className="text-sm font-normal text-ink-3">of {MIN_MIGRATION} snapshots</span></div>
            <p className="mx-auto mt-1 max-w-sm text-xs text-ink-2">
              Migration compares snapshots over time, so it turns on after {MIN_MIGRATION} sessions for {sector.short}.
            </p>
          </div>
        ) : width > 0 && (
          <>
            <div className="mb-2 text-right text-[11px] text-ink-3">{fmtDate(dates[k], { month: "short", day: "numeric", year: "numeric" })}</div>
            <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
              onMouseLeave={() => setHi(null)}>
              {BUCKETS.map((b, j) => {
                const v = series[j];
                const d = line<number>().defined((p) => Number.isFinite(p)).x((_, i) => x(i)).y((p) => y(p))(v) ?? "";
                return (
                  <div key={b.label} className="rounded-lg bg-surface-2 px-2 pb-1 pt-1.5">
                    <div className="flex items-baseline justify-between text-[11px]">
                      <span className="font-medium text-ink-2">{b.label}</span>
                      <span className="tabular font-semibold text-ink">{Number.isFinite(v[k]) ? M.fmt(v[k]) : "n/a"}</span>
                    </div>
                    <svg width={cw - 16} height={H} className="block cursor-crosshair overflow-visible"
                      role="img" aria-label={`${b.label}: ${M.unit} over the last ${dates.length} snapshots`}
                      onMouseMove={(e) => {
                        const r = e.currentTarget.getBoundingClientRect();
                        setHi(Math.max(0, Math.min(dates.length - 1, Math.round(x.invert(e.clientX - r.left)))));
                      }}>
                      {y.ticks(2).map((t) => <line key={t} x1={0} x2={cw - 16} y1={y(t)} y2={y(t)} stroke="#20242d" />)}
                      <motion.path d={d} fill="none" stroke={sector.color} strokeWidth={1.75} strokeLinejoin="round"
                        initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.6 }} key={`${ticker}${mode}`} />
                      {Number.isFinite(v[k]) && (
                        <motion.circle initial={false} animate={{ cx: x(k), cy: y(v[k]) }} transition={spring.snappy}
                          r={3} fill={sector.color} stroke="#0f1115" strokeWidth={1.5} />
                      )}
                    </svg>
                  </div>
                );
              })}
            </div>
            <p className="mt-2 text-[11px] text-ink-3">All six charts share one scale. Thin buckets show gaps rather than estimates.</p>
          </>
        )}
      </div>
    </Panel>
  );
}
