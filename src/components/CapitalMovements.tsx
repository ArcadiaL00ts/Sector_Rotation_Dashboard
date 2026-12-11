import { motion } from "motion/react";
import { scaleLinear } from "d3-scale";
import { area, line, stack, stackOffsetExpand, curveMonotoneX } from "d3-shape";
import { useMemo, useState } from "react";
import { fmtDate, fmtPct } from "../lib/format";
import type { Model } from "../lib/model";
import { spring } from "../lib/motion";
import { FloatingTip, Panel, useDash, useWidth } from "./ui";

const H = 340;
const PAD = { l: 34, r: 8, t: 6, b: 22 };

type Props = { model: Model; start: number; end: number; asOf: number; index?: number };

/**
 * Color encodes the cyclical / defensive split, not each sector: one cool ramp for cyclicals, one warm
 * ramp for defensives, each dark to light (OKLCH). Both pass the dataviz ordinal checks on the panel
 * surface (monotone, >= 0.06 L per step, dark end >= 2:1). Sector identity comes from the in-band
 * labels and hover, which is the only reliable way past ~8 series.
 */
// navy to ice: L 0.41 to 0.95 (~0.09 per step) with hue drifting 265 to 229, so neighbours differ in tone as well as lightness
const CYCLICAL = ["#2a458b", "#3a63a2", "#4e80b9", "#669ed0", "#81bce7", "#9edafd", "#dbf3ff"];
const DEFENSIVE = ["#885627", "#a67e54", "#c6a781", "#e7d1b0"];
const SURFACE = "#0f1115";
const LABEL_MIN_PX = 19; // a band must be this tall at the right edge to carry its name

