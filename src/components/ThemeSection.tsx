import { motion } from "motion/react";
import { scaleLinear } from "d3-scale";
import { useMemo, useState } from "react";
import { fmtNum, fmtPct, fmtX } from "../lib/format";
import type { SectorSeries, ThemeSeries } from "../lib/model";
import { spring } from "../lib/motion";
import { themesOf } from "../lib/sectors";
import { FloatingTip, QUAD_COLORS, QuadrantPill, TipRow, tone } from "./ui";

const TRAIL = 10;
const PAD = { l: 30, r: 12, t: 12, b: 24 };

/** "Inside Technology": which sub-themes lead their parent sector. Rotation is measured against the parent ETF. */
export function ThemeSection({ parent, themes, loaded, i, width }: {
  parent: SectorSeries; themes: ThemeSeries[]; loaded: boolean; i: number; width: number;
}) {
  const mine = themes.filter((t) => t.parent.sector.ticker === parent.sector.ticker);
  const listed = themesOf(parent.sector.ticker);
  const [hover, setHover] = useState<string | null>(null);

  if (!listed.length) {
    return <p className="text-xs text-ink-3">No liquid sub-theme ETF is tracked for {parent.sector.name}.</p>;
  }
  if (!loaded) {
    return <p className="text-xs text-ink-3">Theme data is not loaded yet. Use Refresh data to fetch it.</p>;
  }
  const missing = listed.filter((t) => !mine.some((m) => m.theme.ticker === t.ticker));
  const ranked = [...mine].sort((a, b) => (b.direction[i] || 0) - (a.direction[i] || 0));
  const score = (x: number) => (Number.isFinite(x) ? x.toFixed(0) : "n/a");

  return (
    <div>
      <MiniRrg themes={mine} i={i} width={width} hover={hover} setHover={setHover} parentName={parent.sector.short} />
      <div className="-mx-1 mt-3 overflow-x-auto">
        <table className="w-full min-w-[540px] border-separate border-spacing-0 text-[12px]">
          <thead>
            <tr className="text-[10px] uppercase tracking-wider text-ink-3">
              <th className="px-1 pb-1.5 text-left font-medium">Theme</th>
              <th className="px-1 pb-1.5 text-right font-medium" title="1-day price change">1D</th>
              <th className="px-1 pb-1.5 text-right font-medium" title="Relative volume: volume vs its 20-day average">RVOL</th>
              <th className="px-1 pb-1.5 text-right font-medium" title="Activity Score, 0 to 100: how busy trading is, either way">Activity</th>
              <th className="px-1 pb-1.5 text-right font-medium" title="Direction Score, 0 to 100, with momentum measured vs the parent sector">Direction</th>
              <th className="px-1 pb-1.5 text-right font-medium" title={`Rotation quadrant vs ${parent.sector.ticker}`}>vs {parent.sector.ticker}</th>
            </tr>
          </thead>
          <tbody>
            {ranked.map((t) => (
              <tr key={t.theme.ticker} className="tabular" onMouseEnter={() => setHover(t.theme.ticker)} onMouseLeave={() => setHover(null)}
                style={{ background: hover === t.theme.ticker ? "rgba(255,255,255,0.04)" : "transparent" }}>
                <td className="border-t border-line px-1 py-1.5">
                  <span className="flex items-center gap-2">
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: t.theme.color }} />
                    <span className="text-ink">{t.theme.name}</span>
                    <span className="text-[11px] text-ink-3">{t.theme.ticker}</span>
                  </span>
                </td>
                <td className={`border-t border-line px-1 py-1.5 text-right ${tone(t.chg1d[i]) === "neg" ? "text-neg" : "text-pos"}`}>{fmtPct(t.chg1d[i], 2)}</td>
                <td className={`border-t border-line px-1 py-1.5 text-right ${t.rvol[i] >= 1.5 ? "font-semibold text-[#e9b949]" : "text-ink"}`}>{fmtX(t.rvol[i])}</td>
                <td className="border-t border-line px-1 py-1.5 text-right text-ink-2">{score(t.activity[i])}</td>
                <td className={`border-t border-line px-1 py-1.5 text-right font-semibold ${t.direction[i] >= 50 ? "text-pos" : "text-neg"}`}>{score(t.direction[i])}</td>
                <td className="border-t border-line px-1 py-1.5 text-right"><QuadrantPill q={t.quadrant[i]} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {missing.length > 0 && (
        <p className="mt-2 text-[11px] text-ink-3">Not shown: {missing.map((t) => t.ticker).join(", ")} (no clean price history in the fetched range).</p>
      )}
    </div>
  );
}

function MiniRrg({ themes, i, width, hover, setHover, parentName }: {
  themes: ThemeSeries[]; i: number; width: number; hover: string | null; setHover: (t: string | null) => void; parentName: string;
}) {
  const height = Math.min(260, Math.max(200, width * 0.42));
  const from = Math.max(0, i - TRAIL + 1);
  const ext = useMemo(() => {
    let mx = 1.5, my = 1.5;
    for (const t of themes) {
      for (let k = from; k <= i; k++) {
        if (Number.isFinite(t.rsRatio[k])) mx = Math.max(mx, Math.abs(t.rsRatio[k] - 100));
        if (Number.isFinite(t.rsMom[k])) my = Math.max(my, Math.abs(t.rsMom[k] - 100));
      }
    }
    return { x: mx * 1.12, y: my * 1.12 };
  }, [themes, from, i]);
  const x = scaleLinear().domain([100 - ext.x, 100 + ext.x]).range([PAD.l, width - PAD.r]);
  const y = scaleLinear().domain([100 - ext.y, 100 + ext.y]).range([height - PAD.b, PAD.t]);
  const cx = x(100), cy = y(100);
  const tip = hover ? themes.find((t) => t.theme.ticker === hover) : null;
  const tipPos = tip && Number.isFinite(tip.rsRatio[i]) ? { x: x(tip.rsRatio[i]), y: y(tip.rsMom[i]) } : null;

  return (
    <div className="relative" onMouseLeave={() => setHover(null)}>
      <svg width={width} height={height} className="block select-none" role="img"
        aria-label={`Themes plotted by relative strength and momentum vs ${parentName}`}>
        {([
          ["Improving", PAD.l, PAD.t, cx - PAD.l, cy - PAD.t],
          ["Leading", cx, PAD.t, width - PAD.r - cx, cy - PAD.t],
          ["Lagging", PAD.l, cy, cx - PAD.l, height - PAD.b - cy],
          ["Weakening", cx, cy, width - PAD.r - cx, height - PAD.b - cy],
        ] as const).map(([q, qx, qy, qw, qh]) => (
          <rect key={q} x={qx} y={qy} width={Math.max(0, qw)} height={Math.max(0, qh)} fill={QUAD_COLORS[q]} fillOpacity={0.045} />
        ))}
        <text x={width - PAD.r - 4} y={PAD.t + 12} textAnchor="end" fill={QUAD_COLORS.Leading} className="text-[10px] font-semibold uppercase tracking-[0.12em]">Leading</text>
        <text x={PAD.l + 4} y={height - PAD.b - 6} fill={QUAD_COLORS.Lagging} className="text-[10px] font-semibold uppercase tracking-[0.12em]">Lagging</text>
        <line x1={cx} x2={cx} y1={PAD.t} y2={height - PAD.b} stroke="#3a404c" strokeDasharray="3 4" />
        <line x1={PAD.l} x2={width - PAD.r} y1={cy} y2={cy} stroke="#3a404c" strokeDasharray="3 4" />
        <text x={width - PAD.r} y={height - 6} textAnchor="end" className="fill-ink-3 text-[10px]">RS-Ratio vs {parentName}</text>
        <text x={PAD.l} y={height - 6} className="fill-ink-3 text-[10px]">{TRAIL}-session trail</text>
        {themes.map((t) => {
          const pts: [number, number][] = [];
          for (let k = from; k <= i; k++) {
            if (Number.isFinite(t.rsRatio[k]) && Number.isFinite(t.rsMom[k])) pts.push([x(t.rsRatio[k]), y(t.rsMom[k])]);
          }
          if (!pts.length) return null;
          const [hx, hy] = pts[pts.length - 1];
          const active = hover === t.theme.ticker;
          const dim = hover != null && !active;
          return (
            <motion.g key={t.theme.ticker} initial={false} animate={{ opacity: dim ? 0.2 : 1 }} transition={{ duration: 0.2 }}>
              {pts.slice(1).map((p, j) => (
                <motion.line key={j} initial={false} animate={{ x1: pts[j][0], y1: pts[j][1], x2: p[0], y2: p[1] }} transition={spring.soft}
                  stroke={t.theme.color} strokeWidth={active ? 2.25 : 1.5} strokeLinecap="round" strokeOpacity={0.15 + (0.7 * (j + 1)) / pts.length} />
              ))}
              <motion.circle initial={false} animate={{ cx: hx, cy: hy, r: active ? 7 : 5 }} transition={spring.soft}
                fill={t.theme.color} stroke="#0d0f14" strokeWidth={2} />
              <motion.text initial={false} animate={{ x: hx + 8, y: hy - 7 }} transition={spring.soft}
                className={`text-[10px] ${active ? "fill-ink font-semibold" : "fill-ink-2 font-medium"}`}>{t.theme.ticker}</motion.text>
              <circle cx={hx} cy={hy} r={14} fill="transparent" onMouseEnter={() => setHover(t.theme.ticker)}>
                <title>{`${t.theme.name} (${t.theme.ticker})`}</title>
              </circle>
            </motion.g>
          );
        })}
      </svg>
      <FloatingTip show={!!tip && !!tipPos} x={tipPos?.x ?? 0} y={(tipPos?.y ?? 0) + 4} containerWidth={width} width={200}>
        {tip && (
          <>
            <div className="mb-1.5 flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: tip.theme.color }} />
              <span className="font-semibold text-ink">{tip.theme.name}</span>
              <span className="text-ink-3">{tip.theme.ticker}</span>
            </div>
            <TipRow label="RS-Ratio" value={fmtNum(tip.rsRatio[i], 2)} />
            <TipRow label="RS-Momentum" value={fmtNum(tip.rsMom[i], 2)} />
            <TipRow label="1D change" value={fmtPct(tip.chg1d[i], 2)} tone={tone(tip.chg1d[i])} />
          </>
        )}
      </FloatingTip>
    </div>
  );
}
