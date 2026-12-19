# History

History shows how the shortlist has done over every day: a strip of days, charts per day, and what each board gave.

The map of the whole project is in [architecture.md](../architecture.md).

## How it is built

- `src/pages/history.astro` renders the screen from `@/features/history`. `HistoryScreen.astro` reads the days with `loadDashboardData` and builds a `History` with `buildHistory` (src/core/domain/history.ts), which fills the dates between the first report and today.
- DayStrip is one cell per date, shaded by the number of matches; each cell is a link to the day page. A date with no report is not a link.
- HistoryCharts draws three charts with DayColumns: new matches per day (split by salary stated or not), roles filtered out per day, and postings checked per day. They are plain HTML and CSS, with no chart library (CLAUDE.md), and colours come from tokens.css.
- BoardYieldTable shows, per board, the listings of the latest run, the new roles over all days, the roles filtered out, the matches and the state of the board (`summarizeBoardYield`, src/core/domain/summaries.ts). A board with many listings and no matches costs time in every run.
- The headline counts the days tracked and the roles found.

## Decisions

- Every view has an address: a day is `/day/YYYY-MM-DD`, so the strip links to it instead of opening it in place.

## Traps

- The charts have no data to draw until a first report exists, so the strip and the charts are not rendered then.
