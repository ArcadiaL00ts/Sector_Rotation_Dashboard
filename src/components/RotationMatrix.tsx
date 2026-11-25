import { motion } from "motion/react";
import { scaleLinear } from "d3-scale";
import { useEffect, useMemo, useRef, useState } from "react";
import { fmtDate, fmtNum } from "../lib/format";
import type { Model } from "../lib/model";
import { spring } from "../lib/motion";
import { FloatingTip, Icon, Panel, QUAD_COLORS, QuadrantPill, Segmented, TipRow, useDash, useWidth } from "./ui";

const TRAILS = { "5": 5, "10": 10, "20": 20 } as const;
type Trail = keyof typeof TRAILS;
const PAD = { l: 40, r: 16, t: 16, b: 34 };

type Props = { model: Model; start: number; end: number; asOf: number; setAsOf: (i: number) => void; index?: number };

export function RotationMatrix({ model, start, end, asOf, setAsOf, index }: Props) {
  const [wrapRef, width] = useWidth<HTMLDivElement>();
  const { hoverTicker, setHoverTicker, openSector } = useDash();
  const [trail, setTrail] = useState<Trail>("10");
  const [playing, setPlaying] = useState(false);
  const [tip, setTip] = useState<{ k: number; x: number; y: number } | null>(null);
  const len = TRAILS[trail];
  const height = Math.min(460, Math.max(320, width * 0.78));

  // first index with valid RRG values for everyone
  const firstValid = useMemo(() => {
    for (let i = 0; i < model.dates.length; i++) {
      if (model.sectors.every((s) => Number.isFinite(s.rsRatio[i]) && Number.isFinite(s.rsMom[i]))) return i;
    }
    return model.dates.length - 1;
  }, [model]);
  const lo = Math.max(start, firstValid);

  // stable axis domain over the visible window, symmetric around 100
  const ext = useMemo(() => {
    let mx = 2, my = 2;
    for (const s of model.sectors) {
      for (let i = lo; i <= end; i++) {
        if (Number.isFinite(s.rsRatio[i])) mx = Math.max(mx, Math.abs(s.rsRatio[i] - 100));
        if (Number.isFinite(s.rsMom[i])) my = Math.max(my, Math.abs(s.rsMom[i] - 100));
      }
    }
    return { x: mx * 1.08, y: my * 1.08 };
  }, [model, lo, end]);

  const x = scaleLinear().domain([100 - ext.x, 100 + ext.x]).range([PAD.l, width - PAD.r]);
  const y = scaleLinear().domain([100 - ext.y, 100 + ext.y]).range([height - PAD.b, PAD.t]);
  const cx = x(100), cy = y(100);

  // playback
  const playRef = useRef<number | null>(null);
  useEffect(() => {
    if (!playing) return;
    let i = asOf >= end ? lo + len : asOf;
    setAsOf(i);
    playRef.current = window.setInterval(() => {
      i += 1;
      if (i > end) {
        setPlaying(false);
        return;
      }
      setAsOf(i);
    }, 160);
    return () => { if (playRef.current) clearInterval(playRef.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);

  const ts = tip ? model.sectors[tip.k] : null;
  const from = Math.max(lo, asOf - len + 1);

  return (
    <Panel
      index={index} emblem="orbit" title="Rotation Matrix (Time lapse)" tint="#5b9dff"
      subtitle={`Relative strength and momentum vs SPY · ${len}-session trail`}
      actions={<Segmented<Trail> size="xs" value={trail} onChange={setTrail}
        options={Object.keys(TRAILS).map((k) => ({ value: k as Trail, label: `${k}D` }))} />}
    >
      <div className="mb-3 flex items-center gap-3">
        <motion.button
          whileHover={{ scale: 1.06 }} whileTap={{ scale: 0.92 }} transition={spring.snappy}
          onClick={() => setPlaying((p) => !p)}
          className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-line-2 bg-surface-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-3"
        >
          <Icon name={playing ? "pause" : "play"} size={13} />
          {playing ? "Pause" : "Play"}
        </motion.button>
        <input
          type="range" min={lo + len - 1} max={end} value={Math.max(asOf, lo + len - 1)}
          onChange={(e) => { setPlaying(false); setAsOf(+e.target.value); }}
          className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-surface-3 accent-[#5b9dff]"
          aria-label="Rotation map date"
        />
        <span className="tabular w-16 text-right text-xs text-ink-2">{fmtDate(model.dates[asOf])}</span>
      </div>

      <div ref={wrapRef} className="relative w-full" onMouseLeave={() => { setTip(null); setHoverTicker(null); }}>
        {width > 0 && (
          <svg width={width} height={height} className="block select-none">
            {/* quadrants */}
            {([
              ["Improving", PAD.l, PAD.t, cx - PAD.l, cy - PAD.t, "start", PAD.l + 10, PAD.t + 18],
              ["Leading", cx, PAD.t, width - PAD.r - cx, cy - PAD.t, "end", width - PAD.r - 10, PAD.t + 18],
              ["Lagging", PAD.l, cy, cx - PAD.l, height - PAD.b - cy, "start", PAD.l + 10, height - PAD.b - 10],
              ["Weakening", cx, cy, width - PAD.r - cx, height - PAD.b - cy, "end", width - PAD.r - 10, height - PAD.b - 10],
            ] as const).map(([q, qx, qy, qw, qh, anchor, tx, ty]) => (
              <g key={q}>
                <rect x={qx} y={qy} width={Math.max(0, qw)} height={Math.max(0, qh)} fill={QUAD_COLORS[q]} fillOpacity={0.045} />
                <text x={tx} y={ty} textAnchor={anchor} fill={QUAD_COLORS[q]} fillOpacity={0.85}
                  className="text-[11px] font-semibold uppercase tracking-[0.14em]">{q}</text>
              </g>
            ))}
            <line x1={cx} x2={cx} y1={PAD.t} y2={height - PAD.b} stroke="#3a404c" strokeDasharray="3 4" />
            <line x1={PAD.l} x2={width - PAD.r} y1={cy} y2={cy} stroke="#3a404c" strokeDasharray="3 4" />
            {x.ticks(6).map((t) => (
              <text key={`x${t}`} x={x(t)} y={height - PAD.b + 16} textAnchor="middle" className="tabular fill-ink-3 text-[10px]">{t}</text>
            ))}
            {y.ticks(6).map((t) => (
              <text key={`y${t}`} x={PAD.l - 8} y={y(t)} dy="0.35em" textAnchor="end" className="tabular fill-ink-3 text-[10px]">{t}</text>
            ))}
            <text x={width - PAD.r} y={height - 4} textAnchor="end" className="fill-ink-3 text-[10px]">RS-Ratio (trend vs SPY)</text>
            <text x={PAD.l + 4} y={height / 2 - 6} className="fill-ink-3 text-[10px]">RS-Momentum</text>

            {/* trails + dots */}
            {model.sectors.map((s, k) => {
              const active = hoverTicker === s.sector.ticker;
              const dim = hoverTicker != null && !active;
              const pts: [number, number][] = [];
              for (let i = from; i <= asOf; i++) {
                if (Number.isFinite(s.rsRatio[i]) && Number.isFinite(s.rsMom[i])) pts.push([x(s.rsRatio[i]), y(s.rsMom[i])]);
              }
              if (!pts.length) return null;
              const [hx, hy] = pts[pts.length - 1];
              return (
                <motion.g key={s.sector.ticker} initial={{ opacity: 0 }}
                  animate={{ opacity: dim ? 0.14 : 1 }} transition={{ duration: 0.2 }}>
                  {pts.slice(1).map((p, j) => (
                    <motion.line key={j} initial={false}
                      animate={{ x1: pts[j][0], y1: pts[j][1], x2: p[0], y2: p[1] }}
                      transition={spring.soft}
                      stroke={s.sector.color} strokeWidth={active ? 2.5 : 1.75} strokeLinecap="round"
                      strokeOpacity={0.15 + (0.75 * (j + 1)) / pts.length} />
                  ))}
                  {pts.slice(0, -1).map((p, j) => (
                    <motion.circle key={`p${j}`} initial={false} animate={{ cx: p[0], cy: p[1] }} transition={spring.soft}
                      r={1.8} fill={s.sector.color} fillOpacity={0.2 + (0.6 * j) / pts.length} />
                  ))}
                  <motion.circle
                    initial={false} animate={{ cx: hx, cy: hy, r: active ? 9 : 6 }} transition={spring.soft}
                    fill={s.sector.color} stroke="#0f1115" strokeWidth={2}
                    style={{ filter: active ? `drop-shadow(0 0 10px ${s.sector.color})` : undefined }}
                  />
                  <motion.text initial={false} animate={{ x: hx + 10, y: hy - 9 }} transition={spring.soft}
                    className={`text-[11px] ${active ? "fill-ink font-semibold" : "fill-ink-2 font-medium"}`}>
                    {s.sector.ticker}
                  </motion.text>
                  {/* oversized hit target */}
                  <circle cx={hx} cy={hy} r={16} fill="transparent" className="cursor-pointer"
                    onMouseEnter={() => { setHoverTicker(s.sector.ticker); setTip({ k, x: hx, y: hy }); }}
                    onMouseLeave={() => { setHoverTicker(null); setTip(null); }}
                    onClick={() => openSector(s.sector.ticker)} />
                </motion.g>
              );
            })}
          </svg>
        )}

        <FloatingTip show={!!tip} x={tip?.x ?? 0} y={(tip?.y ?? 0) + 4} containerWidth={width} width={220}>
          {ts && (
            <>
              <div className="mb-2 flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: ts.sector.color }} />
                <span className="font-semibold text-ink">{ts.sector.ticker}</span>
                <span className="truncate text-ink-2">{ts.sector.short}</span>
              </div>
              <TipRow label="RS-Ratio" value={fmtNum(ts.rsRatio[asOf], 2)} />
              <TipRow label="RS-Momentum" value={fmtNum(ts.rsMom[asOf], 2)} />
              <div className="mt-2 flex items-center justify-between gap-2 border-t border-line pt-2">
                <QuadrantPill q={ts.quadrant[from]} />
                <span className="text-ink-3">to</span>
                <QuadrantPill q={ts.quadrant[asOf]} />
              </div>
              <div className="mt-1.5 text-[10px] text-ink-3">over the last {asOf - from + 1} sessions · click for detail</div>
            </>
          )}
        </FloatingTip>
      </div>
    </Panel>
  );
}
