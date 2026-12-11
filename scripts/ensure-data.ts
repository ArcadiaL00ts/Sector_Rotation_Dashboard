// Runs before `npm run dev`: on a fresh clone there is no data file yet, so fetch it once.
// Then refresh the options aggregate from the local data repo, if there is one (never fatal).
import { existsSync } from "node:fs";
import { fetchAll, OUT_PATH, THEMES_PATH } from "./fetch-core";
import { syncOptions } from "./sync-options";

async function main() {
  if (!existsSync(OUT_PATH) || !existsSync(THEMES_PATH)) {
    console.log("Fetching about 2 years of daily bars for the sectors and themes from Yahoo Finance (one time)...");
    try {
      const r = await fetchAll();
      console.log(`Saved ${r.sessions} sessions (${r.first} to ${r.last}), ${r.themes ?? 0} themes`);
    } catch (e) {
      console.error("Fetch failed, starting anyway. Use the Refresh data button or `npm run fetch` to retry.", e);
    }
  }
  try {
    const o = await syncOptions();
    console.log(o.ok ? `Options data: ${o.sessions} sessions (${o.first} to ${o.last})` : `Options data: ${o.reason}`);
  } catch (e) {
    console.warn("Options sync failed, the dashboard still works without it.", e);
  }
}
main();
