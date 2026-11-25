import YahooFinance from "yahoo-finance2";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

export const TICKERS = [
  "XLK", "XLC", "XLY", "XLI", "XLB", "XLE", "XLF", "XLRE", "XLV", "XLP", "XLU", "SPY",
];

export const OUT_PATH = resolve(process.cwd(), "public/data/ohlcv.json");

type Bar = { o: number; h: number; l: number; c: number; v: number };

/** Returns today's New York date (YYYY-MM-DD) if the regular session has not closed yet, else null. */
function sessionInProgress(): string | null {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hour12: false,
    }).formatToParts(new Date()).map((p) => [p.type, p.value]),
  );
  const minutes = (+parts.hour % 24) * 60 + +parts.minute;
  // 16:15 ET gives Yahoo time to settle the closing print
  return minutes < 16 * 60 + 15 ? `${parts.year}-${parts.month}-${parts.day}` : null;
}

export async function fetchAll(years = 2) {
  const yf = new YahooFinance({ suppressNotices: ["yahooSurvey"] });
  const period1 = new Date();
  period1.setFullYear(period1.getFullYear() - years);

  const raw: Record<string, Map<string, Bar>> = {};
  for (const t of TICKERS) {
    const res = await yf.chart(t, { period1, interval: "1d" });
    const m = new Map<string, Bar>();
    for (const q of res.quotes) {
      if (q.close == null || q.volume == null || q.open == null) continue;
      const d = new Date(q.date).toISOString().slice(0, 10);
      m.set(d, { o: q.open, h: q.high ?? q.close, l: q.low ?? q.close, c: q.adjclose ?? q.close, v: q.volume });
    }
    raw[t] = m;
  }

  // keep only dates present for every ticker so series align by index,
  // and drop today's bar while the US session is still running (partial volume would skew RVOL)
  const inProgress = sessionInProgress();
  const dates = [...raw[TICKERS[0]].keys()]
    .filter((d) => TICKERS.every((t) => raw[t].has(d)))
    .filter((d) => d !== inProgress)
    .sort();

  const series: Record<string, { o: number[]; h: number[]; l: number[]; c: number[]; v: number[] }> = {};
  for (const t of TICKERS) {
    const s = { o: [] as number[], h: [] as number[], l: [] as number[], c: [] as number[], v: [] as number[] };
    for (const d of dates) {
      const b = raw[t].get(d)!;
      s.o.push(+b.o.toFixed(4)); s.h.push(+b.h.toFixed(4)); s.l.push(+b.l.toFixed(4));
      s.c.push(+b.c.toFixed(4)); s.v.push(b.v);
    }
    series[t] = s;
  }

  const payload = { fetchedAt: new Date().toISOString(), dates, series };
  await mkdir(dirname(OUT_PATH), { recursive: true });
  await writeFile(OUT_PATH, JSON.stringify(payload));
  return { sessions: dates.length, first: dates[0], last: dates[dates.length - 1] };
}
