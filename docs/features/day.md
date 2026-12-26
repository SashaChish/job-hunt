# Day page

The page of one day, `/day/YYYY-MM-DD`: the report of that day with the roles it listed, the roles it filtered out grouped by reason, and the boards. It has a print layout and a Print button.

## Decisions

- Printing is the browser's print dialog, so a PDF is made on demand and no file is kept.
- The filtered-out roles are grouped by reason, the most common first. Roles whose title named no looked-for role come last, in their own groups: they are the most and say the least.
- The page counts the roles with other titles in its summary only for a day that does not list them. A day since they are stored shows them in that last group instead.
- A day lists the roles its run dropped among the postings it judged for the first time. A first run counts the roles dropped by the title rule and lists them from the next run on, and a role dropped before the rules last changed is listed again only when the run opened its job page: thousands of old drops would bury the day. The headline of the run says how many postings were judged again.

## Traps

- `Astro.rewrite` works only in a page file, so the check for a date without a day stays in the route, `src/pages/day/[date].astro`.
- The print layout is loaded by this page only: the screen imports print.css. Another page printed from the browser keeps its navigation.
- The neighbouring dates are the nearest ones with a run that ended well, also a date whose report cannot be read, which then shows its notice.
