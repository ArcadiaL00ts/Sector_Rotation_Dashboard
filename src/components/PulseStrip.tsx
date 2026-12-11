import { motion } from "motion/react";
import { useMemo, type CSSProperties } from "react";
import { withAlpha } from "../lib/color";
import { fmtPct, fmtX } from "../lib/format";
import type { Model } from "../lib/model";
import { spring } from "../lib/motion";
import { sectorLabel } from "../lib/sectors";
import { Sparkline, useDash } from "./ui";

/** Moves the tile's cursor glow without a React render. */
export const trackCursor = (e: React.MouseEvent<HTMLElement>) => {
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
  e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
};

export const tileVars = (c: string) =>
  ({ "--c-grid": withAlpha(c, 0.16), "--c-glow": withAlpha(c, 0.24), "--c-edge": withAlpha(c, 0.6) }) as CSSProperties;

const score = (x: number) => (Number.isFinite(x) ? x.toFixed(0) : "n/a");

/** Sector tiles ranked by Direction Score on the selected session, Activity shown beside it. Reorders with a layout animation. */
export function PulseStrip({ model, asOf }: { model: Model; asOf: number }) {
  const { hoverTicker, setHoverTicker, openSector } = useDash();
  const ranked = useMemo(
    () => [...model.sectors].sort((a, b) => (b.direction[asOf] || 0) - (a.direction[asOf] || 0)),
    [model, asOf],
  );

  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-11">
      {ranked.map((s, rank) => {
        const c = s.sector.color;
        const ch = s.chg1d[asOf];
        const rv = s.rvol[asOf];
        const dir = s.direction[asOf];
        const act = s.activity[asOf];
        const dim = hoverTicker != null && hoverTicker !== s.sector.ticker;
        return (
          <motion.button
            layout key={s.sector.ticker}
            transition={spring.soft}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: dim ? 0.5 : 1, y: 0 }}
            whileHover={{ y: -3 }}
            whileTap={{ scale: 0.97 }}
            onHoverStart={() => setHoverTicker(s.sector.ticker)}
            onHoverEnd={() => setHoverTicker(null)}
            onFocus={() => setHoverTicker(s.sector.ticker)}
            onBlur={() => setHoverTicker(null)}
            onMouseMove={trackCursor}
            onClick={() => openSector(s.sector.ticker)}
            title={`${sectorLabel(s.sector)}: Direction ${score(dir)}, Activity ${score(act)}`}
            style={tileVars(c)}
            className="tile cursor-pointer rounded-xl p-3 text-left"
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="flex min-w-0 items-center gap-1.5 text-[13px] font-semibold text-ink">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: c }} />
                <span className="truncate">{s.sector.short}</span>
              </span>
              <span className="tabular shrink-0 text-[10px] text-ink-3">#{rank + 1}</span>
            </div>
            <div className="mt-2.5 flex items-end justify-between gap-1">
              <div>
                <div className="text-[10px] text-ink-3">Direction</div>
                <div className={`tabular text-xl font-semibold leading-none ${dir >= 50 ? "text-pos" : "text-neg"}`}>{score(dir)}</div>
                <div className="tabular mt-1 text-[10px] text-ink-3" title="Activity Score: how busy trading is, either way">Activity {score(act)}</div>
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
