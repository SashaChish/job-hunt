# Architecture

How the dashboard is built: where code and data live, how a page is put together, and what the server answers. CLAUDE.md holds the decisions of the project, and the rules under .claude/rules/ hold what a change must keep. This page holds the map and the reasons. The theme has a page of its own in [theme.md](theme.md), and each page of the dashboard has one in [features/](features/).

## The folders

- `script/`: find_jobs.py with its modules sources.py and matching.py, the daily shortlist, and crawl_api.py, its two calls to the dashboard. It is stdlib-only Python and must run on Python 3.9.
- `compose.yml`: PostgreSQL 17 in Podman, reachable from this Mac only. `db/migrations/`: the schema, one SQL file per change, applied by dbmate. `.env`: the secrets and the address of the database; `.env.example` says what each line is. Neither `.env` nor the database is under version control.
- `logs/run.log`: everything find_jobs.py prints, appended by the dashboard, which makes the folder when it starts a run. Not under version control.
- The files from before the database (the search rules, the statuses, the script's memory and run records, the day reports and their PDFs) were imported into the database once. The rules file, settings/config.json, is in the git history; the others are archived outside the repository, in ../archive/files-before-the-database-2026-12-19.tar.gz.
- `src/core/`: shared code with no UI of its own that may run in the browser. It imports nothing from src/server, pg, node: or astro:env. In core, server and the utils and hooks of a feature, each module is a folder named after it (days/index.ts, days/days.test.ts); .claude/rules/placement.md has the rule.
  - `constants/`: statuses, boards, schedule, follow-up limit, limits, routes.
  - `domain/`: rules and calculations on the data: roles, history, the folding of a day (dayReport), board yield, rejection groups, follow-up dates, the state of the latest run, and when a scheduled crawl is due (scheduleRule).
  - `hooks/`: useApplications, which edits statuses and notes and saves every change.
  - `schemas/`: Zod schemas of a day report and of a day without its filtered-out roles (`DayHead`), the status, the status request, the run records, the two calls of a crawl (crawlSchema), the answer of the search of filtered-out roles (droppedSearchSchema) and the editable keys of the search rules: ruleSections for the general sections, and boards for the settings of each board, which are a rule section with an on/off state. Types are derived from them.
  - `requests/`: every call the browser makes to src/pages/api: saveStatus, saveRuleSection, saveSchedule, runJob and searchDropped, and request, the fetch client they share. It is the one shared folder for them, even for a call that only one page uses.
  - `state/`: the zustand store that several pages share, in slices. The store is useAppStore in index.ts; createAppStore.ts builds it, snackbarSlice.ts holds the notice and its actions, and snackbarStorage.ts is what goes to session storage and comes back.
  - `utils/`: formatting, search, chart axes, errors, and the preference of the side panel (navPreference).
- `src/server/`: code only the server runs. It imports core, never a feature or a test.
  - `db/`: PostgreSQL. Every SQL statement is here. days, applications and settings are what the pages read. crawls opens a run and stores its report, schedules keeps the daily schedule and claims a day for the scheduler.
  - `crawl/`: starting find_jobs.py (runStart), the scheduler that starts the daily crawl (scheduler), the python3 a start uses (commands), the paths of the script and its log (paths), the crawl token (crawlToken) and its check on the two crawl endpoints (crawlAccess, bearerToken). Everything there takes its dependencies as parameters, so the tests use a fake spawner.
  - `appDatabase.ts`: the one pool of the process. Its first call starts the scheduler. `http.ts`: the JSON helpers of the endpoints.
- `src/test/`: dayFixture.ts, shared test data, and testDatabase.ts, the database of a test file. Only *.test.ts files import from it.
- `tools/`: check-code-quality-setup.sh.
- `src/middleware.ts`: renders each page to its end, and answers a database that cannot be used.
- `src/components/`: one folder per component. General UI controls: Button, Checkbox, Switch, TextField, NumberField, PillInput, StatusSelect, SortHeader, PillLink, ErrorNotice, SaveMessage, Snackbar. UI used by more than one page: MatchCard, JobLinks (the one link list, used by MatchCard and by the Search and Applications tables). The navigation of every page: SideNav.
    - PillInput edits a list of short entries as pills: click one to edit it, its cross removes it, and the field at the end adds one (Enter, a comma, or a pasted list).
- `src/features/`: one folder per page: today, applications, history, search, day, settings. Each holds an index.ts and, as far as the page needs them, the folders components, hooks, utils and styles (hooks and utils hold one folder per module), and the files types.ts and constants.ts.
- `src/layouts/`: BaseLayout.astro, the head and the page frame, which places the navigation and the snackbar on every page, and tooltip.ts, the one page script.
- `src/pages/`: the routes.
  - `index.astro`, `applications.astro`, `history.astro` and `search.astro`: Today, Applications, History and Search. A page file renders the screen of its feature.
  - `day/[date].astro`: the day page.
  - `settings/index.astro`: the Run tab at /settings. `settings/boards/` and `settings/general/`: the Boards and General tabs, with the list of the tab in index.astro and one board or one section each in `[board].astro` and `[section].astro`.
  - `api/status.ts`: the POST endpoint that saves one status change. `api/settings.ts`, `run.ts`, `run-status.ts` and `schedule.ts`: the endpoints of the Settings page.
  - `api/crawl/start.ts` and `api/crawl/result.ts`: what the script calls.
- `src/styles/global.css`: styles shared by several components: the page frame, cards, notices, tables and form controls. It sits in two cascade layers, base for the elements and shared for the classes, so the stylesheet of a component or a page always wins over it. CSS Modules and Tailwind were weighed and not adopted: plans/research/styling.md. `src/styles/tokens.css`: the theme.

## The alias

`@/` stands for `src/`. The alias is set in the `paths` of tsconfig.json (no `baseUrl`), which Astro reads, and repeated in vitest.config.ts. A sibling file in the same folder is imported with `./name`.

Where a new part goes is a rule, in `.claude/rules/placement.md`, which Claude Code loads for any file under src/.

## A page

A page file in src/pages is a route and nothing more: it renders the screen of its feature. The screen is an .astro file that wraps itself in BaseLayout, reads the data it needs from the database, and renders the page as HTML. The interactive parts are React islands with `client:load`.

| Island | Placed by | What it does |
|---|---|---|
| SideNav, Snackbar | BaseLayout.astro | the navigation of every page, and the one snackbar |
| StatusControl | MatchCard.astro | the status and the note of one role |
| ApplicationsBoard | ApplicationsScreen.astro | the roles with a status, grouped by status |
| SearchBoard | SearchScreen.astro | the filters, the sorting and the rows |
| RunControl, ScheduleControl | SettingsScreen.astro, on the Run tab | starting a run, and the daily schedule |
| BoardsPanel | SettingsScreen.astro, on the Boards tab | the list of the boards, each with a switch that saves at once, and the settings of the open board |
| RuleSectionCard | SettingsScreen.astro on the General tab, and BoardsPanel | the form of one section or of one board |

- Every page is rendered on request and reads the database on every request, so a new day shows up without a build or a restart.
- A screen takes the pool from appDatabase() and the person from currentUserId(), and passes both to the store functions. A test calls the same store functions with a database of its own.
- A page is rendered while its answer is already on its way, so an error inside a screen would come after the status line. `src/middleware.ts` renders every page to its end first. When the database cannot be used, it answers a page with one sentence that names the command that helps, and an endpoint with the same sentence as JSON.

### The frame

The navigation is the side panel SideNav. Closed, it is a rail as wide as the toggle: the icons sit under the toggle, and its surface ends at the last icon. Open, it shows the labels. From 721px it pushes the page to the right; below that the open panel lies over the page and closes when a route is chosen. Whether it is open is kept in the cookie navPreference, which BaseLayout reads, so a page is rendered in the right layout from the start.

BaseLayout also renders the Snackbar. A notice stays when the page changes, with the time it had left, because the store keeps it in session storage. The storage is per tab, so a notice never turns up in another tab. An action that links to a page is kept; one that runs a function of its page is not.

### Shared state

The store that several pages share is one zustand store with slices: `useAppStore` in src/core/state/index.ts. `createAppStore(getStorage)` in createAppStore.ts builds it out of the slices, one file per slice, so a new piece of shared state is a new slice file joined to the others there. `snackbarSlice.ts` is the slice of today. It holds the notice and its actions. The store counts a notice down and ends it, so it ends on time also on a page that has no snackbar. The rule for a store is in .claude/rules/ui.md.

## The data

One PostgreSQL database holds everything that must survive a deploy. The first migration, `db/migrations/20261219004300_init.sql`, makes the tables, and the later ones in that folder change them:

| Table | What it holds |
|---|---|
| `users` | an account. One row, the owner, until accounts exist |
| `settings` | the search rules, one row per top-level key, and the last exchange rates |
| `schedules` | whether the daily crawl is on, its time and time zone, and when a scheduled crawl last started |
| `runs` | one crawl (older rows: one day report brought in from the old files): its day, start, end, pid, outcome and counts |
| `run_boards`, `run_unread` | what each board gave in one run, and which boards could not be read |
| `matches`, `rejections` | the roles a run listed and filtered out, each one JSON entry. `matches.role_key` is the key of the role, a column PostgreSQL computes from the entry (see below) |
| `postings` | the postings already judged, with the verdict, the reason and `judged_at`, the time it was last judged (refreshed when a run judges it again) |
| `reported_roles` | the roles reported before, and the day each was reported on |
| `applications` | the status and the note of each role |

A crawl is sent only the memory of the last 90 days (`CRAWL_MEMORY_DAYS` in src/core/constants/crawl.ts): the postings with `judged_at` inside the window and the roles with `reported_on` inside it. The older rows stay in the tables, and are filtered on read, never deleted. The dismissed postings go as ids only, because the script never reads their reasons. After 90 days of silence a first run lists the open matches again.

Every table that belongs to a person is keyed by `user_id`. Until accounts exist, `currentUserId()` in src/server/db/users/ gives the one person.

A day is not stored. It is folded from the runs of that day that ended well by `foldDay()` (src/core/domain/dayReport/), with the rules of update_day in find_jobs.py: a role found again is not added twice, a filtered-out role with the same board, title, company and reason is kept once, the boards are those of the latest run that read any, and the counts add up.

Each page reads only what it shows, from src/server/db/days/. A loader that folds days is one query: a run comes with its boards, its unread boards, its matches and, where needed, its filtered-out roles as JSON lists (`jsonb_agg` per run), and the runs are grouped by date with `Map.groupBy`. The lists are checked per day, so a malformed run makes only its own day unreadable.

| Loader | Reads | Used by |
|---|---|---|
| `loadDayHeads(db, userId)` | every day without its filtered-out roles (`DayHead`), newest first, and the days that could not be read | Today, Applications, Search, History |
| `loadDay(db, userId, date)` | one date with everything, or why it could not be read; null for a date without a run that ended well, or not on the calendar | the Day page |
| `adjacentDates(db, userId, date)` | the dates before and after with a run that ended well | the Day page |
| `countRejectedByDayAndBoard(db, userId)` | how many roles each board filtered out on each day, counted as foldDay keeps them | History |
| `searchRejections(db, userId, query)` | the filtered-out roles that match a query, once per day, newest first, at most `REJECTED_SEARCH_LIMIT`, with the count of all | GET /api/search/dropped |

The roles of the pages come from `collectRoles(days)` (src/core/domain/roles/) over the day heads, and the statuses from `readApplications`. A day whose runs, boards or matches are not in the expected shape is named on Today; one whose filtered-out roles are not is named only on its Day page.

The search of filtered-out roles matches every word with ILIKE on the title and the company joined by a space. The migration `20261219175859_rejections_search_statistics.sql` gives the planner statistics on that text: without them it guesses that a word keeps 0.5% of the rows, and for a common word it scanned every filtered-out role once per run.

What a change to the data must keep is in .claude/rules/data.md.

### Roles and statuses

- A role is identified by roleKey(identity) in src/core/domain/roleKey/: company, title words and level. One role found on several boards or days gets the same key.
- The same key is stored on each match: `matches.role_key` is generated by PostgreSQL with `role_key_of(entry -> 'identity')`, an immutable SQL function of the migration `20261219174310_role_key.sql` that mirrors roleKey(). A test in src/server/db/applications/applications.test.ts checks that the two agree. POST /api/status checks a key with `roleExists()` in src/server/db/applications/, one indexed query, instead of folding every day.
- The statuses are saved, applied, reply, interview, offer, rejected and not interested, in that order.
- A role is flagged for follow-up after seven days in one waiting status: saved, applied, reply or interview (FOLLOW_UP_AFTER_DAYS in src/core/constants/followUp.ts).
- Stored data that is not in the expected shape gives a problem instead of data, and the page shows the problem.

### The rule keys of the search rules

The keys the Settings page may edit are declared once: the general sections in RULE_SECTIONS in src/core/schemas/ruleSections/, and the settings of each board in src/core/schemas/boards/, where a board is a rule section with an on/off state. The page, the store and the endpoint are built from those lists. The rest of the rules is left to the script and to the database.

## How a crawl runs

find_jobs.py is a client of the dashboard and keeps nothing itself.

1. The Run tab, or the scheduler, calls startRun in src/server/crawl/runStart/. It refuses while a run is going on, starts the process on its own, with its output in logs/run.log and with `CRAWL_SERVER` and `CRAWL_TOKEN` in its environment, and waits until the script has opened its record.
2. The script calls `POST /api/crawl/start` with its pid. The dashboard closes any record still open whose process is gone, refuses while a run is going on, opens a new record, and answers the rules, the memory of the last 90 days (the postings judged, as ids, and the roles reported), the last exchange rates and whether this is a first run. One transaction.
3. The script searches the boards, and calls `POST /api/crawl/result` with how it ended and what it found. The dashboard stores the run, its boards, its roles and its new postings in one transaction.
4. The scheduler in src/server/crawl/scheduler/ starts with the first request of the process and checks every 30 seconds whether the daily crawl is due. A crawl is due when the schedule is on, the time has come in the time zone of the schedule, and no crawl has started since then today: a dashboard that was not running at the time starts the crawl when it is back. It claims the day with one UPDATE (claimScheduledDay in src/server/db/schedules/), so two instances cannot both start it.

## Endpoints

| Method and path | Body | Answers | Refuses |
|---|---|---|---|
| POST /api/status | key, status (null clears it) and an optional note | the stored entry, or null | 400 for a body over 2000 characters, a key with unexpected characters, a status outside the list, or a role that is not in the history |
| POST /api/settings | section, the id of the boards' switch, of a board or of a general section, and values | the stored values | 400 for a body over 20,000 characters, an unknown section, and values outside the schema, with the first problem as the message |
| POST /api/run | none that is read | the run status | 409 while a run is active; 500 with the reason when the script ended at once or the dashboard has no crawl token |
| GET /api/run-status | none | the latest crawls and the state of the newest one | nothing; it changes nothing |
| POST /api/schedule | isEnabled and time as HH:MM | the schedule, with its time zone | 400 for a body over 200 characters or a time that is not HH:MM |
| GET /api/search/dropped?q= | none; the words are in `q` | the filtered-out roles that match, `{ rows, totalCount }`; nothing for a query shorter than two letters | nothing; it changes nothing |
| POST /api/crawl/start | the pid and the day of the run | the run id, the rules, the memory, the exchange rates | 401 without the crawl token, 503 when the dashboard has none, 409 while a crawl is going on |
| POST /api/crawl/result | the run id, how it ended, and the report of a run that ended well | that it is stored | 401 without the token; 404 for a run that does not exist; 409 for a run that is closed already; 400 for an ok without a report |

A request from another site cannot change anything: Astro's same-origin check refuses a form, and a JSON request needs a preflight that no endpoint answers. State changes are POST only, and no endpoint sets CORS headers. The two crawl endpoints are open only to the shared secret in `CRAWL_TOKEN`; it guards nothing else.

On the server, an endpoint reads its body with readJsonBody and answers with jsonResponse, both in src/server/http.ts. On the browser side, src/core/requests goes through the fetch client in src/core/requests/request/: every status resolves, a body that is not JSON comes back as undefined, because the callers decide by the response code, and a call throws only when the server cannot be reached. Each call validates the answer with Zod before use. The pool (createDatabase in src/server/db/database/) reads a DATE column as its text and a bigint as a number, so a query needs no cast for an id, a count or a day.

## Tests

Unit tests with Vitest, in Node, without a DOM. They cover the utils, the domain rules, the stores, the crawl, the schedule and the script adapters (with a fake spawner). A store test works on a database of its own: `ownTestDatabase()` in src/test/testDatabase.ts makes one per test file on the server named in `TEST_DATABASE_URL`, migrates it and drops it at the end. A test that cannot reach PostgreSQL fails with a message and never skips.

Colour values and undeclared roles in stylesheets are checked by stylelint; src/styles/tokens.test.ts checks the same in .ts, .tsx and the style attributes of .astro files. src/styles/classNames.test.ts checks that a class in a component or page stylesheet starts with the name of its component or page, and that one stylesheet owns each class (global.css classes and the Day print layout are exempt). Both read every file under src, so a new file is covered without being registered.

## Build and run

- `.env` holds `DATABASE_URL`, `CRAWL_TOKEN` and `TEST_DATABASE_URL`; `.env.example` describes them. They are declared in the env schema of astro.config.mjs, which reads a secret at run time and never builds it into the server.
- Start the database with `pnpm db:up` and apply the migrations with `pnpm db:migrate`. A page that cannot reach the database says so and names the first.
- DASHBOARD_DIR is not an environment variable. It is the folder of the project, a build-time constant set in astro.config.mjs and repeated in vitest.config.ts. The built server runs from dist/, where a path relative to the sources would not reach the script, so src/server/crawl/paths/ builds the two paths that remain from it.
- The built server reads HOST and PORT, and does not read `.env`. Start it with HOST set to 127.0.0.1 so it stays local, and with the variables in its environment: `node --env-file=.env dist/server/entry.mjs`, or the platform's variables.
- The scheduler reaches the dashboard at `http://localhost:PORT`, 4321 when PORT is not set. A start from the Run tab gives the script the address that request came to.
- find_jobs.py is started with the first python3 on the PATH of the server, else /usr/bin/python3 (resolvePythonPath in src/server/crawl/commands/).
- Node 22.23.4 or higher is required. The packages and their versions are in package.json.
- Code quality is the setup of the Applyft start repos (FO, GZ), from the rollout plan prettier-husky-tooling-rollout.md, with three differences: pnpm, Astro, and stylelint on plain CSS instead of styled-components.
  - Prettier formats (.prettierrc, prettier-plugin-astro for .astro files). Markdown is left as written: .prettierignore excludes *.md, and the pre-commit hook does not pass it. oxlint lints (.oxlintrc.json): the rules of the former ESLint config (eslint recommended, typescript-eslint recommended, react-hooks recommended-latest with the React Compiler rules, react-refresh) plus the import rules of the start repos, with import/no-cycle an error. no-restricted-imports overrides check the folders: src/core, src/components and src/layouts may not import pg, node:, astro:env/server, @/server, @/test or @/features; the .ts and .tsx files of a feature may not import pg, node:, astro:env/server, @/server or @/test; src/server may not import @/features or @/test; a route and the middleware import a screen only from @/features/<page>, and no non-test file imports @/test. *.test.ts files are exempt. stylelint checks the CSS files and the style blocks of .astro files (postcss-html); a colour is written as long hex in the legacy rgba() notation, as tokens.css and docs/theme.md have it.
  - oxlint reads the frontmatter and the script tags of an .astro file, not its template. The rules of eslint-plugin-astro (deprecated Astro APIs, client:only without a value, set:html with children, exports from a component, define:vars) are not ported: pnpm typecheck compiles every .astro file and fails on an API that was removed.
  - Husky runs two hooks. pre-commit runs lint-staged on the staged files: oxlint --fix, stylelint --fix, then Prettier last, because the fixers rewrite code. commit-msg runs commitlint with the conventional types plus add and update. Both source .husky/node-path.sh, which puts a node installed with nvm, fnm, volta or asdf on the PATH for a Git client that does not load the shell profile.
  - pnpm check:code-quality-setup (tools/check-code-quality-setup.sh) checks a machine: the Node version, the hook wiring, both hooks under a bare PATH, the tool versions, format, lint and stylelint, and a live run of the pre-commit hook on a throwaway file.
  - The commit that formatted the whole codebase is in .git-blame-ignore-revs, and the prepare script sets blame.ignoreRevsFile on every install.
  - .editorconfig sets UTF-8, LF line ends, two-space indentation, a final newline and no trailing whitespace; .gitattributes keeps LF in Git. .nvmrc pins Node 22.
