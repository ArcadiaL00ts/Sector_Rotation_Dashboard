// Pulls the private options data repo and builds the compact public/data/options.json the dashboard reads.
// A missing data repo is not an error: the Options tab just shows how to set it up.
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { promisify } from "node:util";
import { gunzipSync } from "node:zlib";
import { analyzeSnapshot, type OptionsData, type Snapshot, type TickerDay } from "../src/lib/options";

export const OPTIONS_PATH = resolve(process.cwd(), "public/data/options.json");
const CACHE_PATH = resolve(process.cwd(), "public/data/options-cache.json");
const CACHE_VERSION = 4; // bump when analyzeSnapshot changes so old days are recomputed

export const dataDir = () => resolve(process.env.OPTIONS_DATA_DIR ?? join(process.cwd(), "..", "Sector_Rotation_Data"));

type Cache = { version: number; days: Record<string, Record<string, TickerDay>> };

async function readJson<T>(p: string): Promise<T | null> {
  try { return JSON.parse(await readFile(p, "utf8")) as T; } catch { return null; }
}

async function snapshot(dir: string, date: string, t: string): Promise<Snapshot | null> {
  try { return JSON.parse(gunzipSync(await readFile(join(dir, "raw", date, `${t}.json.gz`))).toString()) as Snapshot; } catch { return null; }
}

export async function syncOptions({ pull = true } = {}) {
  const dir = dataDir();
  if (!existsSync(join(dir, "raw"))) {
    return { ok: false as const, reason: `No options data at ${dir}. See README, "Options data".` };
  }
  if (pull && existsSync(join(dir, ".git"))) {
    try { await promisify(execFile)("git", ["pull", "--ff-only", "--quiet"], { cwd: dir, timeout: 60_000 }); }
    catch (e) { console.warn("Options data: git pull failed, using what is on disk.", e instanceof Error ? e.message : e); }
  }

  const dates = (await readdir(join(dir, "raw"), { withFileTypes: true }))
    .filter((d) => d.isDirectory() && /^\d{4}-\d{2}-\d{2}$/.test(d.name)).map((d) => d.name).sort();

  const old = await readJson<Cache>(CACHE_PATH);
  const cache: Cache = old?.version === CACHE_VERSION ? old : { version: CACHE_VERSION, days: {} };
  const failures: Record<string, string[]> = {};
  const lastSeen = new Map<string, string>(); // ticker -> most recent earlier date that has a snapshot

  for (const date of dates) {
    const manifest = await readJson<{ irx: number; tickers: Record<string, { ok: boolean }> }>(join(dir, "raw", date, "manifest.json"));
    if (!manifest) continue;
    failures[date] = Object.entries(manifest.tickers).filter(([, s]) => !s.ok).map(([t]) => t);
    const tickers = Object.entries(manifest.tickers).filter(([, s]) => s.ok).map(([t]) => t);
    if (!cache.days[date]) {
      const day: Record<string, TickerDay> = {};
      for (const t of tickers) {
        const snap = await snapshot(dir, date, t);
        if (!snap) continue;
        const prevDate = lastSeen.get(t);
        const prev = prevDate ? await snapshot(dir, prevDate, t) : null;
        day[t] = analyzeSnapshot(snap, manifest.irx, prev);
      }
      cache.days[date] = day;
    }
    for (const t of Object.keys(cache.days[date])) lastSeen.set(t, date);
  }

  const kept = dates.filter((d) => cache.days[d]);
  const tickers: OptionsData["tickers"] = {};
  for (const d of kept) {
    for (const [t, v] of Object.entries(cache.days[d])) (tickers[t] ??= {})[d] = v;
  }
  const out: OptionsData = { builtAt: new Date().toISOString(), dates: kept, tickers, failures };
  await mkdir(dirname(OPTIONS_PATH), { recursive: true });
  await writeFile(CACHE_PATH, JSON.stringify(cache));
  await writeFile(OPTIONS_PATH, JSON.stringify(out));
  return { ok: true as const, sessions: kept.length, first: kept[0], last: kept[kept.length - 1] };
}

// run directly: npm run sync:options
if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename ?? "")) {
  syncOptions().then((r) => console.log(r.ok ? `Options: ${r.sessions} sessions (${r.first} to ${r.last})` : r.reason));
}
