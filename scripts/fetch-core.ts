import YahooFinance from "yahoo-finance2";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { THEMES } from "../src/lib/sectors";

export const TICKERS = [
  "XLK", "XLC", "XLY", "XLI", "XLB", "XLE", "XLF", "XLRE", "XLV", "XLP", "XLU", "SPY",
];

export const OUT_PATH = resolve(process.cwd(), "public/data/ohlcv.json");
export const THEMES_PATH = resolve(process.cwd(), "public/data/themes.json");

// c = dividend-adjusted close (for returns and indicators), rc = raw close (for dollar volume)
type Bar = { o: number; h: number; l: number; c: number; rc: number; v: number };

/** Returns today's New York date (YYYY-MM-DD) if the regular session has not closed yet, else null. */
export function sessionInProgress(now = new Date()): string | null {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hour12: false,
    }).formatToParts(now).map((p) => [p.type, p.value]),
  );
  const minutes = (+parts.hour % 24) * 60 + +parts.minute;
  // 16:15 ET gives Yahoo time to settle the closing print
  return minutes < 16 * 60 + 15 ? `${parts.year}-${parts.month}-${parts.day}` : null;
}

const r4 = (x: number) => +x.toFixed(4);

async function bars(yf: InstanceType<typeof YahooFinance>, t: string, period1: Date) {
  const res = await yf.chart(t, { period1, interval: "1d" });
  const m = new Map<string, Bar>();
  for (const q of res.quotes) {
    if (q.close == null || q.volume == null || q.open == null) continue;
    const d = new Date(q.date).toISOString().slice(0, 10);
    m.set(d, { o: q.open, h: q.high ?? q.close, l: q.low ?? q.close, c: q.adjclose ?? q.close, rc: q.close, v: q.volume });
  }
  return m;
}

export async function fetchAll(years = 2) {
  const yf = new YahooFinance({ suppressNotices: ["yahooSurvey"] });
  const period1 = new Date();
  period1.setFullYear(period1.getFullYear() - years);

  const raw: Record<string, Map<string, Bar>> = {};
  for (const t of TICKERS) raw[t] = await bars(yf, t, period1);

  // keep only dates present for every core ticker so series align by index,
  // and drop today's bar while the US session is still running (partial volume would skew RVOL)
  const inProgress = sessionInProgress();
  const dates = [...raw[TICKERS[0]].keys()]
    .filter((d) => TICKERS.every((t) => raw[t].has(d)))
    .filter((d) => d !== inProgress)
    .sort();

  const series: Record<string, { o: number[]; h: number[]; l: number[]; c: number[]; rc: number[]; v: number[] }> = {};
  for (const t of TICKERS) {
    const s = { o: [] as number[], h: [] as number[], l: [] as number[], c: [] as number[], rc: [] as number[], v: [] as number[] };
    for (const d of dates) {
      const b = raw[t].get(d)!;
      s.o.push(r4(b.o)); s.h.push(r4(b.h)); s.l.push(r4(b.l));
      s.c.push(r4(b.c)); s.rc.push(r4(b.rc)); s.v.push(b.v);
    }
    series[t] = s;
  }

  const payload = { fetchedAt: new Date().toISOString(), dates, series };
  await mkdir(dirname(OUT_PATH), { recursive: true });
  await writeFile(OUT_PATH, JSON.stringify(payload));

  // Themes go in their own file, aligned to the core dates, so a short-history or failing theme
  // never shrinks or breaks the core date set. A failure here is logged, not thrown.
  let themes: Awaited<ReturnType<typeof fetchThemes>> | null = null;
  try {
    themes = await fetchThemes(yf, dates, period1);
  } catch (e) {
    console.warn("Theme fetch failed, the dashboard still works without it:", e);
  }
  return { sessions: dates.length, first: dates[0], last: dates[dates.length - 1], themes: themes?.kept, excluded: themes?.excluded };
}

/**
 * Aligns one ticker's bars to the reference dates. Before its first bar the values are null
 * (a theme that launched later). A missing bar after that is an interior gap: we never fill it,
 * the whole ticker is excluded instead.
 */
export function alignToDates(m: Map<string, { c: number; rc: number; v: number }>, dates: string[]) {
  const first = dates.findIndex((d) => m.has(d));
  if (first < 0) return { ok: false as const, reason: "no bars in the date range" };
  const gaps = dates.slice(first).filter((d) => !m.has(d));
  if (gaps.length) return { ok: false as const, reason: `${gaps.length} missing sessions (first ${gaps[0]})` };
  const c: (number | null)[] = [], rc: (number | null)[] = [], v: (number | null)[] = [];
  dates.forEach((d, i) => {
    const b = i < first ? null : m.get(d)!;
    c.push(b ? r4(b.c) : null); rc.push(b ? r4(b.rc) : null); v.push(b ? b.v : null);
  });
  return { ok: true as const, series: { c, rc, v } };
}

async function fetchThemes(yf: InstanceType<typeof YahooFinance>, dates: string[], period1: Date) {
  const series: Record<string, { c: (number | null)[]; rc: (number | null)[]; v: (number | null)[] }> = {};
  const excluded: { ticker: string; reason: string }[] = [];
  for (const t of THEMES) {
    try {
      const a = alignToDates(await bars(yf, t.ticker, period1), dates);
      if (a.ok) series[t.ticker] = a.series;
      else excluded.push({ ticker: t.ticker, reason: a.reason });
    } catch (e) {
      excluded.push({ ticker: t.ticker, reason: `fetch failed: ${e instanceof Error ? e.message : String(e)}` });
    }
  }
  for (const x of excluded) console.warn(`Theme ${x.ticker} excluded: ${x.reason}`);
  await writeFile(THEMES_PATH, JSON.stringify({ fetchedAt: new Date().toISOString(), dates, series, excluded }));
  return { kept: Object.keys(series).length, excluded: excluded.length };
}
