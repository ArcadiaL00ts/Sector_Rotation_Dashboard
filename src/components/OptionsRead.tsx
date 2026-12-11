import { motion } from "motion/react";
import { useMemo } from "react";
import type { Model, SectorSeries } from "../lib/model";
import { fadeUp, spring } from "../lib/motion";
import { MIN_HISTORY, optionsSentiment, sessionsUpTo, totals, type OptionsData } from "../lib/options";
import { dayFor, ivPremium, median } from "../lib/optionsView";
import { sectorLabel } from "../lib/sectors";
import { Icon, useDash } from "./ui";

type Item = { s: SectorSeries; v: number };
const signed = (x: number, d = 1) => (Number.isFinite(x) ? `${x > 0 ? "+" : ""}${x.toFixed(d)}` : "n/a");

/** Plain-language read of the biggest options outliers on the selected session. */
export function OptionsRead({ model, data, asOf }: { model: Model; data: OptionsData; asOf: number }) {
  const { setHoverTicker, openSector } = useDash();
  const date = model.dates[asOf];
  const n = sessionsUpTo(data, date);

  const read = useMemo(() => {
    const rank = (get: (s: SectorSeries) => number) =>
      model.sectors.map((s) => ({ s, v: get(s) })).filter((x) => Number.isFinite(x.v)).sort((a, b) => b.v - a.v);
    const skew = rank((s) => dayFor(data, s.sector.ticker, date)?.rr30 ?? NaN);
    const prem = rank((s) => ivPremium(dayFor(data, s.sector.ticker, date), s, asOf));
    const pc = rank((s) => { const d = dayFor(data, s.sector.ticker, date); return d ? totals(d).pcOi : NaN; });
    const sent = rank((s) => optionsSentiment(data, s.sector.ticker, date)).reverse(); // lowest (most hedged) first
    return { skew, prem, pc, sent, skewMed: median(skew.map((x) => x.v)), pcMed: median(pc.map((x) => x.v)) };
  }, [model, data, date, asOf]);

  const name = (x?: Item) => x?.s.sector.short ?? "n/a";
  const lines = [
    read.skew.length >= 2 &&
      `Downside protection is priciest in ${name(read.skew[0])} (skew ${signed(read.skew[0].v)} pts, 30-day) and cheapest in ${name(read.skew[read.skew.length - 1])} (${signed(read.skew[read.skew.length - 1].v)}). The median sector is ${signed(read.skewMed)}.`,
    read.prem.length >= 2 &&
      `Options price bigger moves than the last 20 sessions delivered most in ${name(read.prem[0])} (${signed(read.prem[0].v)} vol pts), and least in ${name(read.prem[read.prem.length - 1])} (${signed(read.prem[read.prem.length - 1].v)}).`,
    read.pc.length >= 1 &&
      `${name(read.pc[0])} carries the most puts per call in open interest (${read.pc[0].v.toFixed(2)} vs a median of ${read.pcMed.toFixed(2)}).`,
  ].filter(Boolean) as string[];

  const Row = ({ s, value }: { s: SectorSeries; value: string }) => (
    <motion.button layout transition={spring.soft} whileHover={{ x: 3 }}
      onMouseEnter={() => setHoverTicker(s.sector.ticker)} onMouseLeave={() => setHoverTicker(null)}
      onClick={() => openSector(s.sector.ticker)} title={sectorLabel(s.sector)}
      className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs hover:bg-surface-3">
      <span className="flex min-w-0 items-center gap-2">
        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: s.sector.color }} />
        <span className="truncate font-semibold text-ink">{s.sector.short}</span>
      </span>
      <span className="tabular font-semibold text-ink">{value}</span>
    </motion.button>
  );

  const card = "rounded-2xl border border-line bg-surface/85 p-4";
  const head = "mb-2 flex items-center gap-2 text-[11px] font-medium uppercase tracking-wider";

  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[1.4fr_1fr_1fr_1fr]">
      <motion.div variants={fadeUp} initial="hidden" animate="show" custom={0} className={card}>
        <div className={`${head} text-ink-3`}><Icon name="compass" size={13} /> Options read</div>
        {lines.length ? (
          <ul className="space-y-1.5 text-[13px] leading-relaxed text-ink-2">
            {lines.map((l) => <li key={l}>{l}</li>)}
          </ul>
        ) : <p className="text-xs text-ink-3">Not enough liquid quotes on this date for a read.</p>}
      </motion.div>

      <motion.div variants={fadeUp} initial="hidden" animate="show" custom={1} className={card}>
        <div className={`${head} text-neg`}><Icon name="arrowDown" size={13} /> Priciest downside protection</div>
        {read.skew.slice(0, 3).map((x) => <Row key={x.s.sector.ticker} s={x.s} value={`${signed(x.v)} pts`} />)}
        <p className="mt-1 px-2 text-[10px] text-ink-3">25-delta put IV minus call IV, 30-day</p>
      </motion.div>

      <motion.div variants={fadeUp} initial="hidden" animate="show" custom={2} className={card}>
        <div className={`${head} text-[#e9b949]`}><Icon name="spark" size={13} /> Options vs realised moves</div>
        {read.prem.slice(0, 3).map((x) => <Row key={x.s.sector.ticker} s={x.s} value={`${signed(x.v)} pts`} />)}
        <p className="mt-1 px-2 text-[10px] text-ink-3">30-day implied minus 20-day realised volatility</p>
      </motion.div>

      <motion.div variants={fadeUp} initial="hidden" animate="show" custom={3} className={card}>
        <div className={`${head} text-ink-3`}><Icon name="pulse" size={13} /> Options Sentiment</div>
        {n >= MIN_HISTORY && read.sent.length ? (
          <>
            {read.sent.slice(0, 3).map((x) => <Row key={x.s.sector.ticker} s={x.s} value={x.v.toFixed(0)} />)}
            <p className="mt-1 px-2 text-[10px] text-ink-3">Most hedged vs their own history (0 to 100, low = heavy protection)</p>
          </>
        ) : (
          <div className="px-2">
            <div className="tabular text-2xl font-semibold text-ink">{n} <span className="text-sm font-normal text-ink-3">of {MIN_HISTORY}</span></div>
            <p className="mt-1 text-xs text-ink-2">Building history. The score compares skew and put/call open interest with each sector's own past, so it needs {MIN_HISTORY} sessions.</p>
          </div>
        )}
      </motion.div>
    </div>
  );
}
