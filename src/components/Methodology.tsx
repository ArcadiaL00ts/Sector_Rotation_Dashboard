import { motion } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";
import { DIVERGING_STOPS } from "../lib/color";
import { ACTIVITY_WEIGHTS, DIRECTION_WEIGHTS } from "../lib/indicators";
import { spring } from "../lib/motion";
import { BUCKETS, GATE, MIN_HISTORY, MIN_MIGRATION } from "../lib/options";
import { OPTION_THEMES, SECTORS, THEMES } from "../lib/sectors";
import { Icon, QUAD_COLORS, type IconName } from "./ui";

const pct = (w: number) => `${Math.round(w * 100)}%`;

const SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "sectors", label: "Sectors and proxies" },
  { id: "volume", label: "Volume metrics" },
  { id: "price", label: "Price metrics" },
  { id: "rotation", label: "Rotation Matrix" },
  { id: "flow", label: "Activity and Direction" },
  { id: "regime", label: "Regime" },
  { id: "themes", label: "Themes" },
  { id: "options", label: "Options" },
  { id: "caveats", label: "Caveats" },
] as const;

/* ---------- building blocks ---------- */

function Section({ id, title, kicker, children }: { id: string; title: string; kicker: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24">
      <div className="mb-4">
        <div className="text-[11px] font-medium uppercase tracking-[0.16em] text-accent">{kicker}</div>
        <h2 className="mt-1 text-xl font-semibold tracking-tight text-ink">{title}</h2>
      </div>
      {children}
    </section>
  );
}

function Formula({ children }: { children: ReactNode }) {
  return (
    <div className="my-3 overflow-x-auto rounded-lg border border-line bg-bg/60 px-3 py-2.5 font-mono text-[12px] leading-relaxed text-ink">
      {children}
    </div>
  );
}

