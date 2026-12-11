// Daily options snapshot collector. Runs after the close (GitHub Actions in the private data repo, or by hand).
// Writes raw/YYYY-MM-DD/<TICKER>.json.gz plus a manifest into the data directory. The raw data is never
// committed to this public repo.
//
//   npx tsx scripts/fetch-options.ts [--out <dir>] [--force]
//
// --out defaults to $OPTIONS_DATA_DIR, then ../Sector_Rotation_Data. --force collects even while the
// session is still open or on a day the market did not trade (for testing only).
import YahooFinance from "yahoo-finance2";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { sessionInProgress, TICKERS } from "./fetch-core";
import { OPTION_THEMES } from "../src/lib/sectors";
import type { Row } from "../src/lib/options";

const MAX_DTE = 400;
const MONEYNESS = 0.4; // keep strikes within +/-40% of spot
const THROTTLE_MS = 300;

const args = process.argv.slice(2);
const force = args.includes("--force");
const outIdx = args.indexOf("--out");
const OUT = resolve(outIdx >= 0 ? args[outIdx + 1] : process.env.OPTIONS_DATA_DIR ?? join(process.cwd(), "..", "Sector_Rotation_Data"));

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const nyDate = (d: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

async function withRetry<T>(fn: () => Promise<T>, tries = 2): Promise<T> {
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (e) {
      if (i + 1 >= tries) throw e;
      await sleep(2000);
    }
  }
}

async function collect(yf: InstanceType<typeof YahooFinance>, ticker: string, date: string) {
  const first = await withRetry(() => yf.options(ticker));
  const spot = first.quote.regularMarketPrice;
  if (!spot) throw new Error("no underlying price");
  const exps = first.expirationDates.filter((e) => {
    const iso = e.toISOString().slice(0, 10);
    return iso >= date && (Date.parse(iso) - Date.parse(date)) / 864e5 <= MAX_DTE;
  });
  const rows: Row[] = [];
  for (const e of exps) {
    const res = e.getTime() === first.options[0]?.expirationDate.getTime()
      ? first
      : await withRetry(() => yf.options(ticker, { date: e }));
    await sleep(THROTTLE_MS);
    for (const o of res.options) {
      const exp = o.expirationDate.toISOString().slice(0, 10);
      // standard contracts only: TICKER + YYMMDD + C/P + strike. Adjusted contracts left over from a
      // split or special distribution (root such as "ITB1") have a different deliverable and are skipped.
      const standard = new RegExp(`^${ticker}${exp.slice(2, 4)}${exp.slice(5, 7)}${exp.slice(8, 10)}[CP]\\d{8}$`);
      for (const [side, list] of [["C", o.calls], ["P", o.puts]] as const) {
        for (const c of list) {
          if (!standard.test(c.contractSymbol)) continue;
          if (Math.abs(c.strike / spot - 1) > MONEYNESS) continue;
          const traded = c.lastTradeDate ? nyDate(new Date(c.lastTradeDate)) : "";
          rows.push([exp, side, c.strike, c.bid ?? 0, c.ask ?? 0, c.lastPrice ?? 0, c.volume ?? 0, c.openInterest ?? 0, traded]);
        }
      }
    }
  }
  return { spot, rows, expiries: exps.length };
}

async function main() {
  const yf = new YahooFinance({ suppressNotices: ["yahooSurvey"] });
  const now = new Date();
  if (sessionInProgress(now) && !force) {
    console.log("The US session has not closed yet (before 16:15 New York time). Run after the close, or pass --force.");
    return;
  }
  // the observation date is the session the benchmark last traded in; if that is not today, the market was closed
  const spy = await withRetry(() => yf.quote("SPY"));
  const mkt = spy.regularMarketTime ? new Date(spy.regularMarketTime) : now;
  const date = nyDate(mkt);
  if (date !== nyDate(now) && !force) {
    console.log(`No session today (last session ${date}). Nothing to collect.`);
    return;
  }

  const dir = join(OUT, "raw", date);
  await mkdir(dir, { recursive: true });
  let irx = NaN;
  try { irx = (await withRetry(() => yf.quote("^IRX"))).regularMarketPrice ?? NaN; } catch { /* rate falls back in analysis */ }

  const tickers = [...TICKERS, ...OPTION_THEMES];
  const status: Record<string, unknown> = {};
  for (const t of tickers) {
    try {
      const { spot, rows, expiries } = await collect(yf, t, date);
      await writeFile(join(dir, `${t}.json.gz`), gzipSync(JSON.stringify({ ticker: t, date, spot, fetchedAt: new Date().toISOString(), rows })));
      status[t] = { ok: true, expiries, rows: rows.length };
      console.log(`${t}: ${expiries} expiries, ${rows.length} contracts`);
    } catch (e) {
      // one ticker failing never aborts the run
      status[t] = { ok: false, error: e instanceof Error ? e.message : String(e) };
      console.warn(`${t}: failed, ${status[t] && (status[t] as { error: string }).error}`);
    }
  }

  const manifest = {
    date,
    fetchedAt: new Date().toISOString(),
    marketTime: mkt.toISOString(),
    irx, // 13-week T-bill yield, percent: the risk-free rate for IV
    oiAsOf: "previous session (Yahoo publishes open interest once a day, after OCC settles it)",
    forced: force,
    tickers: status,
  };
  await writeFile(join(dir, "manifest.json"), JSON.stringify(manifest, null, 1));
  const ok = Object.values(status).filter((s) => (s as { ok: boolean }).ok).length;
  console.log(`Saved ${ok} of ${tickers.length} tickers for ${date} into ${dir}`);
  if (ok === 0) process.exit(1);
}

if (!existsSync(OUT)) console.log(`Creating data directory ${OUT}`);
main().catch((e) => {
  console.error("Options collection failed:", e);
  process.exit(1);
});
