# History

How the shortlist has done over every day: a month calendar of the days, charts per day, and what each board gave.

## Decisions

- The calendar is a table that the server renders, with no library. A day is navigation to an address that exists, `/day/YYYY-MM-DD`, so it is a real link; a date-picker library would open it from JavaScript and add a hydrated island to a card that needs no JavaScript. What it costs: Tab moves from day to day, and there are no arrow keys between days.
- A step to a month without reports is never hidden. It stays in the tab order as a link with `aria-disabled`, without its address and with the reason in its tooltip: a button that the browser disables takes neither the pointer nor the focus, so its tooltip could not show.
- The month is chosen in a picker of the page, a popover of the browser over a panel, because the month input of the browser cannot follow the theme. Only the stepper of the year and the place of the panel are a script.

## Traps

- The charts have no data to draw until a first report exists, so the calendar and the charts are not rendered then.
- A role dropped by the title rule is not counted as filtered out here. It never was a candidate and would bury every other count; the Day page lists it.
- Until the first report and today lie in two months, every step of the real page is off. A step that leads somewhere, and a turn of the year in the picker, are checked in a copy of the project with sample days over more months than one year.
- A popover lies in the top layer of the page and takes its place from the window; when it opens outside the window, the browser scrolls the page to it. So the script of the picker places the panel under its button in `beforetoggle`, before the first frame, and again when the page moves.
- The panel of the picker covers everything that is not in it, the tooltip included. The tooltip script (src/layouts/tooltip.ts) puts the tooltip in the open popover when its target lies in one. The panel takes no transform and no filter: a tooltip with a fixed place inside it would take that place from the panel.
