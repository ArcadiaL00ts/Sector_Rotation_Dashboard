import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { CapitalMovements } from "./components/CapitalMovements";
import { FlowHeatMap } from "./components/FlowHeatMap";
import { PulseStrip } from "./components/PulseStrip";
import { RotationMatrix } from "./components/RotationMatrix";
import { RotationRead } from "./components/RotationRead";
import { SectorDrawer } from "./components/SectorDrawer";
import { SectorTable } from "./components/SectorTable";
import { DashContext, Icon, Segmented } from "./components/ui";
import { SectorWheel } from "./components/emblems";
import { useMarketData } from "./hooks/useMarketData";
import { fmtDate } from "./lib/format";
import { TIMEFRAMES, type MetricKey, type Timeframe } from "./lib/model";
import { spring } from "./lib/motion";
import { Methodology } from "./components/Methodology";
import { OptionsView } from "./components/OptionsView";

type View = "dashboard" | "options" | "methodology";
const VIEWS: View[] = ["dashboard", "options", "methodology"];
const viewFromHash = (): View => (VIEWS.find((v) => v !== "dashboard" && location.hash === `#${v}`) ?? "dashboard");

export default function App() {
  const { model, themes, themesLoaded, options, error, refreshing, refresh } = useMarketData();
  const [tf, setTf] = useState<Timeframe>("6M");
  const [metric, setMetric] = useState<MetricKey>("rvol");
  const [asOfRaw, setAsOf] = useState<number | null>(null);
  const [hoverTicker, setHoverTicker] = useState<string | null>(null);
  const [drawer, setDrawer] = useState<string | null>(null);
  const [brandHover, setBrandHover] = useState(false);
  const [view, setView] = useState<View>(viewFromHash);

  const changeView = (v: View) => {
    setView(v);
    history.replaceState(null, "", v === "dashboard" ? " " : `#${v}`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const last = model ? model.dates.length - 1 : 0;
  const end = last;
  const start = Math.max(0, end - TIMEFRAMES[tf] + 1);
  const asOf = asOfRaw == null ? last : Math.min(last, Math.max(start, asOfRaw));
  const isLatest = asOf === last;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawer(null);
      const tag = (e.target as HTMLElement)?.tagName;
      if (!model || drawer || view === "methodology" || tag === "INPUT" || tag === "SELECT") return;
      if (e.key === "ArrowLeft") setAsOf(Math.max(start, asOf - 1));
      if (e.key === "ArrowRight") setAsOf(Math.min(last, asOf + 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [model, drawer, view, asOf, start, last]);

  const ctx = useMemo(() => ({ hoverTicker, setHoverTicker, openSector: setDrawer }), [hoverTicker]);
  const stale = model ? (Date.now() - new Date(model.dates[last] + "T21:00:00Z").getTime()) / 864e5 > 4 : false;

  return (
    <MotionConfig reducedMotion="user">
      <DashContext.Provider value={ctx}>
        <div className="mx-auto max-w-[1600px] px-4 pb-16 sm:px-6 lg:px-8">
          {/* header */}
          <header className="flex flex-wrap items-end justify-between gap-4 py-6 sm:py-8">
            <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={spring.gentle}>
              <div className="flex items-center gap-3">
                <motion.div onHoverStart={() => setBrandHover(true)} onHoverEnd={() => setBrandHover(false)}
                  className="grid h-11 w-11 place-items-center">
                  <SectorWheel active={brandHover} size={42} />
                </motion.div>
                <div>
                  <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-[28px]">Sector Rotation Monitor</h1>
                  <p className="text-sm text-ink-2">Volume, momentum and options positioning across the 11 GICS sectors, via SPDR sector ETFs</p>
                </div>
              </div>
            </motion.div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Segmented<View> value={view} onChange={changeView}
                options={[{ value: "dashboard", label: "Dashboard" }, { value: "options", label: "Options" }, { value: "methodology", label: "Methodology" }]} />
              <AnimatePresence mode="popLayout">
                {model && view !== "methodology" && (
                  <motion.div layout key={isLatest ? "latest" : "past"}
                    initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}
                    transition={spring.snappy}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs ${isLatest ? "border-line bg-surface-2 text-ink-2" : "border-[#e9b949]/40 bg-[#e9b949]/10 text-[#e9b949]"}`}>
                    <span className="tabular">
                      {isLatest ? "Latest session" : "Viewing"} {fmtDate(model.dates[asOf], { weekday: "short", month: "short", day: "numeric" })}
                    </span>
                    {!isLatest && (
                      <button onClick={() => setAsOf(null)} className="cursor-pointer rounded-md bg-[#e9b949]/20 px-1.5 py-0.5 font-medium hover:bg-[#e9b949]/30">
                        Back to latest
                      </button>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
              {view === "dashboard" && (
                <Segmented<Timeframe> value={tf} onChange={setTf}
                  options={(Object.keys(TIMEFRAMES) as Timeframe[]).map((k) => ({ value: k, label: k }))} />
              )}
              <motion.button
                whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.94 }} transition={spring.snappy}
                onClick={refresh} disabled={refreshing}
                className="group flex cursor-pointer items-center gap-2 rounded-xl border border-line-2 bg-surface-2 px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-3 disabled:cursor-wait disabled:opacity-70">
                <motion.span animate={refreshing ? { rotate: 360 } : { rotate: 0 }}
                  transition={refreshing ? { repeat: Infinity, duration: 0.9, ease: "linear" } : spring.snappy}
                  className="transition-transform group-hover:rotate-45">
                  <Icon name="refresh" size={14} />
                </motion.span>
                {refreshing ? "Refreshing" : "Refresh data"}
              </motion.button>
            </div>
          </header>

          <AnimatePresence>
            {(error || stale) && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
                className="mb-4 overflow-hidden">
                <div className={`rounded-xl border px-4 py-3 text-sm ${error ? "border-neg/40 bg-neg/10 text-neg" : "border-[#e9b949]/40 bg-[#e9b949]/10 text-[#e9b949]"}`}>
                  {error ?? `Data last updated ${model && fmtDate(model.dates[last])}. Hit Refresh data to pull the latest sessions.`}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence mode="wait">
          {view === "methodology" ? (
            <motion.div key="methodology" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={spring.soft}>
              <Methodology />
            </motion.div>
          ) : view === "options" ? (
            <motion.div key="options" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={spring.soft}>
              {!model && !error && <Skeleton />}
              {model && <OptionsView model={model} options={options} asOf={asOf} setAsOf={setAsOf} />}
            </motion.div>
          ) : (
          <motion.div key="dashboard" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={spring.soft}>
          {!model && !error && <Skeleton />}

          {model && (
            <div className="flex flex-col gap-5">
              <RotationRead model={model} asOf={asOf} />
              <PulseStrip model={model} asOf={asOf} />
              <FlowHeatMap index={1} model={model} start={start} end={end} asOf={asOf} setAsOf={setAsOf} metric={metric} setMetric={setMetric} />
              <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
                <RotationMatrix index={2} model={model} start={start} end={end} asOf={asOf} setAsOf={setAsOf} />
                <CapitalMovements index={3} model={model} start={start} end={end} asOf={asOf} />
              </div>
              <SectorTable index={4} model={model} start={start} asOf={asOf} />
              <footer className="pt-2 text-center text-[11px] text-ink-3">
                Data from Yahoo Finance, fetched {new Date(model.fetchedAt).toLocaleString()}. Arrow keys step through sessions. Click a sector for its themes and options.{" "}
                <button onClick={() => changeView("methodology")} className="cursor-pointer text-ink-2 underline decoration-line-2 underline-offset-2 hover:text-ink">
                  How each metric is calculated
                </button>
                . Not investment advice.
              </footer>
            </div>
          )}
          </motion.div>
          )}
          </AnimatePresence>
        </div>

        {model && (
          <SectorDrawer model={model} ticker={drawer} start={start} end={asOf} asOf={asOf} onClose={() => setDrawer(null)}
            themes={themes} themesLoaded={themesLoaded} options={options.data} />
        )}
      </DashContext.Provider>
    </MotionConfig>
  );
}

function Skeleton() {
  return (
    <div className="flex flex-col gap-5">
      {[120, 110, 340, 420].map((h, i) => (
        <motion.div key={i} className="rounded-2xl border border-line bg-surface"
          style={{ height: h }} animate={{ opacity: [0.4, 0.8, 0.4] }} transition={{ repeat: Infinity, duration: 1.6, delay: i * 0.15 }} />
      ))}
    </div>
  );
}
