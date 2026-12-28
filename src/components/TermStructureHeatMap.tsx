import { motion } from "motion/react";
import { useMemo, useState } from "react";
import { DIVERGING_STOPS, diverging } from "../lib/color";
import { fmtVol } from "../lib/format";
import type { Model } from "../lib/model";
import { BUCKETS, oiNotUpdated, ratio, type OptionsData } from "../lib/options";
import { bucketMedians, dayFor, TERM_METRICS, type TermMetricKey } from "../lib/optionsView";
import { sectorLabel } from "../lib/sectors";
import { FloatingTip, Panel, Segmented, TipRow, useDash, useWidth } from "./ui";

const THIN_BG = "repeating-linear-gradient(135deg, #171a21 0 4px, #12141a 4px 8px)";

/** Sector by maturity grid: where in time each sector's options positioning sits. */
export function TermStructureHeatMap({ model, data, date, index }: { model: Model; data: OptionsData; date: string; index?: number }) {
  const [metric, setMetric] = useState<TermMetricKey>("skew");
  const [wrapRef, width] = useWidth<HTMLDivElement>();
  const [tip, setTip] = useState<{ r: number; b: number; x: number; y: number } | null>(null);
  const { hoverTicker, setHoverTicker, openSector } = useDash();
  const m = TERM_METRICS[metric];
  const meds = useMemo(() => bucketMedians(model, data, date, metric), [model, data, date, metric]);

  const oiOld = useMemo(() => oiNotUpdated(data, date), [data, date]);

  const cells = useMemo(() => model.sectors.map((s) => {
    const d = dayFor(data, s.sector.ticker, date);
    return BUCKETS.map((_, b) => {
      const B = d?.buckets[b];
      if (!B) return { kind: "na" as const, v: NaN, color: diverging(NaN) };
      if (!B.expiries) return { kind: "none" as const, v: NaN, color: diverging(NaN) };
      if (B.thin) return { kind: "thin" as const, v: NaN, color: THIN_BG };
      if (metric === "oiChg" && oiOld) return { kind: "old" as const, v: NaN, color: diverging(NaN) };
      const v = m.value(B);
      return { kind: Number.isFinite(v) ? "ok" as const : "na" as const, v, color: diverging(m.intensity(v, meds[b])) };
    });
  }), [model, data, date, metric, m, meds, oiOld]);

  const ts = tip ? model.sectors[tip.r] : null;
  const tb = ts ? dayFor(data, ts.sector.ticker, date)?.buckets[tip!.b] : null;
  const onCell = (e: React.MouseEvent, r: number, b: number) => {
    const box = (wrapRef.current as HTMLDivElement).getBoundingClientRect();
    setTip({ r, b, x: e.clientX - box.left, y: e.clientY - box.top });
    setHoverTicker(model.sectors[r].sector.ticker);
  };

  return (
    <Panel index={index} emblem="ladder" title="Term Structure" tint="#7c8cff"
      subtitle={`${m.blurb}, by days to expiry${m.relative ? " · colored against the median sector in each maturity" : ""}`}
      actions={<Segmented<TermMetricKey> size="xs" value={metric} onChange={setMetric}
        options={(Object.keys(TERM_METRICS) as TermMetricKey[]).map((k) => ({ value: k, label: TERM_METRICS[k].label }))} />}>
      <div className="mb-3 flex flex-wrap items-center justify-end gap-x-4 gap-y-2 text-[11px] text-ink-2">
        <span className="flex items-center gap-1.5"><span className="h-3 w-5 rounded-sm" style={{ background: THIN_BG }} />thin: too little open interest or too few usable prices</span>
        <span className="flex items-center gap-2">
          <span className="tabular">{m.lo}</span>
          <span className="h-2 w-32 rounded-full" style={{ background: `linear-gradient(90deg, ${DIVERGING_STOPS.join(",")})` }} />
          <span className="tabular">{m.hi}</span>
        </span>
      </div>
      <div className="-mx-4 overflow-x-auto px-4 sm:-mx-5 sm:px-5">
        <div ref={wrapRef} className="relative min-w-[520px]" onMouseLeave={() => { setTip(null); setHoverTicker(null); }}>
          <div className="grid grid-cols-[120px_repeat(6,minmax(0,1fr))] gap-[3px]" role="table" aria-label={`${m.label} by sector and days to expiry`}>
            <div role="columnheader" />
            {BUCKETS.map((b) => (
              <div key={b.label} role="columnheader" className="tabular pb-1 text-center text-[11px] font-medium text-ink-3">{b.label}</div>
            ))}
            {model.sectors.map((s, r) => {
              const dim = hoverTicker != null && hoverTicker !== s.sector.ticker;
              return (
                <motion.div key={s.sector.ticker} role="row" className="contents" initial={false}>
                  <button role="rowheader" onClick={() => openSector(s.sector.ticker)} title={sectorLabel(s.sector)}
                    onMouseEnter={() => setHoverTicker(s.sector.ticker)}
                    className={`flex cursor-pointer items-center gap-2 truncate pr-2 text-left text-[12px] font-medium transition-opacity ${dim ? "opacity-40" : ""} text-ink-2 hover:text-ink`}>
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: s.sector.color }} />
                    <span className="truncate">{s.sector.short}</span>
                  </button>
                  {cells[r].map((c, b) => (
                    <motion.div key={b} role="cell" initial={{ opacity: 0 }} animate={{ opacity: dim ? 0.35 : 1 }}
                      transition={{ duration: 0.25, delay: tip || hoverTicker ? 0 : r * 0.02 + b * 0.015 }}
                      onMouseMove={(e) => onCell(e, r, b)} onClick={() => openSector(s.sector.ticker)}
                      style={{ background: c.color, boxShadow: tip?.r === r && tip?.b === b ? "inset 0 0 0 1.5px #fff" : undefined }}
                      className="tabular grid h-8 cursor-pointer place-items-center rounded-md text-[11px] font-medium text-ink">
                      {c.kind === "ok" ? m.fmt(c.v) : c.kind === "thin" ? <span className="text-ink-3">thin</span> : c.kind === "none" ? <span className="text-ink-3">no expiry</span> : c.kind === "old" ? <span className="text-ink-3">not updated</span> : <span className="text-ink-3">n/a</span>}
                    </motion.div>
                  ))}
                </motion.div>
              );
            })}
          </div>
          <FloatingTip show={!!tip} x={tip?.x ?? 0} y={(tip?.y ?? 0) + 10} containerWidth={width} width={230}>
            {ts && tip && (
              <>
                <div className="mb-1.5 flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: ts.sector.color }} />
                  <span className="font-semibold text-ink">{ts.sector.short}</span>
                  <span className="text-ink-3">{ts.sector.ticker} · {BUCKETS[tip.b].label}</span>
                </div>
                {!tb ? <div className="text-ink-3">No data for this ticker on this date.</div> : !tb.expiries ? <div className="text-ink-3">No listed expiry in this range.</div> : (
                  <>
                    {tb.thin && <div className="mb-1 text-[#e9b949]">Thin: numbers below are unreliable</div>}
                    <TipRow label="Put/call volume" value={fmtR(ratio(tb.putVol, tb.callVol))} />
                    <TipRow label="Put/call OI" value={fmtR(ratio(tb.putOi, tb.callOi))} />
                    <TipRow label="Downside skew" value={Number.isFinite(tb.rr25) ? `${tb.rr25 > 0 ? "+" : ""}${tb.rr25.toFixed(1)} pts` : "n/a"} />
                    <TipRow label="ATM IV" value={Number.isFinite(tb.atmIv) ? `${tb.atmIv.toFixed(1)}%` : "n/a"} />
                    <TipRow label="Net OI change" value={oiOld ? "not updated" : Number.isFinite(tb.oiChgPct) ? `${tb.oiChgPct > 0 ? "+" : ""}${tb.oiChgPct.toFixed(1)}%` : "n/a"} />
                    <TipRow label="Open interest" value={fmtVol(tb.callOi + tb.putOi)} />
                    <TipRow label="Volume (this session)" value={fmtVol(tb.callVol + tb.putVol)} />
                    {tb.stale > 0 && <div className="mt-1 text-[11px] text-ink-3">{tb.stale} of {tb.expiries} expiries had frozen data and were left out of IV, skew and OI change.</div>}
                    {m.relative && <TipRow label="Median sector" value={Number.isFinite(meds[tip.b]) ? m.fmt(meds[tip.b]) : "n/a"} />}
                  </>
                )}
              </>
            )}
          </FloatingTip>
        </div>
      </div>
    </Panel>
  );
}

const fmtR = (x: number) => (Number.isFinite(x) ? x.toFixed(2) : "n/a");
