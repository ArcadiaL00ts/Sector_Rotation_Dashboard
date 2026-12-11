import { motion } from "motion/react";
import { useMemo } from "react";
import { fmtPct, fmtX } from "../lib/format";
import type { Model } from "../lib/model";
import { fadeUp, spring } from "../lib/motion";
import { sectorLabel } from "../lib/sectors";
import { Icon, QuadrantPill, useDash } from "./ui";

const avg = (xs: number[]) => {
  const v = xs.filter(Number.isFinite);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN;
};

/** Plain-language summary of where money is moving on the selected session. */
export function RotationRead({ model, asOf }: { model: Model; asOf: number }) {
  const { setHoverTicker, openSector } = useDash();

  const read = useMemo(() => {
    // ranked by Direction: activity alone cannot say whether money is arriving or leaving
    const ranked = [...model.sectors].sort((a, b) => (b.direction[asOf] || 0) - (a.direction[asOf] || 0));
    const cyc = model.sectors.filter((s) => s.sector.style === "Cyclical");
    const def = model.sectors.filter((s) => s.sector.style === "Defensive");
    // risk appetite: cyclical minus defensive Direction, averaged over 5 sessions to reduce noise
    const win = (s: (typeof model.sectors)[number]) => avg(s.direction.slice(Math.max(0, asOf - 4), asOf + 1));
    const tilt = avg(cyc.map(win)) - avg(def.map(win));
    const lookback = Math.max(0, asOf - 5);
    const shifts = model.sectors
      .filter((s) => s.quadrant[lookback] && s.quadrant[asOf] && s.quadrant[lookback] !== s.quadrant[asOf])
      .map((s) => ({ s, from: s.quadrant[lookback]!, to: s.quadrant[asOf]! }));
    return { top: ranked.slice(0, 3), bottom: ranked.slice(-3).reverse(), tilt, shifts };
  }, [model, asOf]);

  const t = Math.max(-1, Math.min(1, read.tilt / 25));
  const regime = !Number.isFinite(t) ? "n/a" : t > 0.2 ? "Risk-on tilt" : t < -0.2 ? "Defensive tilt" : "Balanced";

  const Row = ({ s }: { s: (typeof model.sectors)[number] }) => (
    <motion.button
      layout transition={spring.soft} whileHover={{ x: 3 }}
      onMouseEnter={() => setHoverTicker(s.sector.ticker)} onMouseLeave={() => setHoverTicker(null)}
      onClick={() => openSector(s.sector.ticker)} title={sectorLabel(s.sector)}
      className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs hover:bg-surface-3"
    >
      <span className="flex min-w-0 items-center gap-2">
        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: s.sector.color }} />
        <span className="truncate font-semibold text-ink">{s.sector.short}</span>
      </span>
      <span className="flex items-center gap-3">
        <span className="tabular text-ink-2" title="Relative volume vs 20-day average">{fmtX(s.rvol[asOf])}</span>
        <span className="tabular w-12 text-right text-ink-3" title="Activity Score: how busy trading is, either way">
          Act {Number.isFinite(s.activity[asOf]) ? s.activity[asOf].toFixed(0) : "n/a"}
        </span>
        {/* colored by the score itself: on a broad selloff even the top three can lean out */}
        <span className={`tabular w-8 text-right font-semibold ${s.direction[asOf] >= 50 ? "text-pos" : "text-neg"}`} title="Direction Score">
          {Number.isFinite(s.direction[asOf]) ? s.direction[asOf].toFixed(0) : "n/a"}
        </span>
      </span>
    </motion.button>
  );

  const card = "rounded-2xl border border-line bg-surface/85 p-4";

  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
      <motion.div variants={fadeUp} initial="hidden" animate="show" custom={0} className={card}>
        <div className="mb-1 flex items-center gap-2 text-[11px] font-medium uppercase tracking-wider text-ink-3">
          <Icon name="shuffle" size={13} /> Regime
        </div>
        <div className="text-2xl font-semibold tracking-tight text-ink">{regime}</div>
        <p className="mt-1 text-xs text-ink-2">Cyclical vs defensive Direction, 5-session average</p>
        <div className="relative mt-4 h-2 rounded-full" style={{ background: "linear-gradient(90deg,#2a9fc9,#262b34 50%,#e76624)" }}>
          <motion.div initial={false} animate={{ left: `${50 + t * 50}%` }} transition={spring.gentle}
            className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-bg bg-ink shadow-lg" />
        </div>
        <div className="mt-1.5 flex justify-between text-[10px] text-ink-3"><span>Defensive</span><span>Cyclical</span></div>
      </motion.div>

      <motion.div variants={fadeUp} initial="hidden" animate="show" custom={1} className={card}>
        <div className="mb-2 flex items-center gap-2 text-[11px] font-medium uppercase tracking-wider text-pos">
          <Icon name="arrowUp" size={13} /> Money flowing in
        </div>
        {read.top.map((s) => <Row key={s.sector.ticker} s={s} />)}
      </motion.div>

      <motion.div variants={fadeUp} initial="hidden" animate="show" custom={2} className={card}>
        <div className="mb-2 flex items-center gap-2 text-[11px] font-medium uppercase tracking-wider text-neg">
          <Icon name="arrowDown" size={13} /> Money flowing out
        </div>
        {read.bottom.map((s) => <Row key={s.sector.ticker} s={s} />)}
      </motion.div>

      <motion.div variants={fadeUp} initial="hidden" animate="show" custom={3} className={card}>
        <div className="mb-2 flex items-center gap-2 text-[11px] font-medium uppercase tracking-wider text-ink-3">
          <Icon name="history" size={13} /> Quadrant shifts, last 5 sessions
        </div>
        {read.shifts.length === 0 && <p className="px-2 py-1.5 text-xs text-ink-3">No sector changed quadrant.</p>}
        <div className="max-h-32 overflow-y-auto">
          {read.shifts.map(({ s, from, to }) => (
            <motion.button key={s.sector.ticker} whileHover={{ x: 3 }} transition={spring.snappy}
              onMouseEnter={() => setHoverTicker(s.sector.ticker)} onMouseLeave={() => setHoverTicker(null)}
              onClick={() => openSector(s.sector.ticker)} title={sectorLabel(s.sector)}
              className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-xs hover:bg-surface-3">
              <span className="w-24 truncate text-left font-semibold text-ink">{s.sector.short}</span>
              <QuadrantPill q={from} />
              <span className="text-ink-3">to</span>
              <QuadrantPill q={to} />
            </motion.button>
          ))}
        </div>
        <p className="mt-1 px-2 text-[10px] text-ink-3">SPY {fmtPct(model.bench.chg1d[asOf], 2)} on the day</p>
      </motion.div>
    </div>
  );
}
