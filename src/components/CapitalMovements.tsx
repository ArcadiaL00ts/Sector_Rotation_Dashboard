import { motion } from "motion/react";
import { scaleLinear } from "d3-scale";
import { area, stack, stackOffsetExpand, curveMonotoneX } from "d3-shape";
import { useMemo, useState } from "react";
import { fmtDate, fmtPct } from "../lib/format";
import type { Model } from "../lib/model";
import { spring } from "../lib/motion";
import { FloatingTip, Panel, useDash, useWidth } from "./ui";

const H = 340;
const PAD = { l: 34, r: 8, t: 6, b: 22 };

type Props = { model: Model; start: number; end: number; asOf: number; index?: number };

export function CapitalMovements({ model, start, end, asOf, index }: Props) {
  const [wrapRef, width] = useWidth<HTMLDivElement>();
  const { hoverTicker, setHoverTicker, openSector } = useDash();
  const [col, setCol] = useState<{ j: number; px: number; py: number } | null>(null);
  const n = end - start + 1;

  const layers = useMemo(() => {
    const rows = Array.from({ length: n }, (_, j) =>
      Object.fromEntries(model.sectors.map((s) => [s.sector.ticker, (Number.isFinite(s.share5[start + j]) ? s.share5[start + j] : s.share[start + j])])),
    );
    return stack<Record<string, number>>()
      .keys(model.sectors.map((s) => s.sector.ticker))
      .offset(stackOffsetExpand)(rows);
  }, [model, start, n]);

  const x = scaleLinear().domain([0, n - 1]).range([PAD.l, Math.max(PAD.l + 1, width - PAD.r)]);
  const y = scaleLinear().domain([0, 1]).range([H - PAD.b, PAD.t]);
  const shape = area<[number, number]>().x((_, i) => x(i)).y0((d) => y(d[0])).y1((d) => y(d[1])).curve(curveMonotoneX);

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
        <div ref={wrapRef} className="relative min-w-0" onMouseLeave={() => { setCol(null); setHoverTicker(null); }}>
          {width > 0 && (
            <svg width={width} height={H} onMouseMove={onMove} className="block cursor-crosshair select-none"
              onClick={() => hoverTicker && openSector(hoverTicker)}>
              {[0, 0.25, 0.5, 0.75, 1].map((t) => (
                <g key={t}>
                  <text x={PAD.l - 6} y={y(t)} dy="0.35em" textAnchor="end" className="tabular fill-ink-3 text-[10px]">{t * 100}%</text>
                </g>
              ))}
              {layers.map((L, k) => {
                const s = model.sectors[k].sector;
                const dim = hoverTicker != null && hoverTicker !== s.ticker;
                return (
                  <motion.path key={L.key} d={shape(L as unknown as [number, number][]) ?? ""}
                    fill={s.color} stroke="#0f1115" strokeWidth={1}
                    initial={{ opacity: 0 }} animate={{ opacity: dim ? 0.18 : 0.88 }} transition={{ duration: 0.25 }} />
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
                      <span className="h-2 w-2 rounded-sm" style={{ background: s.sector.color }} />
                      {s.sector.short}
                    </span>
                    <span className="tabular">{v.toFixed(1)}%</span>
                  </div>
                ))}
              </>
            )}
          </FloatingTip>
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
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: s.sector.color }} />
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
