# Day page

The page of one day, `/day/YYYY-MM-DD`: the report of that day with the roles it listed, the roles it filtered out grouped by reason, and the boards. It has a print layout and a Print button.

## Decisions

- Printing is the browser's print dialog, so a PDF is made on demand and no file is kept.
- The roles dropped by the title rule come last, in their own groups: they are the most and say the least.
- A role dropped before the search rules last changed is listed as dropped again only when the run opens its job page: thousands of old drops would bury the day.
- The notes of the boards read are in their rows of the Boards table only, because a note belongs beside the numbers it explains. The notices at the top are for a report or statuses that cannot be read.

## Traps

- `Astro.rewrite` works only in a page file, so the check for a date without a day stays in the route, `src/pages/day/[date].astro`.
- The print layout is loaded by this page only: the screen imports print.css. Another page printed from the browser keeps its navigation.
- The neighbouring dates are the nearest ones with a run that ended well, also a date whose report cannot be read, which then shows its notice.
