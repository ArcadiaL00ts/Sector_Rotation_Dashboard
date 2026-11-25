import { fetchAll } from "./fetch-core";

fetchAll()
  .then((r) => console.log(`Saved ${r.sessions} sessions (${r.first} to ${r.last})`))
  .catch((e) => {
    console.error("Fetch failed:", e);
    process.exit(1);
  });