export function CapitalMovements({ model, start, end, asOf, index }: Props) {
  const [wrapRef, width] = useWidth<HTMLDivElement>();
  const { hoverTicker, setHoverTicker, openSector } = useDash();
  const [col, setCol] = useState<{ j: number; px: number; py: number } | null>(null);
  const n = end - start + 1;

  // Cyclicals stacked at the bottom, defensives on top, so the seam between them traces the defensive
  // share of trading. Within each group, larger average share (full history) sits lower and darker.
  // Fixed per data load, so switching the timeframe never repaints a sector.
  const { order, color, dark, nCyc } = useMemo(() => {
    const mean = (xs: number[]) => { const v = xs.filter(Number.isFinite); return v.reduce((a, b) => a + b, 0) / (v.length || 1); };
    const group = (style: string) => model.sectors.filter((s) => s.sector.style === style)
      .sort((a, b) => mean(b.share) - mean(a.share)).map((s) => s.sector.ticker);
    const cyc = group("Cyclical"), def = group("Defensive");
    const color: Record<string, string> = {};
    const dark: Record<string, boolean> = {}; // fill dark enough to want light label text
    cyc.forEach((t, i) => { const k = Math.min(i, CYCLICAL.length - 1); color[t] = CYCLICAL[k]; dark[t] = k < 4; });
    def.forEach((t, i) => { const k = Math.min(i, DEFENSIVE.length - 1); color[t] = DEFENSIVE[k]; dark[t] = k < 2; });
    return { order: [...cyc, ...def], color, dark, nCyc: cyc.length };
  }, [model]);
  const areaColor = (ticker: string, fallback: string) => color[ticker] ?? fallback;
  const short = (ticker: string) => model.sectors.find((s) => s.sector.ticker === ticker)?.sector.short ?? ticker;

  const layers = useMemo(() => {
    const rows = Array.from({ length: n }, (_, j) =>
      Object.fromEntries(model.sectors.map((s) => [s.sector.ticker, (Number.isFinite(s.share5[start + j]) ? s.share5[start + j] : s.share[start + j])])),
    );
    return stack<Record<string, number>>()
      .keys(order)
      .offset(stackOffsetExpand)(rows);
  }, [model, start, n, order]);

  const x = scaleLinear().domain([0, n - 1]).range([PAD.l, Math.max(PAD.l + 1, width - PAD.r)]);
  const y = scaleLinear().domain([0, 1]).range([H - PAD.b, PAD.t]);
  const shape = area<[number, number]>().x((_, i) => x(i)).y0((d) => y(d[0])).y1((d) => y(d[1])).curve(curveMonotoneX);
  const seam = line<[number, number]>().x((_, i) => x(i)).y((d) => y(d[1])).curve(curveMonotoneX);

  const bars = useMemo(
    () => model.sectors
      .map((s) => ({ s, dev: s.shareDev[asOf], share: s.share[asOf] }))
      .sort((a, b) => (b.dev || 0) - (a.dev || 0)),
    [model, asOf],
  );
  const maxDev = Math.max(10, ...bars.map((b) => Math.abs(b.dev || 0)));

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left, py = e.clientY - r.top;
    const j = Math.round(x.invert(px));
    if (j < 0 || j >= n) return setCol(null);
    setCol({ j, px, py });
    const v = y.invert(py);
    const layer = layers.find((L) => v >= L[j][0] && v <= L[j][1]);
    setHoverTicker(layer ? layer.key : null);
  };

  const tipRows = col
    ? model.sectors.map((s) => ({ s, v: s.share5[start + col.j] })).sort((a, b) => b.v - a.v)
    : [];

  return (
    <Panel index={index} emblem="transfer" title="Capital Movements" tint="#e9b949"
      subtitle="Share of total sector dollar volume (5-session average), and who is gaining share now">
      <div className="grid gap-5 lg:grid-cols-[1fr_minmax(250px,290px)]">
        <div className="min-w-0">
        <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-ink-2">
          {([["Cyclical", CYCLICAL], ["Defensive", DEFENSIVE]] as const).map(([label, ramp]) => (
            <span key={label} className="flex items-center gap-1.5">
              <span className="h-2.5 w-8 rounded-sm" style={{ background: `linear-gradient(90deg, ${ramp.join(",")})` }} />
              {label}
            </span>
          ))}
          <span className="flex items-center gap-1.5 text-ink-3">
            <span className="h-[2px] w-5 rounded-full bg-ink" />
            Seam: cyclical share below, defensive above
          </span>
        </div>
        <div ref={wrapRef} className="relative min-w-0" onMouseLeave={() => { setCol(null); setHoverTicker(null); }}>
          {width > 0 && (
            <svg width={width} height={H} onMouseMove={onMove} className="block cursor-crosshair select-none"
              onClick={() => hoverTicker && openSector(hoverTicker)}>
              {[0, 0.25, 0.5, 0.75, 1].map((t) => (
                <g key={t}>
                  <text x={PAD.l - 6} y={y(t)} dy="0.35em" textAnchor="end" className="tabular fill-ink-3 text-[10px]">{t * 100}%</text>
                </g>
              ))}
              {layers.map((L) => {
                const dim = hoverTicker != null && hoverTicker !== L.key;
                return (
                  <motion.path key={L.key} d={shape(L as unknown as [number, number][]) ?? ""}
                    fill={areaColor(L.key, "#6790b8")} stroke={SURFACE} strokeWidth={1.5} strokeLinejoin="round"
                    initial={{ opacity: 0 }} animate={{ opacity: dim ? 0.2 : 1 }} transition={{ duration: 0.25 }} />
                );
              })}
              {/* the cyclical / defensive seam: its height is the cyclical share of sector trading */}
              {layers[nCyc - 1] && (
                <path d={seam(layers[nCyc - 1] as unknown as [number, number][]) ?? ""} fill="none"
                  stroke="#e8eaed" strokeOpacity={hoverTicker ? 0.25 : 0.85} strokeWidth={1.5} pointerEvents="none" />
              )}
              {/* direct labels at the right edge, only where the band is tall enough to hold one */}
              {layers.map((L) => {
                const [y0, y1] = L[n - 1];
                const top = y(y1), bot = y(y0);
                if (bot - top < LABEL_MIN_PX) return null;
                const dim = hoverTicker != null && hoverTicker !== L.key;
                return (
                  <text key={`lbl-${L.key}`} x={x(n - 1) - 6} y={(top + bot) / 2} dy="0.35em" textAnchor="end" pointerEvents="none"
                    className="text-[10px] font-medium" fill={dark[L.key] ? "#f1f4f8" : "#11141a"} fillOpacity={dim ? 0.25 : 0.9}>
                    {short(L.key)}
                  </text>
                );
              })}
              {col && (
                <line x1={x(col.j)} x2={x(col.j)} y1={PAD.t} y2={H - PAD.b} stroke="#e8eaed" strokeOpacity={0.7} strokeWidth={1} pointerEvents="none" />
              )}
              <text x={PAD.l} y={H - 4} className="fill-ink-3 text-[10px]">{fmtDate(model.dates[start])}</text>
              <text x={width - PAD.r} y={H - 4} textAnchor="end" className="fill-ink-3 text-[10px]">{fmtDate(model.dates[end])}</text>
            </svg>
          )}
          <FloatingTip show={!!col} x={col?.px ?? 0} y={8} containerWidth={width} width={200}>
            {col && (
              <>
                <div className="mb-1.5 font-semibold text-ink">{fmtDate(model.dates[start + col.j], { month: "short", day: "numeric", year: "numeric" })}</div>
                {tipRows.map(({ s, v }) => (
                  <div key={s.sector.ticker}
                    className={`flex items-center justify-between py-[1px] ${hoverTicker === s.sector.ticker ? "text-ink" : "text-ink-2"}`}>
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-sm" style={{ background: areaColor(s.sector.ticker, s.sector.color) }} />
                      {s.sector.short}
                    </span>
                    <span className="tabular">{v.toFixed(1)}%</span>
                  </div>
                ))}
              </>
            )}
          </FloatingTip>
        </div>
        </div>

        <div>
          <div className="mb-2 flex items-baseline justify-between text-[11px] text-ink-3">
            <span>Share vs 60D norm</span>
            <span>{fmtDate(model.dates[asOf])}</span>
          </div>
          <div className="flex flex-col gap-1">
            {bars.map(({ s, dev, share }) => {
              const w = (Math.abs(dev || 0) / maxDev) * 50;
              const pos = (dev || 0) >= 0;
              const active = hoverTicker === s.sector.ticker;
              return (
                <motion.button layout transition={spring.soft} key={s.sector.ticker}
                  onMouseEnter={() => setHoverTicker(s.sector.ticker)} onMouseLeave={() => setHoverTicker(null)}
                  onClick={() => openSector(s.sector.ticker)}
                  whileHover={{ x: 2 }}
                  className={`grid cursor-pointer grid-cols-[96px_1fr_40px] items-center gap-2 rounded-md px-1 py-[3px] text-[11px] transition-colors ${active ? "bg-surface-3" : ""}`}
                  title={`${s.sector.name} (${s.sector.ticker}): ${share.toFixed(1)}% of sector dollar volume`}>
                  <span className="flex min-w-0 items-center gap-1.5 text-left font-medium text-ink-2">
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: areaColor(s.sector.ticker, s.sector.color) }} />
                    <span className="truncate">{s.sector.short}</span>
                  </span>
                  <span className="relative h-3.5">
                    <span className="absolute left-1/2 top-0 h-full w-px bg-line-2" />
                    <motion.span
                      initial={false} animate={{ width: `${w}%`, left: pos ? "50%" : `${50 - w}%` }} transition={spring.soft}
                      className="absolute top-0.5 h-2.5 rounded-[3px]"
                      style={{ background: pos ? "#1fbf8f" : "#f0605a", opacity: active ? 1 : 0.8 }} />
                  </span>
                  <span className={`tabular text-right ${pos ? "text-pos" : "text-neg"}`}>{fmtPct(dev, 0)}</span>
                </motion.button>
              );
            })}
          </div>
        </div>
      </div>
    </Panel>
  );
}
