import { motion } from "motion/react";
import { useMemo, useState } from "react";
import { DIVERGING_STOPS, diverging } from "../lib/color";
import { fmtDate, fmtPct, fmtX } from "../lib/format";
import { METRICS, type MetricKey, type Model } from "../lib/model";
import { spring } from "../lib/motion";
import { FloatingTip, Panel, QuadrantPill, Segmented, TipRow, tone, useDash, useWidth } from "./ui";

const ROW_H = 26;
const GAP = 2;
const LABEL_W = 108;
const AXIS_H = 24;

type Props = {
  model: Model;
  start: number;
  end: number;
  asOf: number;
  setAsOf: (i: number) => void;
  metric: MetricKey;
  setMetric: (m: MetricKey) => void;
  index?: number;
};

export function FlowHeatMap({ model, start, end, asOf, setAsOf, metric, setMetric, index }: Props) {
  const [wrapRef, width] = useWidth<HTMLDivElement>();
  const { hoverTicker, setHoverTicker, openSector } = useDash();
  const [hover, setHover] = useState<{ row: number; col: number; x: number; y: number } | null>(null);
  const m = METRICS[metric];
  const n = end - start + 1;
  const plotW = Math.max(0, width - LABEL_W);
  const cellW = plotW / n;
  const rows = model.sectors.length;
  const plotH = rows * ROW_H;

  const colors = useMemo(
    () => model.sectors.map((s) => {
      const arr = s[metric] as number[];
      return Array.from({ length: n }, (_, j) => diverging(m.intensity(arr[start + j])));
    }),
    [model, metric, start, n, m],
  );

  const monthTicks = useMemo(() => {
    const out: { j: number; label: string }[] = [];
    let prev = "";
    for (let j = 0; j < n; j++) {
      const d = model.dates[start + j];
      const mo = d.slice(0, 7);
      if (mo !== prev) {
        if (prev) out.push({ j, label: fmtDate(d, { month: "short" }) });
        prev = mo;
      }
    }
    if (n <= 30) {
      // short window: label weekly instead
      return Array.from({ length: n }, (_, j) => j).filter((j) => j % 5 === 0)
        .map((j) => ({ j, label: fmtDate(model.dates[start + j]) }));
    }
    return out;
  }, [model, start, n]);

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - r.left - LABEL_W;
    const y = e.clientY - r.top;
    const col = Math.floor(x / cellW);
    const row = Math.floor(y / ROW_H);
    if (x < 0 || col < 0 || col >= n || row < 0 || row >= rows) {
      if (x < 0 && row >= 0 && row < rows) setHoverTicker(model.sectors[row].sector.ticker);
      setHover(null);
      return;
    }
    setHover({ row, col, x: e.clientX - r.left, y: e.clientY - r.top });
    setHoverTicker(model.sectors[row].sector.ticker);
  };

  const hs = hover ? model.sectors[hover.row] : null;
  const hi = hover ? start + hover.col : -1;
  const focusRow = hover?.row ?? (hoverTicker ? model.sectors.findIndex((s) => s.sector.ticker === hoverTicker) : -1);
  const asOfCol = asOf - start;

  return (
    <Panel
      index={index} emblem="thermal" title="Heat Map of Flows" tint="#1fbf8f"
      subtitle={`${m.blurb} · click a session to rewind every panel to that day`}
      actions={
        <Segmented<MetricKey>
          size="xs" value={metric} onChange={setMetric}
          options={(Object.keys(METRICS) as MetricKey[]).map((k) => ({ value: k, label: METRICS[k].label }))}
        />
      }
    >
      <div className="mb-3 flex items-center justify-end gap-2 text-[11px] text-ink-2">
        <span className="tabular">{m.lo}</span>
        <span className="h-2 w-36 rounded-full" style={{ background: `linear-gradient(90deg, ${DIVERGING_STOPS.join(",")})` }} />
        <span className="tabular">{m.hi}</span>
      </div>
      <div ref={wrapRef} className="relative w-full" onMouseLeave={() => { setHover(null); setHoverTicker(null); }}>
        {width > 0 && (
          <svg width={width} height={plotH + AXIS_H} onMouseMove={onMove}
            onClick={() => hover && setAsOf(start + hover.col)} className="block cursor-crosshair select-none">
            {model.sectors.map((s, r) => {
              const dim = focusRow >= 0 && focusRow !== r;
              return (
                <motion.g key={s.sector.ticker}
                  initial={{ opacity: 0, x: -10 }} animate={{ opacity: dim ? 0.38 : 1, x: 0 }}
                  transition={{ ...spring.soft, delay: hover || hoverTicker ? 0 : r * 0.035 }}>
                  <text
                    x={LABEL_W - 12} y={r * ROW_H + ROW_H / 2} dy="0.35em" textAnchor="end"
                    className="cursor-pointer fill-ink-2 text-[12px] font-medium hover:fill-ink"
                    onClick={(e) => { e.stopPropagation(); openSector(s.sector.ticker); }}
                  >
                    {s.sector.short}
                  </text>
                  <circle cx={LABEL_W - 4} cy={r * ROW_H + ROW_H / 2} r={2.5} fill={s.sector.color} />
                  {colors[r].map((c, j) => (
                    <rect key={j} x={LABEL_W + j * cellW + GAP / 2} y={r * ROW_H + GAP / 2}
                      width={Math.max(1, cellW - GAP)} height={ROW_H - GAP} rx={Math.min(4, cellW / 4)} fill={c} />
                  ))}
                </motion.g>
              );
            })}

            {/* selected session marker */}
            {asOfCol >= 0 && asOfCol < n && (
              <motion.g initial={false} animate={{ x: LABEL_W + asOfCol * cellW }} transition={spring.snappy}>
                <rect x={0} y={-1} width={cellW} height={plotH + 2} rx={3} fill="none" stroke="#e8eaed" strokeOpacity={0.55} strokeWidth={1} />
                <path d={`M${cellW / 2 - 4},${plotH + 9} l4,-5 l4,5z`} fill="#e8eaed" />
              </motion.g>
            )}

            {/* crosshair column + row */}
            {hover && (
              <>
                <motion.rect initial={false} animate={{ x: LABEL_W + hover.col * cellW }} transition={spring.snappy}
                  y={0} width={cellW} height={plotH} fill="#ffffff" fillOpacity={0.06} pointerEvents="none" />
                <motion.rect
                  initial={false}
                  animate={{
                    x: LABEL_W + hover.col * cellW - 3, y: hover.row * ROW_H - 3,
                    width: cellW + 6, height: ROW_H + 6,
                  }}
                  transition={spring.snappy} rx={6}
                  fill={colors[hover.row][hover.col]} stroke="#ffffff" strokeWidth={1.5}
                  style={{ filter: "drop-shadow(0 4px 10px rgba(0,0,0,0.6))" }} pointerEvents="none"
                />
              </>
            )}

            {monthTicks.map((t) => (
              <text key={t.j} x={LABEL_W + t.j * cellW} y={plotH + AXIS_H - 4} className="fill-ink-3 text-[11px]">
                {t.label}
              </text>
            ))}
          </svg>
        )}

        <FloatingTip show={!!hover} x={hover?.x ?? 0} y={(hover?.y ?? 0) + 8} containerWidth={width} width={232}>
          {hs && (
            <>
              <div className="mb-2 flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: hs.sector.color }} />
                <span className="font-semibold text-ink">{hs.sector.ticker}</span>
                <span className="truncate text-ink-2">{hs.sector.name}</span>
              </div>
              <div className="mb-2 flex items-baseline justify-between">
                <span className="text-ink-2">{fmtDate(model.dates[hi], { weekday: "short", month: "short", day: "numeric", year: "numeric" })}</span>
              </div>
              <div className="mb-2 rounded-lg bg-surface-2 px-2.5 py-2">
                <div className="text-[10px] uppercase tracking-wider text-ink-3">{m.label}</div>
                <div className="tabular text-lg font-semibold text-ink">{m.fmt((hs[metric] as number[])[hi])}</div>
              </div>
              <TipRow label="1D change" value={fmtPct(hs.chg1d[hi], 2)} tone={tone(hs.chg1d[hi])} />
              <TipRow label="Rel. volume" value={fmtX(hs.rvol[hi])} />
              <TipRow label="Volume RSI" value={hs.volRsi[hi]?.toFixed(0)} />
              <TipRow label="Price RSI" value={hs.priceRsi[hi]?.toFixed(0)} />
              <TipRow label="vs 20D MA" value={fmtPct(hs.pct20[hi])} tone={tone(hs.pct20[hi])} />
              <TipRow label="Share shift" value={fmtPct(hs.shareDev[hi], 0)} tone={tone(hs.shareDev[hi])} />
              <TipRow label="Activity" value={hs.activity[hi]?.toFixed(0)} />
              <TipRow label="Direction" value={hs.direction[hi]?.toFixed(0)}
                tone={tone(hs.direction[hi] - 50)} />
              <div className="mt-2 flex items-center justify-between border-t border-line pt-2">
                <span className="text-ink-2">Rotation</span>
                <QuadrantPill q={hs.quadrant[hi]} />
              </div>
            </>
          )}
        </FloatingTip>
      </div>
    </Panel>
  );
}
