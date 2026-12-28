import { motion } from "motion/react";
import type { OptionsState } from "../hooks/useMarketData";
import { fmtDate } from "../lib/format";
import type { Model } from "../lib/model";
import { spring } from "../lib/motion";
import { MIN_HISTORY, oiNotUpdated, sessionsUpTo } from "../lib/options";
import { MaturityMigration } from "./MaturityMigration";
import { OptionsPremium } from "./OptionsPremium";
import { OptionsRead } from "./OptionsRead";
import { TermStructureHeatMap } from "./TermStructureHeatMap";
import { Icon } from "./ui";

type Props = { model: Model; options: OptionsState; asOf: number; setAsOf: (i: number | null) => void };

const card = "rounded-2xl border border-line bg-surface/85 p-5";

/** The Options tab: what kind of exposure is being built in each sector, and over what horizon. */
export function OptionsView({ model, options, asOf, setAsOf }: Props) {
  if (options.loading) {
    return (
      <div className="flex flex-col gap-5">
        {[130, 380, 320].map((h, i) => (
          <motion.div key={i} className="rounded-2xl border border-line bg-surface" style={{ height: h }}
            animate={{ opacity: [0.4, 0.8, 0.4] }} transition={{ repeat: Infinity, duration: 1.6, delay: i * 0.15 }} />
        ))}
      </div>
    );
  }

  const data = options.data;
  if (!data || data.dates.length === 0) {
    return (
      <div className={`${card} max-w-3xl`}>
        <h2 className="text-[15px] font-semibold text-ink">No options data yet</h2>
        <p className="mt-2 text-[13px] leading-relaxed text-ink-2">
          Option chains have no free history, so this tab builds its own: one snapshot per session, collected after the close
          into a separate data folder. Your history starts the day you start collecting. To try it now, run{" "}
          <code className="text-ink">npm run fetch:options</code> after 16:15 New York time on a trading day, then press Refresh data.
        </p>
        <p className="mt-2 text-[13px] leading-relaxed text-ink-2">
          To collect automatically, use Windows Task Scheduler or a private GitHub repository with the ready-made workflow. Both are
          explained step by step in the{" "}
          <a href="https://github.com/ArcadiaL00ts/Sector_Rotation_Dashboard#options-data" target="_blank" rel="noreferrer"
            className="text-ink underline decoration-ink-3 underline-offset-2 hover:decoration-ink">README, under Options data</a>.
        </p>
        {options.error && <p className="mt-2 text-[12px] text-ink-3">Details: options.json could not be loaded ({options.error}).</p>}
        <p className="mt-2 text-[12px] text-ink-3">The rest of the dashboard works without it.</p>
      </div>
    );
  }

  const date = model.dates[asOf];
  const n = sessionsUpTo(data, date);
  const first = data.dates[0];
  const lastSnap = data.dates[data.dates.length - 1];
  const has = data.dates.includes(date);
  const failed = data.failures[date] ?? [];
  // the latest snapshot that also has price data, to jump to
  const jumpTo = [...data.dates].reverse().map((d) => model.dates.indexOf(d)).find((k) => k >= 0) ?? -1;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="flex items-center gap-2 rounded-xl border border-line bg-surface-2 px-3 py-1.5 text-ink-2">
          <Icon name="history" size={13} />
          <span className="tabular">Collecting since {fmtDate(first, { month: "short", day: "numeric", year: "numeric" })} · {data.dates.length} session{data.dates.length === 1 ? "" : "s"}</span>
        </span>
        {n < MIN_HISTORY && (
          <span className="flex items-center gap-2 rounded-xl border border-line bg-surface-2 px-3 py-1.5 text-ink-2">
            Building history: {n} of {MIN_HISTORY} sessions
            <span className="relative h-1.5 w-20 overflow-hidden rounded-full bg-surface-3">
              <motion.span initial={{ width: 0 }} animate={{ width: `${(n / MIN_HISTORY) * 100}%` }} transition={spring.gentle}
                className="absolute inset-y-0 left-0 rounded-full bg-accent" />
            </span>
          </span>
        )}
        {has && failed.length > 0 && (
          <span className="rounded-xl border border-[#e9b949]/40 bg-[#e9b949]/10 px-3 py-1.5 text-[#e9b949]">
            Missing on this date: {failed.join(", ")}
          </span>
        )}
        <span className="text-ink-3">Open interest is as of the prior session. Buy or sell direction is not observable.</span>
        {oiNotUpdated(data, date) && (
          <span className="text-[#e9b949]">Yahoo had not updated open interest when this snapshot was taken, so OI change is unknown and put/call OI is one update old.</span>
        )}
      </div>

      {!has ? (
        <div className={`${card} max-w-3xl`}>
          <h2 className="text-[15px] font-semibold text-ink">No options snapshot for {fmtDate(date, { weekday: "short", month: "short", day: "numeric", year: "numeric" })}</h2>
          <p className="mt-2 text-[13px] leading-relaxed text-ink-2">
            {date < first
              ? `Collection started on ${fmtDate(first, { month: "short", day: "numeric", year: "numeric" })}, and option chains have no free history before that.`
              : `The collector did not save a snapshot for this session. The latest one is ${fmtDate(lastSnap, { month: "short", day: "numeric" })}.`}
          </p>
          {jumpTo >= 0 && (
            <motion.button whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }} transition={spring.snappy}
              onClick={() => setAsOf(jumpTo === model.dates.length - 1 ? null : jumpTo)}
              className="mt-3 cursor-pointer rounded-lg border border-line-2 bg-surface-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-3">
              Go to the latest snapshot ({fmtDate(model.dates[jumpTo])})
            </motion.button>
          )}
          {jumpTo < 0 && <p className="mt-2 text-[12px] text-ink-3">Press Refresh data to load prices for {fmtDate(lastSnap)}.</p>}
        </div>
      ) : (
        <>
          <OptionsRead model={model} data={data} asOf={asOf} />
          <TermStructureHeatMap index={1} model={model} data={data} date={date} />
          <div className="grid gap-5 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <OptionsPremium index={2} model={model} data={data} asOf={asOf} />
            <MaturityMigration index={3} model={model} data={data} date={date} />
          </div>
        </>
      )}

      <footer className="pt-2 text-center text-[11px] text-ink-3">
        Option chains from Yahoo Finance, one snapshot per session. Implied volatility is solved from the bid/ask mid with Black-Scholes, an
        approximation for American-style ETF options. Who bought or sold, and whether a trade opened or closed a position, is not observable
        from free data. Not investment advice.
      </footer>
    </div>
  );
}
