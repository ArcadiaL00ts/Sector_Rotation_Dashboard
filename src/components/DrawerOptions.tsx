import { motion } from "motion/react";
import { scaleLinear, scaleSqrt } from "d3-scale";
import { line } from "d3-shape";
import { fmtDate } from "../lib/format";
import type { SectorSeries } from "../lib/model";
import { spring } from "../lib/motion";
import { MIN_HISTORY, optionsSentiment, sessionsUpTo, totals, type OptionsData, type TermPoint } from "../lib/options";
import { dayFor, ivPremium } from "../lib/optionsView";

const signed = (x: number, d = 1) => (Number.isFinite(x) ? `${x > 0 ? "+" : ""}${x.toFixed(d)}` : "n/a");

/** Options section of the sector drawer: this ETF's ATM IV and skew across expiries on the selected date. */
export function DrawerOptions({ s, data, date, i, width }: { s: SectorSeries; data: OptionsData | null; date: string; i: number; width: number }) {
  if (!data || !data.dates.length) {
    return <p className="text-xs text-ink-3">Options data is not set up. See the Options tab for how to start collecting it.</p>;
  }
  const d = dayFor(data, s.sector.ticker, date);
  if (!d) {
    return (
      <p className="text-xs text-ink-3">
        No options snapshot for {fmtDate(date, { month: "short", day: "numeric", year: "numeric" })}
        {date < data.dates[0] ? ` (collection started ${fmtDate(data.dates[0], { month: "short", day: "numeric", year: "numeric" })}).` : "."}
      </p>
    );
  }
  const n = sessionsUpTo(data, date);
  const sent = optionsSentiment(data, s.sector.ticker, date);
  const stats = [
    { label: "30D ATM IV", value: Number.isFinite(d.iv30) ? `${d.iv30.toFixed(1)}%` : "n/a", hint: "At-the-money implied volatility, interpolated to 30 days" },
    { label: "IV - realised", value: signed(ivPremium(d, s, i)), hint: "30-day implied minus 20-day realised volatility, vol points" },
    { label: "Skew 30D", value: signed(d.rr30), hint: "25-delta put IV minus 25-delta call IV, vol points" },
    { label: "Put/call OI", value: Number.isFinite(totals(d).pcOi) ? totals(d).pcOi.toFixed(2) : "n/a", hint: "Open put contracts per open call, all expiries" },
    { label: "Sentiment", value: Number.isFinite(sent) ? sent.toFixed(0) : `${n}/${MIN_HISTORY}`, hint: Number.isFinite(sent) ? "Options Sentiment, 0 to 100, low = heavy protection vs its own history" : `Options Sentiment needs ${MIN_HISTORY} sessions of history` },
  ];
  const half = Math.max(140, (width - 16) / 2);
  return (
    <div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {stats.map((st) => (
          <div key={st.label} className="rounded-lg bg-surface-2 px-2.5 py-2" title={st.hint}>
            <div className="text-[10px] text-ink-3">{st.label}</div>
            <div className="tabular text-sm font-semibold text-ink">{st.value}</div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-4">
        <TermChart title="ATM IV by expiry, %" pts={d.term} get={(p) => p.atmIv} width={half} color={s.sector.color} fmt={(x) => x.toFixed(0)} />
        <TermChart title="Downside skew by expiry, vol pts" pts={d.term} get={(p) => p.rr25} width={half} color={s.sector.color} fmt={(x) => x.toFixed(1)} zero />
      </div>
      <p className="mt-2 text-[11px] text-ink-3">Gaps are expiries without usable quotes. Open interest is as of the prior session.</p>
    </div>
  );
}

function TermChart({ title, pts, get, width, color, fmt, zero }: {
  title: string; pts: TermPoint[]; get: (p: TermPoint) => number; width: number; color: string; fmt: (x: number) => string; zero?: boolean;
}) {
  const H = 120, L = 30, B = 18;
  const ok = pts.filter((p) => Number.isFinite(get(p)));
  const vals = ok.map(get);
  const maxDte = Math.max(30, ...pts.map((p) => p.dte));
  const x = scaleSqrt().domain([0, maxDte]).range([L, width - 8]);
  const lo = Math.min(zero ? 0 : Infinity, ...vals), hi = Math.max(zero ? 0 : -Infinity, ...vals);
  const y = scaleLinear().domain(vals.length ? [lo, hi === lo ? lo + 1 : hi] : [0, 1]).nice().range([H - B, 8]);
  const d = line<TermPoint>().x((p) => x(p.dte)).y((p) => y(get(p)))(ok) ?? "";
  const ticks = [7, 30, 90, 180, 365].filter((t) => t <= maxDte);
  return (
    <div style={{ width }}>
      <div className="mb-1 text-[11px] font-medium text-ink-2">{title}</div>
      {ok.length < 2 ? (
        <div className="grid h-[120px] place-items-center rounded-lg border border-dashed border-line-2 text-[11px] text-ink-3">Not enough usable quotes</div>
      ) : (
        <svg width={width} height={H} role="img" aria-label={`${title}: ${ok.map((p) => `${p.dte} days ${fmt(get(p))}`).join(", ")}`}>
          {y.ticks(3).map((t) => (
            <g key={t}>
              <line x1={L} x2={width - 8} y1={y(t)} y2={y(t)} stroke="#20242d" strokeDasharray={zero && t === 0 ? undefined : "2 4"} />
              <text x={L - 6} y={y(t)} dy="0.35em" textAnchor="end" className="tabular fill-ink-3 text-[10px]">{t}</text>
            </g>
          ))}
          {ticks.map((t) => <text key={t} x={x(t)} y={H - 4} textAnchor="middle" className="tabular fill-ink-3 text-[10px]">{t}D</text>)}
          <motion.path d={d} fill="none" stroke={color} strokeWidth={1.75} strokeLinejoin="round"
            initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.6 }} />
          {ok.map((p) => (
            <motion.circle key={p.exp} initial={false} animate={{ cx: x(p.dte), cy: y(get(p)) }} transition={spring.snappy}
              r={3} fill={color} stroke="#0d0f14" strokeWidth={1.5}>
              <title>{`${fmtDate(p.exp, { month: "short", day: "numeric", year: "numeric" })} (${p.dte} days): ${fmt(get(p))}`}</title>
            </motion.circle>
          ))}
        </svg>
      )}
    </div>
  );
}
