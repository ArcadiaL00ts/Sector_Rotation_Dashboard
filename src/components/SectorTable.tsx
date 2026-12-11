import { motion } from "motion/react";
import { useMemo, useState } from "react";
import { fmtPct, fmtX } from "../lib/format";
import type { Model, SectorSeries } from "../lib/model";
import { spring } from "../lib/motion";
import { sectorLabel } from "../lib/sectors";
import { Icon, Panel, QuadrantPill, Sparkline, useDash } from "./ui";

type Col = {
  key: string;
  label: string;
  get: (s: SectorSeries, i: number) => number;
  render: (s: SectorSeries, i: number) => React.ReactNode;
  hint: string;
};

const signed = (x: number, d = 1) => (
  <span className={x >= 0 ? "text-pos" : "text-neg"}>{fmtPct(x, d)}</span>
);
const rsiCell = (x: number) => (
  <span className={x >= 70 ? "text-[#e9b949]" : x <= 30 ? "text-[#5b9dff]" : "text-ink"}>{Number.isFinite(x) ? x.toFixed(0) : "n/a"}</span>
);

const COLS: Col[] = [
  { key: "chg", label: "1D", hint: "1-day price change", get: (s, i) => s.chg1d[i], render: (s, i) => signed(s.chg1d[i], 2) },
  { key: "pct20", label: "vs 20D", hint: "Distance from 20-day MA", get: (s, i) => s.pct20[i], render: (s, i) => signed(s.pct20[i]) },
  { key: "prsi", label: "Price RSI", hint: "14-day RSI of price", get: (s, i) => s.priceRsi[i], render: (s, i) => rsiCell(s.priceRsi[i]) },
  { key: "rvol", label: "RVOL", hint: "Volume vs 20-day average", get: (s, i) => s.rvol[i],
    render: (s, i) => <span className={s.rvol[i] >= 1.5 ? "font-semibold text-[#e9b949]" : "text-ink"}>{fmtX(s.rvol[i])}</span> },
  { key: "vrsi", label: "Vol RSI", hint: "14-day RSI of volume", get: (s, i) => s.volRsi[i], render: (s, i) => rsiCell(s.volRsi[i]) },
  { key: "ud", label: "Up/Dn Vol", hint: "20-day up-day volume over down-day volume", get: (s, i) => s.udRatio[i],
    render: (s, i) => <span className={s.udRatio[i] >= 1 ? "text-pos" : "text-neg"}>{Number.isFinite(s.udRatio[i]) ? s.udRatio[i].toFixed(2) : "n/a"}</span> },
  { key: "share", label: "Share shift", hint: "Dollar-volume share vs 60-day norm", get: (s, i) => s.shareDev[i], render: (s, i) => signed(s.shareDev[i], 0) },
  { key: "activity", label: "Activity", hint: "Activity Score, 0 to 100: how unusual and how expanding trading is. No direction: a heavy selloff scores high too",
    get: (s, i) => s.activity[i], render: (s, i) => scoreBar(s.activity[i], "#7c8cff") },
  { key: "direction", label: "Direction", hint: "Direction Score, 0 to 100: above 50 means volume leans to up days and relative strength is improving",
    get: (s, i) => s.direction[i], render: (s, i) => scoreBar(s.direction[i], s.direction[i] >= 50 ? "#1fbf8f" : "#f0605a") },
];

function scoreBar(f: number, color: string) {
  return (
    <span className="flex items-center justify-end gap-2">
      <span className="relative hidden h-1.5 w-14 overflow-hidden rounded-full bg-surface-3 sm:block">
        <motion.span initial={{ width: 0 }} animate={{ width: `${f || 0}%` }} transition={spring.gentle}
          className="absolute inset-y-0 left-0 rounded-full" style={{ background: color }} />
      </span>
      <span className="w-6 font-semibold text-ink">{Number.isFinite(f) ? f.toFixed(0) : "n/a"}</span>
    </span>
  );
}

