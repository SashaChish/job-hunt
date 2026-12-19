# Search

Search lists the listed roles with filters and sorting. Typing two or more letters also searches the roles that were filtered out and shows why each was dropped.

The map of the whole project is in [architecture.md](../architecture.md).

## How it is built

- `src/pages/search.astro` renders the screen from `@/features/search`. `SearchScreen.astro` reads the roles, the days and the statuses with `loadDashboardData` and passes plain rows to one island, SearchBoard: `toListedRoleRows` for the listed roles and `toDroppedRoleRows` for the filtered-out ones (`collectDroppedRoles`, src/core/domain/roles.ts).
- SearchBoard keeps the filters and the sort in `useState` (the state of one component) and the statuses in `useApplications`, so a status can be changed from a row.
- SearchFilters has the query and three selects (board, work mode, status). `filterRoles` and `sortRoles` (utils/roleFilters.ts) are pure and tested. The query goes through `matchesQuery` in src/core/utils/search.ts.
- `SORTABLE_COLUMNS`, `INITIAL_FILTERS` and `INITIAL_SORT` are in constants.ts; the row and filter types are in types.ts. A column without a value (no salary, no CV match) sorts after every other row, whichever way the column is sorted.
- `findDroppedRoles` (utils/searchRows.ts) returns the filtered-out roles that match the query. A query shorter than `MIN_REJECTED_SEARCH_LENGTH` matches nothing, and at most `REJECTED_SEARCH_LIMIT` rows are shown, with the full count beside them.

## Decisions

- The filtered-out roles are searched only with a query, so the page is not buried by hundreds of rows nobody asked for.

## Traps

- Filtering runs in the browser over every row the page was rendered with; the page is not paged.
