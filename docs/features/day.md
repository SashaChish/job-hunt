# Day page

The page of one day, `/day/YYYY-MM-DD`: the report of that day with the roles it listed, the roles it filtered out grouped by reason, and the boards. It has a print layout and a Print button. There are no PDF files.

The map of the whole project is in [architecture.md](../architecture.md).

## How it is built

- `src/pages/day/[date].astro` reads the one date with `loadDay` (src/server/db/days.ts) and, when there is none, rewrites to /404. `Astro.rewrite` works only in a page file, so the check stays in the route. An address that is not a date of the calendar finds no day. It then renders `DayScreen` from `@/features/day` with the tracked day (`TrackedDay`: the day, or why it could not be read).
- A day is not stored. `loadDay` folds it from the runs of that date that ended well (`foldDay`, src/core/domain/dayReport.ts), in one query.
- DayScreen wraps itself in BaseLayout, shows the summary line, the links to the older and the newer day, the Print button and the warnings of the day. It reads the neighbouring dates with `adjacentDates` (one query each) and the statuses with `readApplications`, in parallel. A day that could not be read shows its date, the links and one notice with the problem instead of the report.
- DayMatches shows the roles with a known salary first and those without after them, each as a MatchCard with its status control, in report order (`byReportOrder`).
- FilteredOutGroups groups the filtered-out roles by reason with `groupRejections`, the most common reason first, in `details` elements. BoardsTable shows what each board gave and the boards that could not be read.
- `styles/print.css` is the print layout. The navigation, the snackbar and the controls of this page are hidden on paper, a role and a table row are never cut in two, a link prints its address, a role card keeps a 2px left border (print.css `body .page .match` outranks the scoped rule of MatchCard), and paper is always light. The script of DayScreen opens every group before printing and closes the ones it opened afterwards.

## Decisions

- Printing is the browser's print dialog, so a PDF is made on demand and no file is kept.

## Traps

- The print rules are loaded by this page only (the screen imports print.css). Another page printed from the browser keeps its navigation.
- The neighbours are the nearest dates with a run that ended well, also a date whose report cannot be read, which then shows its notice.
