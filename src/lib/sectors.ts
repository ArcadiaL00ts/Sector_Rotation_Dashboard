// GICS sectors in classic cyclical-to-defensive order, proxied by SPDR Select Sector ETFs.
// Colors validated as a dark-surface categorical set; every chart also labels by ticker,
// so identity never relies on color alone.
export const SECTORS = [
  { ticker: "XLK", name: "Technology", short: "Tech", color: "#338ced", style: "Cyclical" },
  { ticker: "XLC", name: "Communication Services", short: "Comm. Svcs", color: "#8c9a1f", style: "Cyclical" },
  { ticker: "XLY", name: "Consumer Discretionary", short: "Cons. Disc.", color: "#9887ef", style: "Cyclical" },
  { ticker: "XLI", name: "Industrials", short: "Industrials", color: "#e76624", style: "Cyclical" },
  { ticker: "XLB", name: "Materials", short: "Materials", color: "#00a888", style: "Cyclical" },
  { ticker: "XLE", name: "Energy", short: "Energy", color: "#d28e05", style: "Cyclical" },
  { ticker: "XLF", name: "Financials", short: "Financials", color: "#e24d8b", style: "Cyclical" },
  { ticker: "XLRE", name: "Real Estate", short: "Real Estate", color: "#0aac23", style: "Defensive" },
  { ticker: "XLV", name: "Health Care", short: "Health Care", color: "#c2783a", style: "Defensive" },
  { ticker: "XLP", name: "Consumer Staples", short: "Cons. Staples", color: "#2a9fc9", style: "Defensive" },
  { ticker: "XLU", name: "Utilities", short: "Utilities", color: "#eb6263", style: "Defensive" },
] as const;

export type Sector = (typeof SECTORS)[number];
export const BENCHMARK = "SPY";
