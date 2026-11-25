# Sector Rotation Monitor

A local dashboard that tracks volume and momentum across the 11 GICS sectors to spot sector rotation. The 11 SPDR Select Sector ETFs stand in for the sector indexes, with SPY as the market benchmark.

## Quick start

You need [Node.js](https://nodejs.org) 22.12 or newer (see `.nvmrc`) and an internet connection. No API key or account is required.

```bash
git clone https://github.com/ArcadiaL00ts/Sector_Rotation_Dashboard.git
cd Sector_Rotation_Dashboard
npm install
npm run dev     # then open http://localhost:5173
```

On the first `npm run dev`, the app downloads about 2 years of daily bars for the 11 sector ETFs and SPY from Yahoo Finance into `public/data/ohlcv.json` (a few seconds). That file is not committed. After that, the **Refresh data** button in the header pulls the latest sessions. If the US session is still open, that day's partial bar is left out so relative volume is not understated.

| Command | What it does |
|---|---|
| `npm run dev` | Start the dashboard (fetches data first if none exists) |
| `npm run fetch` | Re-download the market data by hand |
| `npm test` | Run the indicator unit tests |
| `npm run build` | Type-check and build a static bundle into `dist/` |

The Refresh button needs the dev server, because the fetch runs in Node. A static `dist/` build shows whatever data file was present when it was built.

## Project layout

```
scripts/        Yahoo Finance fetch (fetch-core.ts), used by npm run fetch, predev and the Refresh button
src/lib/        indicators, data model, sector list and colors (pure functions, unit tested)
src/components/ panels, emblems and shared UI
vite.config.ts  dev server, including the POST /api/refresh endpoint
```

## Panels

| Panel | What it answers |
|---|---|
| Regime / Money flowing in and out / Quadrant shifts | A plain-language read of the selected session |
| Pulse strip | Sectors ranked by Flow Score, with 1D change and relative volume |
| Heat Map of Flows | Sector by session grid. Switch between RVOL, Volume RSI, Flow Score, Capital Share Shift, distance from the 20D MA and Price RSI. Click any column to rewind every panel to that day (arrow keys step through sessions) |
| Rotation Matrix (Time lapse) | Relative Rotation Graph vs SPY with 5, 10 or 20 session trails. Press Play to animate the rotation |
| Capital Movements | Each sector's share of total sector dollar volume, and the change vs its 60-day norm |
| Sector Leaderboard | Every metric in one sortable table |
| Methodology tab | How every metric is calculated, how to read it, and why the Flow Score is weighted the way it is |
| Detail drawer | Click any sector: price with 20D and 50D MAs, volume vs its 20D average, price and volume RSI, quadrant history |

## Metric definitions

- **RVOL**: today's volume divided by the average of the prior 20 sessions.
- **Volume RSI (14)**: Wilder RSI calculated on the volume series. Above 70 means participation is expanding fast, below 30 means it is drying up.
- **Price RSI (14)**: standard Wilder RSI on the close.
- **vs 20D MA**: percentage distance of the close from its 20-day simple moving average.
- **Up/Down Volume (20D)**: total volume on up-close days divided by volume on down-close days. Above 1 suggests accumulation.
- **Capital Share Shift**: the sector's share of total dollar volume (close x volume) across the 11 sectors, compared with its own 60-day average.
- **RS-Ratio / RS-Momentum**: an approximation of the JdK Relative Rotation Graph. The sector/SPY ratio is smoothed (10D EMA), compared with its slower trend (30D EMA), then z-scored over 52 sessions and centered on 100. RS-Momentum is the z-scored 5-session change of RS-Ratio. Quadrants: Leading (both above 100), Weakening, Lagging, Improving.
- **Flow Score (0 to 100)**: 35% Volume RSI, 33% RVOL percentile (120 sessions), 17% Up/Down Volume, 15% RS-Momentum. Volume RSI is weighted highest because it tracks the trend in participation, which tends to build before price moves, while RVOL spikes usually land on the same day as the move. The full rationale is in the Methodology tab of the app. Weights live in `FLOW_WEIGHTS` in `src/lib/indicators.ts`.
- **Regime**: average Flow Score of cyclical sectors (XLK, XLC, XLY, XLI, XLB, XLE, XLF) minus defensive sectors (XLRE, XLV, XLP, XLU), over 5 sessions.

## Notes

- Everything works from ETF-level data. True constituent breadth (such as the share of holdings above their 20-day average) would need daily data for every holding.
- Data comes from Yahoo Finance through the unofficial [`yahoo-finance2`](https://github.com/gadicc/yahoo-finance2) package. It can change or rate-limit without notice; if a fetch fails, try again later. The data is for personal use under Yahoo's terms, which is why it is fetched locally instead of shipped with the repo.
- For information only. This is not investment advice.

## License

[MIT](LICENSE)
