import { motion } from "motion/react";
import { useMemo } from "react";
import type { Model } from "../lib/model";
import { spring } from "../lib/motion";
import type { OptionsData } from "../lib/options";
import { dayFor, ivPremium } from "../lib/optionsView";
import { Panel, useDash } from "./ui";

const signed = (x: number) => (Number.isFinite(x) ? `${x > 0 ? "+" : ""}${x.toFixed(1)}` : "n/a");

/** 30-day implied vol minus 20-day realised vol per sector, sorted. */
export function OptionsPremium({ model, data, asOf, index }: { model: Model; data: OptionsData; asOf: number; index?: number }) {
  const { hoverTicker, setHoverTicker, openSector } = useDash();
  const date = model.dates[asOf];
  const bars = useMemo(() => model.sectors.map((s) => {
    const d = dayFor(data, s.sector.ticker, date);
    return { s, iv: d?.iv30 ?? NaN, rv: s.rv20[asOf], v: ivPremium(d, s, asOf) };
  }).sort((a, b) => (Number.isFinite(b.v) ? b.v : -Infinity) - (Number.isFinite(a.v) ? a.v : -Infinity)), [model, data, date, asOf]);
  const max = Math.max(5, ...bars.map((b) => (Number.isFinite(b.v) ? Math.abs(b.v) : 0)));

  return (
    <Panel index={index} emblem="premium" title="Options Premium" tint="#e9b949"
      subtitle="30-day implied volatility minus 20-day realised volatility, in vol points">
      <div className="mb-2 flex justify-between text-[11px] text-ink-3">
        <span>Options cheaper than recent moves</span>
        <span>Options pricing bigger moves</span>
      </div>
      <div className="flex flex-col gap-1">
        {bars.map(({ s, iv, rv, v }) => {
          const ok = Number.isFinite(v);
          const w = ok ? (Math.abs(v) / max) * 50 : 0;
          const pos = v >= 0;
          const active = hoverTicker === s.sector.ticker;
          return (
            <motion.button layout transition={spring.soft} key={s.sector.ticker} whileHover={{ x: 2 }}
              onMouseEnter={() => setHoverTicker(s.sector.ticker)} onMouseLeave={() => setHoverTicker(null)}
              onClick={() => openSector(s.sector.ticker)}
              title={`${s.sector.name} (${s.sector.ticker}): 30D implied ${Number.isFinite(iv) ? iv.toFixed(1) + "%" : "n/a"}, 20D realised ${Number.isFinite(rv) ? rv.toFixed(1) + "%" : "n/a"}`}
              aria-label={`${s.sector.name}: implied minus realised volatility ${signed(v)} points`}
              className={`grid cursor-pointer grid-cols-[104px_1fr_44px] items-center gap-2 rounded-md px-1 py-[3px] text-[12px] transition-colors ${active ? "bg-surface-3" : ""}`}>
              <span className="flex min-w-0 items-center gap-1.5 text-left font-medium text-ink-2">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: s.sector.color }} />
                <span className="truncate">{s.sector.short}</span>
              </span>
              <span className="relative h-4">
                <span className="absolute left-1/2 top-0 h-full w-px bg-line-2" />
                {ok && (
                  <motion.span initial={false} animate={{ width: `${w}%`, left: pos ? "50%" : `${50 - w}%` }} transition={spring.soft}
                    className="absolute top-0.5 h-3 rounded-[3px]" style={{ background: pos ? "#e9b949" : "#5b9dff", opacity: active ? 1 : 0.8 }} />
                )}
              </span>
              <span className={`tabular text-right ${ok ? "text-ink" : "text-ink-3"}`}>{signed(v)}</span>
            </motion.button>
          );
        })}
      </div>
      <p className="mt-3 text-[11px] leading-relaxed text-ink-3">
        Amber: options imply larger moves than the sector just delivered (protection is expensive, or an event is priced in).
        Blue: options are cheap against recent moves. Hover a row for both volatilities.
      </p>
    </Panel>
  );
}