function MetricCard({
  icon, title, tint, what, formula, read, watch, scale,
}: {
  icon: IconName; title: string; tint: string; what: ReactNode; formula: ReactNode;
  read: ReactNode[]; watch?: ReactNode; scale?: { lo: string; hi: string };
}) {
  return (
    <motion.article
      initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-40px" }}
      whileHover={{ y: -4, boxShadow: `0 18px 40px -20px ${tint}88, inset 0 0 0 1px ${tint}55` }}
      transition={spring.soft}
      style={{ boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.07)" }}
      className="group relative overflow-hidden rounded-2xl bg-surface/85 p-5"
    >
      <span className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full opacity-0 blur-3xl transition-opacity duration-300 group-hover:opacity-30"
        style={{ background: tint }} />
      <div className="mb-2 flex items-center gap-2.5">
        <motion.span whileHover={{ rotate: -10, scale: 1.1 }} transition={spring.snappy}
          className="grid h-8 w-8 place-items-center rounded-lg" style={{ background: `${tint}1f`, color: tint }}>
          <Icon name={icon} size={15} />
        </motion.span>
        <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
      </div>
      <p className="text-[13px] leading-relaxed text-ink-2">{what}</p>
      <Formula>{formula}</Formula>
      {scale && (
        <div className="mb-3 flex items-center gap-2 text-[11px] text-ink-3">
          <span className="tabular">{scale.lo}</span>
          <span className="h-1.5 flex-1 rounded-full" style={{ background: `linear-gradient(90deg, ${DIVERGING_STOPS.join(",")})` }} />
          <span className="tabular">{scale.hi}</span>
        </div>
      )}
      <div className="text-[11px] font-medium uppercase tracking-wider text-ink-3">How to read it</div>
      <ul className="mt-1.5 space-y-1 text-[13px] text-ink-2">
        {read.map((r, i) => (
          <li key={i} className="flex gap-2"><span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-ink-3" />{r}</li>
        ))}
      </ul>
      {watch && (
        <div className="mt-3 rounded-lg border border-[#e9b949]/25 bg-[#e9b949]/[0.06] px-3 py-2 text-[12px] leading-relaxed text-[#e9cf8a]">
          <span className="font-semibold">Watch out: </span>{watch}
        </div>
      )}
    </motion.article>
  );
}

/* ---------- score weight bars ---------- */

type Part = { key: string; label: string; color: string; role: string; w: number };

const ACTIVITY_PARTS: Part[] = [
  { key: "volRsi", label: "Volume RSI", color: "#7c8cff", role: "Trend: is volume building?", w: ACTIVITY_WEIGHTS.volRsi },
  { key: "rvol", label: "RVOL percentile", color: "#1fbf8f", role: "Level: how unusual today is", w: ACTIVITY_WEIGHTS.rvol },
];
const DIRECTION_PARTS: Part[] = [
  { key: "upDown", label: "Up/Down Volume", color: "#e9b949", role: "Volume on up days vs down days", w: DIRECTION_WEIGHTS.upDown },
  { key: "rsMom", label: "RS-Momentum", color: "#f0605a", role: "Relative strength speeding up or fading", w: DIRECTION_WEIGHTS.rsMom },
];

function WeightBar({ parts }: { parts: Part[] }) {
  const [hover, setHover] = useState<string | null>(null);
  return (
    <div>
      <div className="flex h-12 w-full gap-[2px] overflow-hidden rounded-xl">
        {parts.map((p, i) => {
          const w = p.w;
          const dim = hover != null && hover !== p.key;
          return (
            <motion.div key={p.key}
              initial={{ flexGrow: 0 }} whileInView={{ flexGrow: w }} viewport={{ once: true }}
              transition={{ ...spring.gentle, delay: i * 0.08 }}
              onHoverStart={() => setHover(p.key)} onHoverEnd={() => setHover(null)}
              animate={{ opacity: dim ? 0.35 : 1 }}
              style={{ background: p.color, flexBasis: 0 }}
              className="relative flex cursor-default items-center justify-center overflow-hidden text-[12px] font-semibold text-[#0b0d11]">
              <span className="truncate px-1">{pct(w)}</span>
            </motion.div>
          );
        })}
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {parts.map((p) => (
          <motion.div key={p.key} onHoverStart={() => setHover(p.key)} onHoverEnd={() => setHover(null)}
            whileHover={{ y: -2 }} transition={spring.snappy}
            className={`rounded-lg border px-3 py-2 transition-colors ${hover === p.key ? "border-line-2 bg-surface-3" : "border-line bg-surface-2"}`}>
            <div className="flex items-center gap-2 text-[13px] font-medium text-ink">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: p.color }} />
              {p.label}
              <span className="tabular ml-auto text-ink-2">{pct(p.w)}</span>
            </div>
            <div className="mt-0.5 text-[11px] text-ink-3">{p.role}</div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

/* ---------- quadrant diagram ---------- */

function QuadrantDiagram() {
  const cells = [
    { q: "Improving", ratio: "below 100", mom: "above 100", note: "Still lagging SPY but gaining. Often the earliest sign of money rotating in." },
    { q: "Leading", ratio: "above 100", mom: "above 100", note: "Outperforming and accelerating." },
    { q: "Lagging", ratio: "below 100", mom: "below 100", note: "Underperforming and still slowing." },
    { q: "Weakening", ratio: "above 100", mom: "below 100", note: "Still ahead of SPY but losing steam. Often early rotation out." },
  ] as const;
  return (
    <div className="relative grid grid-cols-2 gap-2">
      {cells.map((c) => {
        const col = QUAD_COLORS[c.q];
        return (
          <motion.div key={c.q} whileHover={{ scale: 1.025 }} transition={spring.snappy}
            className="rounded-xl p-4" style={{ background: `${col}12`, boxShadow: `inset 0 0 0 1px ${col}33` }}>
            <div className="text-[12px] font-semibold uppercase tracking-[0.14em]" style={{ color: col }}>{c.q}</div>
            <div className="tabular mt-1 text-[11px] text-ink-3">RS-Ratio {c.ratio} · RS-Mom {c.mom}</div>
            <p className="mt-2 text-[12px] leading-relaxed text-ink-2">{c.note}</p>
          </motion.div>
        );
      })}
      <div className="pointer-events-none absolute left-1/2 top-1/2 grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-line-2 bg-surface text-ink-2">
        <motion.svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"
          animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 8, ease: "linear" }}>
          <path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v4h-4" />
        </motion.svg>
      </div>
    </div>
  );
}

/* ---------- page ---------- */

export function Methodology() {
  const [active, setActive] = useState<string>("overview");

  useEffect(() => {
    // scroll-spy: the active section is the last one whose top has passed 30% of the viewport.
    // At the very bottom, short trailing sections can never reach that line, so pin the last one.
    const onScroll = () => {
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      if (atBottom) return setActive(SECTIONS[SECTIONS.length - 1].id);
      const line = window.innerHeight * 0.3;
      let current: string = SECTIONS[0].id;
      for (const s of SECTIONS) {
        const el = document.getElementById(s.id);
        if (el && el.getBoundingClientRect().top <= line) current = s.id;
      }
      setActive(current);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const cyc = SECTORS.filter((s) => s.style === "Cyclical").map((s) => s.ticker).join(", ");
  const def = SECTORS.filter((s) => s.style === "Defensive").map((s) => s.ticker).join(", ");
  const A = ACTIVITY_WEIGHTS, D = DIRECTION_WEIGHTS;

  return (
    <div className="grid gap-8 lg:grid-cols-[200px_minmax(0,1fr)]">
      {/* table of contents */}
      <nav className="hidden lg:block">
        <div className="sticky top-6 flex flex-col gap-0.5">
          <div className="mb-2 px-3 text-[11px] font-medium uppercase tracking-wider text-ink-3">On this page</div>
          {SECTIONS.map((s) => (
            <a key={s.id} href={`#${s.id}`}
              onClick={(e) => { e.preventDefault(); document.getElementById(s.id)?.scrollIntoView({ behavior: "smooth" }); }}
              className={`relative z-0 rounded-lg px-3 py-1.5 text-[13px] transition-colors ${active === s.id ? "text-ink" : "text-ink-3 hover:text-ink-2"}`}>
              {active === s.id && (
                <motion.span layoutId="toc-pill" transition={spring.snappy}
                  className="absolute inset-0 -z-10 rounded-lg bg-surface-3 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]" />
              )}
              {active === s.id && (
                <motion.span layoutId="toc-bar" transition={spring.snappy} className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-accent" />
              )}
              {s.label}
            </a>
          ))}
        </div>
      </nav>

      <div className="flex min-w-0 flex-col gap-12">
        <Section id="overview" kicker="Methodology" title="How every number on this dashboard is calculated">
          <div className="max-w-3xl space-y-3 text-[14px] leading-relaxed text-ink-2">
            <p>
              Each of the 11 GICS sectors is represented by its SPDR Select Sector ETF (the table below), with SPY as the market benchmark.
              Daily open, high, low, close and volume come from Yahoo Finance, roughly two years of history. A session that has not closed yet
              is left out so partial volume does not distort the readings. Panels show sector names; dense charts (the Rotation Matrix dots)
              use the ETF ticker to stay readable.
            </p>
            <p>
              The metrics fall into three groups. <span className="text-ink">Volume metrics</span> show where attention and money are going.{" "}
              <span className="text-ink">Price metrics</span> show whether that money is pushing prices. The <span className="text-ink">Rotation Matrix</span>{" "}
              shows which sectors are beating the market and whether that is speeding up or fading. Two scores
              summarize them: <span className="text-ink">Activity</span> (how busy trading is, either way) and{" "}
              <span className="text-ink">Direction</span> (which way the money leans), which drives the rankings. Below the sectors, a <span className="text-ink">theme layer</span> shows which part of a sector is
              leading it, and the <span className="text-ink">Options tab</span> shows what kind of exposure is being built and over what horizon.
            </p>
          </div>
        </Section>

        <Section id="sectors" kicker="Universe" title="Sectors and their ETF proxies">
          <div className="max-w-3xl overflow-x-auto rounded-2xl border border-line bg-surface/85">
            <table className="w-full min-w-[440px] text-[13px]">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wider text-ink-3">
                  <th className="px-4 py-2 font-medium">Sector</th>
                  <th className="px-4 py-2 font-medium">ETF</th>
                  <th className="px-4 py-2 font-medium">Style</th>
                  <th className="px-4 py-2 font-medium">Themes tracked</th>
                </tr>
              </thead>
              <tbody className="text-ink-2">
                {SECTORS.map((s) => (
                  <tr key={s.ticker} className="border-t border-line transition-colors hover:bg-surface-2">
                    <td className="px-4 py-2">
                      <span className="flex items-center gap-2 font-medium text-ink"><span className="h-2 w-2 rounded-full" style={{ background: s.color }} />{s.name}</span>
                    </td>
                    <td className="tabular px-4 py-2">{s.ticker}</td>
                    <td className="px-4 py-2">{s.style}</td>
                    <td className="px-4 py-2 text-[12px]">{THEMES.filter((t) => t.parent === s.ticker).map((t) => t.ticker).join(", ") || "none"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <Section id="volume" kicker="Group 1" title="Volume metrics">
          <div className="grid gap-4 xl:grid-cols-2">
            <MetricCard icon="pulse" title="Relative Volume (RVOL)" tint="#1fbf8f"
              what="How today's volume compares with the sector's recent normal. Measures how much attention the sector is getting."
              formula={<>RVOL = volume<sub>today</sub> ÷ average(volume, previous 20 sessions)</>}
              scale={{ lo: "0.5x", hi: "2x" }}
              read={[
                <>1.0x is a normal day, 2.0x is double the usual volume, 0.5x is half.</>,
                <>The Heat Map of Flows uses a log scale, so 2x and 0.5x are equally far from neutral.</>,
                <>Values of 1.5x or more are highlighted in amber on the cards and table.</>,
              ]}
              watch="RVOL has no direction. A 2x day can be heavy buying or heavy selling. Pair it with the 1D change or Up/Down Volume."
            />
            <MetricCard icon="spark" title="Volume RSI (14)" tint="#7c8cff"
              what="Wilder's RSI applied to the volume series instead of price. Measures whether participation has been building or fading over the last few weeks."
              formula={<>
                change<sub>t</sub> = volume<sub>t</sub> - volume<sub>t-1</sub><br />
                avgUp, avgDown = Wilder-smoothed averages of positive and negative changes (14 periods)<br />
                Volume RSI = 100 - 100 ÷ (1 + avgUp ÷ avgDown)
              </>}
              scale={{ lo: "30", hi: "70" }}
              read={[
                <>Above 70: volume has mostly been rising day over day. Participation is expanding.</>,
                <>Below 30: volume keeps shrinking. Interest is drying up.</>,
                <>RVOL is a level ("is today big?"). Volume RSI is a trend ("has volume been climbing?").</>,
              ]}
              watch="Like RVOL it has no direction, and holiday sessions can cause sharp dips."
            />
            <MetricCard icon="arrowUp" title="Up/Down Volume (20D)" tint="#e9b949"
              what="Splits the last 20 sessions into up-close and down-close days and compares the volume traded on each. Adds direction to volume."
              formula={<>Up/Down = Σ volume on days close &gt; prior close ÷ Σ volume on days close &lt; prior close (20 sessions)</>}
              read={[
                <>Above 1: more volume on up days, a sign of accumulation.</>,
                <>Below 1: more volume on down days, a sign of distribution.</>,
                <>Shown green above 1 and red below 1 in the leaderboard.</>,
              ]}
            />
            <MetricCard icon="pie" title="Capital Share Shift" tint="#2a9fc9"
              what="Each sector's slice of the total dollar volume traded across all 11 sector ETFs, compared with its own 60-day norm. The most direct view of where money is concentrating."
              formula={<>
                dollar volume = raw close × volume<br />
                share = sector dollar volume ÷ Σ all 11 sectors<br />
                shift = share<sub>today</sub> ÷ average(share, 60 sessions) - 1
              </>}
              scale={{ lo: "-40%", hi: "+40%" }}
              read={[
                <>Example: XLP normally takes 3% of sector dollar volume and today takes 4%. Shift = +33%.</>,
                <>The stacked chart uses a 5-session average of share to smooth out daily noise.</>,
              ]}
              watch="Shares always add to 100%, so a sector can gain share on a quiet day just because every other sector got quieter. Dollar volume uses the raw close, not the dividend-adjusted one, so older sessions are not shrunk by later dividends (data fetched before this change falls back to the adjusted close)."
            />
          </div>
        </Section>

        <Section id="price" kicker="Group 2" title="Price metrics">
          <div className="grid gap-4 xl:grid-cols-2">
            <MetricCard icon="spark" title="Price RSI (14)" tint="#c2783a"
              what="Standard Wilder RSI on the closing price. Measures the strength of recent price moves."
              formula={<>Same calculation as Volume RSI, applied to the close</>}
              read={[
                <>Above 70: strong, possibly stretched (amber in the table).</>,
                <>Below 30: weak, possibly oversold (blue in the table).</>,
                <>Checked against the StockCharts reference series in the unit tests.</>,
              ]}
            />
            <MetricCard icon="pulse" title="Distance from 20D MA" tint="#9887ef"
              what="How far the close sits above or below its 20-day simple moving average. A quick trend check. The detail drawer also plots the 50-day MA for the longer trend."
              formula={<>vs 20D = (close ÷ SMA<sub>20</sub>(close) - 1) × 100%</>}
              scale={{ lo: "-5%", hi: "+5%" }}
              read={[
                <>Positive: trading above its short-term trend.</>,
                <>A sector crossing from negative to positive on rising RVOL is a classic early rotation signal.</>,
              ]}
            />
          </div>
        </Section>

        <Section id="rotation" kicker="Group 3" title="Rotation Matrix: RS-Ratio and RS-Momentum">
          <div className="grid gap-4 xl:grid-cols-2">
            <MetricCard icon="compass" title="RS-Ratio" tint="#5b9dff"
              what="Is the sector outperforming SPY, relative to how it usually behaves? Plotted on the horizontal axis."
              formula={<>
                RS = 100 × sector close ÷ SPY close<br />
                gap = EMA<sub>10</sub>(RS) ÷ EMA<sub>30</sub>(RS) - 1<br />
                RS-Ratio = 100 + zscore(gap, 52 sessions)
              </>}
              read={[
                <>100 is the sector's typical relative trend. 101 is one standard deviation stronger than usual, 99 is one weaker.</>,
                <>Because it is a z-score, sectors with very different volatility sit on the same scale.</>,
              ]}
            />
            <MetricCard icon="history" title="RS-Momentum" tint="#5b9dff"
              what="Is that outperformance speeding up or slowing down? Plotted on the vertical axis."
              formula={<>
                roc = RS-Ratio<sub>t</sub> - RS-Ratio<sub>t-5</sub><br />
                RS-Momentum = 100 + zscore(roc, 52 sessions)
              </>}
              read={[
                <>Above 100: relative strength is improving. Below 100: it is fading.</>,
                <>Momentum turns before RS-Ratio does, which is why sectors move clockwise through the quadrants.</>,
              ]}
              watch="This is an approximation of the JdK Relative Rotation Graph. The official formulas are proprietary, so values will not match StockCharts exactly, though quadrant direction usually agrees."
            />
          </div>
          <div className="mt-4">
            <QuadrantDiagram />
            <p className="mt-3 text-[13px] text-ink-2">
              Sectors usually travel clockwise: Improving to Leading to Weakening to Lagging. The trail shows the path over the last 5, 10 or 20
              sessions. A sector crossing from Lagging into Improving is often the first visible sign of money rotating in.
            </p>
          </div>
        </Section>

        <Section id="flow" kicker="Composite" title="Activity and Direction scores (0 to 100)">
          <div className="max-w-3xl space-y-3 text-[14px] leading-relaxed text-ink-2">
            <p>
              Two numbers, each answering one question. <span className="text-ink">Activity: how busy is this sector, compared with its own
              normal?</span> <span className="text-ink">Direction: is the money leaning in or out?</span> Each input is first converted to a 0 to
              100 scale, then combined with fixed weights.
            </p>
            <p>
              Earlier versions blended all four inputs into one Participation Score. Two thirds of its weight was volume, which has no sign, so a
              heavy selloff could rank near the top. Splitting them means a busy sector is never mistaken for one money is flowing into. The
              rankings ("Money flowing in and out", the pulse strip, the regime gauge) use Direction.
            </p>
          </div>
          <div className="mt-5 grid gap-4 xl:grid-cols-2">
            <div className="rounded-2xl border border-line bg-surface/85 p-5">
              <h3 className="mb-3 text-[15px] font-semibold text-ink">Activity</h3>
              <WeightBar parts={ACTIVITY_PARTS} />
              <Formula>Activity = {pct(A.volRsi)} × Volume RSI + {pct(A.rvol)} × RVOL percentile</Formula>
            </div>
            <div className="rounded-2xl border border-line bg-surface/85 p-5">
              <h3 className="mb-3 text-[15px] font-semibold text-ink">Direction</h3>
              <WeightBar parts={DIRECTION_PARTS} />
              <Formula>Direction = {pct(D.upDown)} × UpDownScore + {pct(D.rsMom)} × MomentumScore</Formula>
            </div>
          </div>
          <div className="mt-4 rounded-2xl border border-line bg-surface/85 p-5">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-[13px]">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wider text-ink-3">
                    <th className="py-2 pr-4 font-medium">Input</th>
                    <th className="py-2 pr-4 font-medium">Score</th>
                    <th className="py-2 pr-4 font-medium">Weight</th>
                    <th className="py-2 font-medium">Converted to 0 to 100 by</th>
                  </tr>
                </thead>
                <tbody className="text-ink-2">
                  {[
                    ["Volume RSI", "Activity", A.volRsi, "Used as-is, it is already 0 to 100."],
                    ["RVOL percentile", "Activity", A.rvol, "Rank of today's RVOL within the last 120 sessions of that sector. Adjusts for sectors that are always busier or quieter."],
                    ["Up/Down Volume", "Direction", D.upDown, "50 + log2(ratio) × 40, capped at 0 and 100. A ratio of 1 scores 50, 2 scores 90, 0.5 scores 10."],
                    ["RS-Momentum", "Direction", D.rsMom, "50 + (RS-Momentum - 100) × 25, capped. +2 standard deviations scores 100, -2 scores 0."],
                  ].map(([name, score, w, how]) => (
                    <tr key={name as string} className="border-t border-line transition-colors hover:bg-surface-2">
                      <td className="py-2 pr-4 font-medium text-ink">{name}</td>
                      <td className="py-2 pr-4">{score}</td>
                      <td className="tabular py-2 pr-4 text-ink">{pct(w as number)}</td>
                      <td className="py-2">{how}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mt-5 grid gap-4 xl:grid-cols-3">
            {[
              {
                t: "Activity: trend and level, equally",
                b: "Volume RSI is the trend (has volume been building over several sessions?), which tends to show up before a breakout. RVOL is the level (is today genuinely unusual?), which guards against Volume RSI reading high while absolute volume is still below normal. Neither is clearly better, so they share the score equally.",
              },
              {
                t: "Direction: volume first, price second",
                b: `Up/Down Volume (${pct(D.upDown)}) carries slightly more than RS-Momentum (${pct(D.rsMom)}) because it is built from volume and tends to turn first. RS-Momentum is built from price, so it confirms rotation after the volume has shown up. Because the up/down ratio is volume-weighted, Direction already favors moves made on heavy volume.`,
              },
              {
                t: "Reading the two together",
                b: "High Activity with high Direction: busy and accumulating. High Activity with low Direction: busy because it is being sold. Low Activity with high Direction: drifting up on thin volume, so less conviction. Low Activity with low Direction: neglected. Options skew is a third, separate read: it measures hedging demand, not flow.",
              },
            ].map((c, i) => (
              <motion.div key={c.t}
                initial={{ opacity: 0, y: 10 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
                whileHover={{ y: -4 }} transition={{ ...spring.soft, delay: i * 0.06 }}
                className="rounded-2xl border border-line bg-surface/85 p-5 hover:border-line-2">
                <h4 className="text-[14px] font-semibold text-ink">{c.t}</h4>
                <p className="mt-2 text-[13px] leading-relaxed text-ink-2">{c.b}</p>
              </motion.div>
            ))}
          </div>

          <div className="mt-4 rounded-xl border border-[#e9b949]/25 bg-[#e9b949]/[0.06] px-4 py-3 text-[13px] leading-relaxed text-[#e9cf8a]">
            <span className="font-semibold">Honest caveat: </span>
            these weights come from reasoning about how each signal behaves, not from a backtest. Direction looks back 20 sessions for Up/Down
            Volume, so a single sharp day moves it less than it moves the 1D change. A Direction near 50 means mixed signals, not quiet; check
            Activity to tell the two apart.
          </div>
        </Section>

        <Section id="regime" kicker="Summary" title="Regime gauge">
          <div className="max-w-3xl space-y-3 text-[14px] leading-relaxed text-ink-2">
            <p>
              Average Direction Score of the cyclical sectors ({cyc}) minus the average of the defensive sectors ({def}), each averaged over the last 5
              sessions to reduce noise. A gap of +5 or more reads as a risk-on tilt, -5 or less as a defensive tilt, and anything in between as
              balanced.
            </p>
            <p>
              "Money flowing in" and "Money flowing out" list the three highest and lowest Direction Scores for the selected session, with Activity beside each. Quadrant shifts
              list every sector whose Rotation Matrix quadrant differs from 5 sessions earlier.
            </p>
          </div>
        </Section>

        <Section id="themes" kicker="Inside each sector" title="Thematic sub-sectors">
          <div className="max-w-3xl space-y-3 text-[14px] leading-relaxed text-ink-2">
            <p>
              Each sector's detail drawer has an "Inside" section: one liquid ETF per theme, grouped under its parent sector ({THEMES.length} themes in
              all; Communication Services, Real Estate and Consumer Staples have no clean, liquid sub-theme). It answers{" "}
              <span className="text-ink">which part of Technology is leading Technology</span>, not which part is beating the market.
            </p>
            <p>
              The math is the same as for sectors, with one change: RS-Ratio and RS-Momentum are measured against the{" "}
              <span className="text-ink">parent sector ETF</span> instead of SPY, so the mini rotation chart and the Direction Score's
              momentum term are relative to the parent. RVOL, Volume RSI and Up/Down Volume are the theme's own.
            </p>
            <p>
              Themes are fetched into their own file and lined up on the sector dates, so a theme that launched later never shortens the sector
              history: its early sessions are simply blank. A theme with a missing session inside its history is left out rather than filled in.
            </p>
          </div>
        </Section>

        <Section id="options" kicker="Options tab" title="Options positioning">
          <div className="max-w-3xl space-y-3 text-[14px] leading-relaxed text-ink-2">
            <p>
              Volume shows <span className="text-ink">where</span> activity is rotating. Options add{" "}
              <span className="text-ink">what kind of exposure</span> is being built (protection or upside) and{" "}
              <span className="text-ink">over what horizon</span>. Free option data has no history, so the dashboard keeps its own: a collector
              saves every expiry up to 400 days, strikes within 40% of spot, for the 11 sector ETFs, SPY and the {OPTION_THEMES.length} themes
              with liquid options, once per session after the close.
            </p>
          </div>
          <div className="mt-4 grid gap-4 xl:grid-cols-2">
            <MetricCard icon="compass" title="Implied volatility (ATM IV)" tint="#7c8cff"
              what="The volatility the option market prices in, solved from each contract's bid/ask mid. At the money is the average of the out-of-the-money call and put struck closest to the forward price."
              formula={<>
                price = bid/ask mid (quote rejected if the bid is 0 or the spread is over 50% of the mid)<br />
                IV = σ such that Black-Scholes(σ, spot, strike, days ÷ 365, r = 13-week T-bill) = price<br />
                30D ATM IV = interpolated between the expiries either side of 30 days in variance × time
              </>}
              read={[
                <>Expiries are grouped into maturity buckets: {BUCKETS.map((b) => b.label).join(", ")}.</>,
                <>Only out-of-the-money options set the smile; an in-the-money contract shares the IV of its strike. Isolated spikes are dropped.</>,
                <>An expiry whose newest trade is more than 3 days old is treated as frozen data: it still counts toward open interest, but not toward IV, skew or OI change.</>,
              ]}
              watch="Black-Scholes assumes European exercise and no dividends. ETF options are American and pay dividends, so IV here is an approximation, usually close for at-the-money and short-dated contracts. Quotes are often pulled after the close; a contract that traded that session then falls back to its last trade price."
            />
            <MetricCard icon="arrowDown" title="Downside skew (25-delta risk reversal)" tint="#f0605a"
              what="How much more the market pays for downside protection than for upside calls at the same distance from the money."
              formula={<>skew = IV(put with delta nearest -0.25) - IV(call with delta nearest +0.25), in vol points</>}
              read={[
                <>Positive is normal for equity ETFs: puts usually cost more. A sector whose skew rises above its peers is being hedged harder.</>,
                <>The Term Structure map colors each cell against the median sector in that maturity, so it is meaningful from the first snapshot.</>,
              ]}
            />
            <MetricCard icon="pie" title="Put/call ratios" tint="#e9b949"
              what="Puts per call, by volume traded in the session and by open interest (contracts still open)."
              formula={<>
                put/call volume = Σ put volume ÷ Σ call volume (contracts that traded in the session only)<br />
                put/call OI = Σ put open interest ÷ Σ call open interest
              </>}
              read={[
                <>Sector ETFs carry structurally high put/call because they are used as hedges, so compare a sector with its peers or its own history.</>,
                <>Yahoo reports each contract's volume from the last session it traded; older volume is not counted.</>,
              ]}
            />
            <MetricCard icon="history" title="Net open interest change" tint="#1fbf8f"
              what="Whether positions are being added or reduced in each maturity, since the previous snapshot."
              formula={<>Δ OI = Σ (OI<sub>today</sub> - OI<sub>previous</sub>) over contracts present in both snapshots and not yet expired, ÷ their previous OI</>}
              read={[
                <>Matching by contract means expiring options rolling off are never read as positions being closed.</>,
                <>Open interest is published once a day, so a snapshot's OI reflects the prior session.</>,
                <>If no open interest moved in any sector or theme, Yahoo had not published new figures yet. The change then reads "not updated" instead of 0%, and the next snapshot's change covers both sessions.</>,
              ]}
              watch="Rising OI means more contracts are open, not who opened them. Whether a trade was a buy or a sell, and whether it opened or closed a position, is not observable from free data, so any read of rolling or fresh positioning is an estimate."
            />
            <MetricCard icon="spark" title="Options Premium (IV minus realised)" tint="#e9b949"
              what="30-day implied volatility minus the sector's 20-day realised volatility. Shows whether options price bigger or smaller moves than the sector just delivered."
              formula={<>realised = stdev(daily log returns, 20 sessions) × √252<br />premium = 30D ATM IV - realised, in vol points</>}
              read={[
                <>Positive is common (option sellers want to be paid). An unusually large gap can mean an event is priced in or protection is in demand.</>,
              ]}
            />
            <MetricCard icon="pulse" title="Options Sentiment (0 to 100)" tint="#5b9dff"
              what="Where today's skew and put/call open interest sit within the sector's own snapshot history. Kept separate: it is never blended into the Activity or Direction scores until it has been tested."
              formula={<>Sentiment = 100 - average(percentile of 30D skew, percentile of put/call OI)</>}
              read={[
                <>Low: protection is in unusually high demand for this sector. High: unusually little.</>,
                <>Shown only after {MIN_HISTORY} snapshots; until then the dashboard says how many it has. Maturity Migration needs {MIN_MIGRATION}.</>,
              ]}
            />
          </div>
          <div className="mt-4 max-w-3xl rounded-xl border border-line bg-surface/85 px-4 py-3 text-[13px] leading-relaxed text-ink-2">
            <span className="font-semibold text-ink">Liquidity gate: </span>a maturity bucket shows "thin" instead of numbers when its open
            interest is below {GATE.minOi.toLocaleString()} contracts or fewer than {GATE.minQuoted} contracts have a usable price. A missing
            snapshot is shown as missing, never as zero.
          </div>
        </Section>

        <Section id="caveats" kicker="Limits" title="Caveats">
          <ul className="max-w-3xl space-y-2 text-[14px] leading-relaxed text-ink-2">
            {[
              "ETF volume is a proxy. It includes creation and redemption activity and hedging flows, not only investors buying the sector.",
              "This version has no true breadth (the share of stocks in each sector above their 20-day average). That would need daily data for every holding.",
              "Option data starts on the day collection began. There is no free history before that, and days the collector missed stay blank.",
              "Options show what positions exist, not who holds them or which side they are on. ETF options are also used heavily to hedge single stocks, so sector put/call is high by construction.",
              "Yahoo Finance is an unofficial source and can change or fail without notice.",
              "For information and learning only. Not investment advice.",
            ].map((t) => (
              <li key={t} className="flex gap-2"><span className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-ink-3" />{t}</li>
            ))}
          </ul>
        </Section>
      </div>
    </div>
  );
}
