// GICS sectors in classic cyclical-to-defensive order, proxied by SPDR Select Sector ETFs.
// Colors validated as a dark-surface categorical set; every chart also labels by name or ticker,
// so identity never relies on color alone.
export const SECTORS = [
  { ticker: "XLK", name: "Technology", short: "Technology", color: "#338ced", style: "Cyclical" },
  { ticker: "XLC", name: "Communication Services", short: "Comm. Services", color: "#8c9a1f", style: "Cyclical" },
  { ticker: "XLY", name: "Consumer Discretionary", short: "Discretionary", color: "#9887ef", style: "Cyclical" },
  { ticker: "XLI", name: "Industrials", short: "Industrials", color: "#e76624", style: "Cyclical" },
  { ticker: "XLB", name: "Materials", short: "Materials", color: "#00a888", style: "Cyclical" },
  { ticker: "XLE", name: "Energy", short: "Energy", color: "#d28e05", style: "Cyclical" },
  { ticker: "XLF", name: "Financials", short: "Financials", color: "#e24d8b", style: "Cyclical" },
  { ticker: "XLRE", name: "Real Estate", short: "Real Estate", color: "#0aac23", style: "Defensive" },
  { ticker: "XLV", name: "Health Care", short: "Health Care", color: "#c2783a", style: "Defensive" },
  { ticker: "XLP", name: "Consumer Staples", short: "Staples", color: "#2a9fc9", style: "Defensive" },
  { ticker: "XLU", name: "Utilities", short: "Utilities", color: "#eb6263", style: "Defensive" },
] as const;

export type Sector = (typeof SECTORS)[number];
export const BENCHMARK = "SPY";

export const sectorByTicker = (t: string) => SECTORS.find((s) => s.ticker === t);
/** "Financials (XLF)": for tooltips, where both the name and the ETF proxy help. */
export const sectorLabel = (s: Sector) => `${s.name} (${s.ticker})`;

/*
 * Thematic sub-sectors: one liquid ETF per theme, grouped under its parent sector.
 * Rotation for a theme is measured against its parent sector ETF, not SPY, so it answers
 * "which part of Technology is leading Technology". Colors are positional within a parent
 * (at most four themes per sector), and every chart labels themes by ticker as well.
 */
export const THEME_COLORS = ["#7c8cff", "#f2a65a", "#4cc9c0", "#d77fd0"] as const;

const T = (ticker: string, name: string, parent: Sector["ticker"]) => ({ ticker, name, parent });
const THEME_LIST = [
  T("SMH", "Semiconductors", "XLK"),
  T("IGV", "Software", "XLK"),
  T("BUG", "Cybersecurity", "XLK"),
  T("QTUM", "Quantum computing", "XLK"),
  T("KRE", "Regional banks", "XLF"),
  T("KIE", "Insurance", "XLF"),
  T("IAI", "Brokers and exchanges", "XLF"),
  T("ITA", "Aerospace and defense", "XLI"),
  T("BOTZ", "Robotics and AI", "XLI"),
  T("XOP", "Oil and gas E&P", "XLE"),
  T("OIH", "Oil services", "XLE"),
  T("URA", "Uranium", "XLE"),
  T("GRID", "Power grid", "XLU"),
  T("TAN", "Solar", "XLU"),
  T("XBI", "Biotech", "XLV"),
  T("IHI", "Medical devices", "XLV"),
  T("ITB", "Homebuilders", "XLY"),
  T("XRT", "Retail", "XLY"),
  T("XME", "Metals and mining", "XLB"),
  T("GDX", "Gold miners", "XLB"),
  T("COPX", "Copper miners", "XLB"),
  T("LIT", "Lithium and batteries", "XLB"),
];

/**
 * Themes whose option chains passed the liquidity probe (total open interest of 50,000 contracts or more,
 * December 2026). The others are tracked from price and volume only. Shipping (BOAT) was dropped
 * entirely: about 300 contracts of open interest and under $10M of daily trading.
 */
export const OPTION_THEMES = [
  "SMH", "IGV", "BUG", "KRE", "ITA", "XOP", "URA", "TAN", "XBI", "IHI", "ITB", "XRT", "XME", "GDX", "COPX",
];

export const THEMES = THEME_LIST.map((t) => {
  const siblings = THEME_LIST.filter((x) => x.parent === t.parent);
  return { ...t, color: THEME_COLORS[siblings.indexOf(t) % THEME_COLORS.length] };
});
export type Theme = (typeof THEMES)[number];
export const themesOf = (parent: string) => THEMES.filter((t) => t.parent === parent);
