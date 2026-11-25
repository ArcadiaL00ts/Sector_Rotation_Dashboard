import { motion } from "motion/react";
import { useMemo } from "react";
import { withAlpha } from "../lib/color";
import { fmtPct, fmtX } from "../lib/format";
import type { Model } from "../lib/model";
import { spring } from "../lib/motion";
import { Sparkline, useDash } from "./ui";

/** Sector chips ranked by Flow Score on the selected session. Reorders with a layout animation. */
export function PulseStrip({ model, asOf }: { model: Model; asOf: number }) {
  const { hoverTicker, setHoverTicker, openSector } = useDash();
  const ranked = useMemo(
    () => [...model.sectors].sort((a, b) => (b.flow[asOf] || 0) - (a.flow[asOf] || 0)),
    [model, asOf],
  );

  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-11">
      {ranked.map((s, rank) => {
        const c = s.sector.color;
        const ch = s.chg1d[asOf];
        const rv = s.rvol[asOf];
        const flow = s.flow[asOf];
        const dim = hoverTicker != null && hoverTicker !== s.sector.ticker;
        return (
          <motion.button
            layout key={s.sector.ticker}
            transition={spring.soft}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: dim ? 0.5 : 1, y: 0 }}
            whileHover={{ y: -5, scale: 1.035, boxShadow: `0 14px 30px -12px ${withAlpha(c, 0.55)}, inset 0 0 0 1px ${withAlpha(c, 0.55)}` }}
            whileTap={{ scale: 0.97 }}
            onHoverStart={() => setHoverTicker(s.sector.ticker)}
            onHoverEnd={() => setHoverTicker(null)}
            onClick={() => openSector(s.sector.ticker)}
            style={{ boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.07)" }}
            className="group relative cursor-pointer overflow-hidden rounded-xl bg-surface/90 p-3 text-left"
          >
            <span className="pointer-events-none absolute inset-x-0 top-0 h-0.5 opacity-70" style={{ background: c }} />
            <span className="pointer-events-none absolute -right-8 -top-8 h-20 w-20 rounded-full opacity-0 blur-2xl transition-opacity duration-300 group-hover:opacity-40"
              style={{ background: c }} />
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[13px] font-semibold text-ink">
                <span className="h-2 w-2 rounded-full" style={{ background: c }} />
                {s.sector.ticker}
              </span>
              <span className="tabular text-[10px] text-ink-3">#{rank + 1}</span>
            </div>
            <div className="truncate text-[11px] text-ink-3">{s.sector.short}</div>
            <div className="mt-2 flex items-end justify-between gap-1">
              <div>
                <div className="text-[9px] uppercase tracking-wider text-ink-3">Flow</div>
                <div className="tabular text-xl font-semibold leading-none text-ink">{Number.isFinite(flow) ? flow.toFixed(0) : "n/a"}</div>
              </div>
              <Sparkline values={s.close.slice(Math.max(0, asOf - 20), asOf + 1)} color={c} width={58} height={26} />
            </div>
            <div className="mt-2 flex items-center justify-between text-[11px]">
              <span className={`tabular font-medium ${ch >= 0 ? "text-pos" : "text-neg"}`}>{fmtPct(ch, 2)}</span>
              <span className={`tabular rounded-md px-1.5 py-0.5 ${rv >= 1.5 ? "bg-[#e9b949]/15 text-[#e9b949]" : "bg-surface-3 text-ink-2"}`}
                title="Relative volume vs 20-day average">
                {fmtX(rv)}
              </span>
            </div>
          </motion.button>
        );
      })}
    </div>
  );
}
