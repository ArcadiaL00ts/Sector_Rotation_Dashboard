// Runs before `npm run dev`: on a fresh clone there is no data file yet, so fetch it once.
import { existsSync } from "node:fs";
import { fetchAll, OUT_PATH } from "./fetch-core";

if (existsSync(OUT_PATH)) process.exit(0);

console.log("No market data yet. Fetching about 2 years of daily bars from Yahoo Finance (one time)...");
fetchAll()
  .then((r) => console.log(`Saved ${r.sessions} sessions (${r.first} to ${r.last})`))
  .catch((e) => {
    console.error("Fetch failed, starting anyway. Use the Refresh data button or `npm run fetch` to retry.", e);
  });
