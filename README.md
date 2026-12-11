# Sector Rotation Monitor

A local dashboard that tracks volume, momentum and options positioning across the 11 GICS sectors to spot sector rotation. The 11 SPDR Select Sector ETFs stand in for the sector indexes, with SPY as the market benchmark. A theme layer (semiconductors, regional banks, uranium and so on) shows which part of each sector is leading it.

## Quick start

You need [Node.js](https://nodejs.org) 22.12 or newer (see `.nvmrc`) and an internet connection. No API key or account is required.

```bash
git clone https://github.com/ArcadiaL00ts/Sector_Rotation_Dashboard.git
cd Sector_Rotation_Dashboard
npm install
npm run dev     # then open http://localhost:5173
```

On the first `npm run dev`, the app downloads about 2 years of daily bars for the 11 sector ETFs, SPY and the theme ETFs from Yahoo Finance into `public/data/` (a few seconds). Those files are not committed. After that, the **Refresh data** button in the header pulls the latest sessions. If the US session is still open, that day's partial bar is left out so relative volume is not understated.

| Command | What it does |
|---|---|
| `npm run dev` | Start the dashboard (fetches data first if none exists) |
| `npm run fetch` | Re-download the price data by hand |
| `npm run fetch:options` | Save one options snapshot for today's session (run after 16:15 New York time) |
| `npm run sync:options` | Rebuild `public/data/options.json` from the options data folder |
| `npm test` | Run the indicator and options unit tests |
| `npm run build` | Type-check and build a static bundle into `dist/` |

The Refresh button needs the dev server, because the fetch runs in Node. A static `dist/` build shows whatever data file was present when it was built.

## Project layout

```
scripts/        Yahoo Finance fetch (fetch-core.ts), options collector (fetch-options.ts) and aggregator (sync-options.ts)
src/lib/        indicators, data model, options math, sector and theme lists (pure functions, unit tested)
src/components/ panels, emblems and shared UI
vite.config.ts  dev server, including the POST /api/refresh endpoint
```

## Panels

| Panel | What it answers |
|---|---|
| Regime / Money flowing in and out / Quadrant shifts | A plain-language read of the selected session |
| Pulse strip | Sectors ranked by Direction Score, with Activity, 1D change and relative volume |
| Heat Map of Flows | Sector by session grid. Switch between RVOL, Volume RSI, Activity, Direction, Capital Share Shift, distance from the 20D MA and Price RSI. Click any column to rewind every panel to that day (arrow keys step through sessions) |
| Rotation Matrix (Time lapse) | Relative Rotation Graph vs SPY with 5, 10 or 20 session trails. Press Play to animate the rotation |
| Capital Movements | Each sector's share of total sector dollar volume, and the change vs its 60-day norm |
| Sector Leaderboard | Every metric in one sortable table |
| Options tab | Options read, Term Structure (sector by maturity: put/call, skew, OI change, ATM IV), Options Premium (implied vs realised volatility) and Maturity Migration |
| Methodology tab | How every metric is calculated, how to read it, and why the Activity and Direction scores are weighted the way they are |
| Detail drawer | Click any sector: price with 20D and 50D MAs, volume vs its 20D average, price and volume RSI, quadrant history, its themes rotating against it, and its options term structure |

## Metric definitions

- **RVOL**: today's volume divided by the average of the prior 20 sessions.
- **Volume RSI (14)**: Wilder RSI calculated on the volume series. Above 70 means participation is expanding fast, below 30 means it is drying up.
- **Price RSI (14)**: standard Wilder RSI on the close.
- **vs 20D MA**: percentage distance of the close from its 20-day simple moving average.
- **Up/Down Volume (20D)**: total volume on up-close days divided by volume on down-close days. Above 1 suggests accumulation.
- **Capital Share Shift**: the sector's share of total dollar volume (raw close x volume) across the 11 sectors, compared with its own 60-day average.
- **RS-Ratio / RS-Momentum**: an approximation of the JdK Relative Rotation Graph. The sector/SPY ratio is smoothed (10D EMA), compared with its slower trend (30D EMA), then z-scored over 52 sessions and centered on 100. RS-Momentum is the z-scored 5-session change of RS-Ratio. Quadrants: Leading (both above 100), Weakening, Lagging, Improving.
- **Activity Score (0 to 100)**: 50% Volume RSI, 50% RVOL percentile (120 sessions). How busy the sector is versus its own normal. It has no direction: a heavy selloff scores high.
- **Direction Score (0 to 100)**: 55% Up/Down Volume, 45% RS-Momentum. Above 50 means volume leans to up days and relative strength is improving. Drives every ranking. These two replace the earlier single Participation Score, which blended all four inputs and let heavy-volume selloffs rank near the top. Weights live in `ACTIVITY_WEIGHTS` and `DIRECTION_WEIGHTS` in `src/lib/indicators.ts`; the rationale is in the Methodology tab.
- **Themes**: one ETF per sub-sector theme; RS-Ratio and RS-Momentum are measured against the parent sector ETF, not SPY. The list lives in `THEMES` in `src/lib/sectors.ts`.
- **Options**: IV solved from the bid/ask mid with Black-Scholes (an approximation for American ETF options), 25-delta skew, put/call volume and open interest, contract-matched open interest change, and 30-day IV minus 20-day realised volatility, grouped into maturity buckets. Options Sentiment appears after 20 snapshots and is never blended into the Activity or Direction scores. Buy or sell direction is not observable from free data.
- **Regime**: average Direction Score of cyclical sectors (XLK, XLC, XLY, XLI, XLB, XLE, XLF) minus defensive sectors (XLRE, XLV, XLP, XLU), over 5 sessions.

## Options data

Option chains have no free history, so the dashboard builds its own: one snapshot per session, collected after the close. Raw snapshots never go into this repository; they live in a separate folder, by default `../Sector_Rotation_Data` next to this repo (override with the `OPTIONS_DATA_DIR` environment variable). The collector creates the folder on its first run.

**Your history starts the day you start collecting.** Yahoo's terms do not allow sharing collected data, so every user builds their own. The panels fill in from the first snapshot, Options Sentiment appears after 20 sessions (about four weeks), and a missed session cannot be collected later. Without any snapshots the Options tab shows how to start, and the rest of the dashboard works as usual.

Pick one of three ways to collect:

**1. By hand.** On a trading day, after 16:15 New York time and before midnight New York time, run:

```bash
npm run fetch:options   # saves today's snapshot (a few minutes)
npm run sync:options    # rebuilds public/data/options.json, or press Refresh data
```

**2. Windows Task Scheduler** (your PC must be on at that time). In PowerShell, from the dashboard folder, set the time to your local equivalent of about 17:30 New York time (for example 22:30 in London, 06:30 the next morning in Singapore):

```powershell
$action  = New-ScheduledTaskAction -Execute "cmd.exe" -Argument "/c cd /d `"$PWD`" && npm run fetch:options"
$trigger = New-ScheduledTaskTrigger -Daily -At 22:30
Register-ScheduledTask -TaskName "Sector options snapshot" -Action $action -Trigger $trigger
```

It runs every day: on weekends and market holidays the collector sees no new session and exits without saving anything. `npm run dev` and Refresh data rebuild the Options tab from what it saved.

**3. GitHub Actions in a private repository** (collects even when your PC is off):

1. On GitHub, create a new **private** repository, for example `Sector_Rotation_Data`. It must stay private, because the snapshots are raw Yahoo data for personal use only.
2. Clone it next to this repo, so the two folders sit side by side:
   ```bash
   cd ..
   git clone https://github.com/<you>/Sector_Rotation_Data.git
   ```
3. Copy [`templates/options-collector.yml`](templates/options-collector.yml) into it as `.github/workflows/collect.yml`, then commit and push. Pushing a workflow file needs the `workflow` permission; with the GitHub CLI, run `gh auth refresh -s workflow` first.
4. On GitHub, open the repository's **Actions** tab, choose *Collect options snapshot*, and click **Run workflow** with *force* ticked to test it. The run should commit a `raw/<date>/` folder.

After that it runs every weekday after the close. `npm run dev` and Refresh data pull the new snapshots and rebuild the Options tab.

## Notes

- Everything works from ETF-level data. True constituent breadth (such as the share of holdings above their 20-day average) would need daily data for every holding.
- Data comes from Yahoo Finance through the unofficial [`yahoo-finance2`](https://github.com/gadicc/yahoo-finance2) package. It can change or rate-limit without notice; if a fetch fails, try again later. The data is for personal use under Yahoo's terms, which is why it is fetched locally instead of shipped with the repo.
- For information only. This is not investment advice.

## License

[MIT](LICENSE)