export function SectorTable({ model, start, asOf, index }: { model: Model; start: number; asOf: number; index?: number }) {
  const { hoverTicker, setHoverTicker, openSector } = useDash();
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 }>({ key: "direction", dir: -1 });

  const rows = useMemo(() => {
    const col = COLS.find((c) => c.key === sort.key);
    if (!col) return model.sectors;
    return [...model.sectors].sort((a, b) => {
      const va = col.get(a, asOf), vb = col.get(b, asOf);
      return ((Number.isFinite(va) ? va : -Infinity) - (Number.isFinite(vb) ? vb : -Infinity)) * sort.dir;
    });
  }, [model, asOf, sort]);

  const toggle = (key: string) => setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: -1 }));

  return (
    <Panel index={index} emblem="steps" title="Sector Leaderboard" tint="#9887ef"
      subtitle="Click a header to sort, click a row for the full sector breakdown">
      <div className="-mx-4 overflow-x-auto sm:-mx-5">
        <table className="w-full min-w-[960px] border-separate border-spacing-0 text-[13px]">
          <thead>
            <tr className="text-[11px] uppercase tracking-wider text-ink-3">
              <th className="px-5 pb-2 text-left font-medium">Sector</th>
              <th className="px-3 pb-2 text-left font-medium">Trend</th>
              {COLS.map((c) => (
                <th key={c.key} className="px-3 pb-2 text-right font-medium" title={c.hint}>
                  <button onClick={() => toggle(c.key)}
                    className={`inline-flex cursor-pointer items-center gap-1 uppercase transition-colors hover:text-ink ${sort.key === c.key ? "text-ink" : ""}`}>
                    {c.label}
                    {sort.key === c.key && (
                      <motion.span initial={{ opacity: 0, y: -2 }} animate={{ opacity: 1, y: 0, rotate: sort.dir === 1 ? 180 : 0 }} transition={spring.snappy}>
                        <Icon name="arrowDown" size={11} />
                      </motion.span>
                    )}
                  </button>
                </th>
              ))}
              <th className="px-5 pb-2 text-right font-medium">Rotation</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => {
              const active = hoverTicker === s.sector.ticker;
              return (
                <motion.tr
                  layout="position" transition={spring.soft} key={s.sector.ticker}
                  onMouseEnter={() => setHoverTicker(s.sector.ticker)} onMouseLeave={() => setHoverTicker(null)}
                  onClick={() => openSector(s.sector.ticker)} title={sectorLabel(s.sector)}
                  className="tabular cursor-pointer"
                  style={{ background: active ? "rgba(255,255,255,0.04)" : "transparent" }}
                >
                  <td className="relative border-t border-line px-5 py-2.5">
                    <motion.span initial={false} animate={{ scaleY: active ? 1 : 0 }} transition={spring.snappy}
                      className="absolute inset-y-1.5 left-0 w-[3px] origin-center rounded-full" style={{ background: s.sector.color }} />
                    <motion.div animate={{ x: active ? 4 : 0 }} transition={spring.snappy} className="flex items-center gap-2.5">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.sector.color }} />
                      <span className="font-semibold text-ink">{s.sector.name}</span>
                    </motion.div>
                  </td>
                  <td className="border-t border-line px-3 py-1.5">
                    <motion.div animate={{ scale: active ? 1.08 : 1 }} transition={spring.snappy} className="origin-left">
                      <Sparkline values={s.close.slice(start, asOf + 1)} color={s.sector.color} width={90} height={24} />
                    </motion.div>
                  </td>
                  {COLS.map((c) => (
                    <td key={c.key} className="border-t border-line px-3 py-2.5 text-right">{c.render(s, asOf)}</td>
                  ))}
                  <td className="border-t border-line px-5 py-2.5 text-right"><QuadrantPill q={s.quadrant[asOf]} /></td>
                </motion.tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
