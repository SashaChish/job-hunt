# Day page

The page of one day, `/day/YYYY-MM-DD`: the report of that day with the roles it listed, the roles it filtered out grouped by reason, and the boards. It has a print layout and a Print button. There are no PDF files.

The map of the whole project is in [architecture.md](../architecture.md).

## How it is built

- `src/pages/day/[date].astro` looks the day up and, when there is none, rewrites to /404. `Astro.rewrite` works only in a page file, so the check stays in the route. It then renders `DayScreen` from `@/features/day` with the day.
- A day is not stored. `loadDashboardData` folds it from the runs of that day that ended well (`foldDay`, src/core/domain/dayReport.ts).
- DayScreen wraps itself in BaseLayout, shows the summary line, the links to the older and the newer day, the Print button and the warnings of the day. It reads the data once more to find the neighbouring days and the statuses.
- DayMatches shows the roles with a known salary first and those without after them, each as a MatchCard with its status control, in report order (`byReportOrder`).
- FilteredOutGroups groups the filtered-out roles by reason with `groupRejections`, the most common reason first, in `details` elements. BoardsTable shows what each board gave and the boards that could not be read.
- `styles/print.css` is the print layout. The navigation, the snackbar and the controls of this page are hidden on paper, a role and a table row are never cut in two, a link prints its address, and paper is always light. The script of DayScreen opens every group before printing and closes the ones it opened afterwards.

## Decisions

- Printing is the browser's print dialog, so a PDF is made on demand and no file is kept.

## Traps

- The print rules are loaded by this page only (the screen imports print.css). Another page printed from the browser keeps its navigation.
- Both the route and DayScreen read the dashboard data, which is two reads per request of this page.
