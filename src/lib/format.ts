export const fmtPct = (x: number, d = 1) => (Number.isFinite(x) ? `${x > 0 ? "+" : ""}${x.toFixed(d)}%` : "n/a");
export const fmtNum = (x: number, d = 1) => (Number.isFinite(x) ? x.toFixed(d) : "n/a");
export const fmtX = (x: number) => (Number.isFinite(x) ? `${x.toFixed(2)}x` : "n/a");
export const fmtVol = (x: number) => {
  if (!Number.isFinite(x)) return "n/a";
  if (x >= 1e9) return `${(x / 1e9).toFixed(2)}B`;
  if (x >= 1e6) return `${(x / 1e6).toFixed(1)}M`;
  if (x >= 1e3) return `${(x / 1e3).toFixed(0)}K`;
  return x.toFixed(0);
};
export const fmtDate = (iso: string, opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" }) =>
  new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { ...opts, timeZone: "UTC" });
