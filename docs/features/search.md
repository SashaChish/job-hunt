# Search

Search lists the listed roles with filters and sorting. Typing two or more letters also searches the roles that were filtered out and shows why each was dropped.

The map of the whole project is in [architecture.md](../architecture.md).

## How it is built

- `src/pages/search.astro` renders the screen from `@/features/search`. `SearchScreen.astro` reads the days without their filtered-out roles with `loadDayHeads` and the statuses with `readApplications`, builds the roles with `collectRoles`, and passes plain rows (`toListedRoleRows`) to one island, SearchBoard. The filtered-out roles are not in the page.
- SearchBoard keeps the filters and the sort in `useState` (the state of one component) and the statuses in `useApplications`, so a status can be changed from a row.
- SearchFilters has the query and three selects (board, work mode, status). `filterRoles` and `sortRoles` (utils/roleFilters.ts) are pure and tested. The query goes through `matchesQuery` in src/core/utils/search.ts.
- `SORTABLE_COLUMNS`, `INITIAL_FILTERS` and `INITIAL_SORT` are in constants.ts; the row and filter types are in types.ts. A column without a value (no salary, no CV match) sorts after every other row, whichever way the column is sorted.
- The filtered-out roles are searched on the server. `useDroppedSearch` (hooks/useDroppedSearch.ts) waits 250 ms after the query stops changing, then asks GET /api/search/dropped through `searchDropped` (src/core/requests); the answer to the latest request wins, as in `useApplications`. A query shorter than `MIN_REJECTED_SEARCH_LENGTH` asks nothing and shows nothing. A failed search shows a notice.
- `searchRejections` (src/server/db/days.ts) mirrors `matchesQuery`: every word must occur in the title or the company (ILIKE, with `%`, `_` and `\` read as letters). A role filtered out again on the same day for the same reason is one row, as foldDay keeps it. It answers at most `REJECTED_SEARCH_LIMIT` rows, newest day first, with the count of all (`DroppedSearch`, src/core/schemas/droppedSearchSchema.ts).

## Decisions

- The filtered-out roles are searched only with a query, so the page is not buried by hundreds of rows nobody asked for.

## Traps

- Filtering of the listed roles runs in the browser over every row the page was rendered with; the page is not paged. The filtered-out roles, about sixty a day, stay on the server.
