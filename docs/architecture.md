# Architecture

The map of the dashboard: its folders, its data, its endpoints and its build. CLAUDE.md holds the decisions, the rules under .claude/rules/ hold what a change must keep, the theme is in [theme.md](theme.md), and each page of the dashboard has one in [features/](features/).

## The folders

- `script/`: find_jobs.py with its modules: boards/ (a reader per board, with what they share in common.py and career.py), sources.py (the list of the boards), career_pool.py (the refresh of the companies of the career pages), matching.py (the rules), pay.py (the rules of pay), vocab.py (the words of a board, a title and an ad) and run_clock.py (the time of a run, and the sleep of the Mac); and crawl_api.py, its two calls to the dashboard.
- `db/migrations/`: the schema, one SQL file per change, applied by dbmate. `compose.yml`: PostgreSQL in Podman. `.env`: the secrets and the address of the database; `.env.example` says what each line is. Neither `.env` nor the database is under version control.
- `logs/run.log`: everything find_jobs.py prints, appended by the dashboard.
- `src/core/`: shared code with no UI of its own that may run in the browser, in constants, domain, hooks, schemas, requests, state and utils. `requests/` holds the calls to the endpoints, `schemas/` the Zod schemas the types are derived from, and `state/` the zustand store.
- `src/server/`: code only the server runs. `db/` holds every SQL statement, in days, roleStatuses and settings for the pages, and in runs, crawls and schedules for a crawl. `crawl/` starts find_jobs.py, schedules the daily crawl and guards the crawl token; everything there takes its dependencies as parameters, so the tests use a fake spawner. `appDatabase.ts` is the one pool of the process, and `http.ts` holds the JSON helpers of the endpoints.
- `src/components/`: one folder per component: the general controls, the UI that more than one page uses, such as Card, MatchCard and Icons, and SideNav, the navigation of every page.
- `src/features/<page>/`: one folder per page, split by kind (.claude/rules/placement.md).
- `src/layouts/`: BaseLayout.astro, the head and the page frame, which places the navigation and the snackbar on every page, and tooltip.ts, the one page script.
- `src/pages/`: the routes. A page file renders the screen of its feature, `day/[date].astro` is the day page, `settings/` holds the three tabs of Settings, and `api/` holds the endpoints.
- `src/styles/`: tokens.css, the theme, and global.css, the styles shared by several components.
- `src/test/`: the shared test data and the database of each test file.
- `tools/`: check-code-quality-setup.sh, behind pnpm check:code-quality-setup.

## A page

A screen is an .astro file that wraps itself in BaseLayout, reads what it needs from the database, and renders the page as HTML. Its interactive parts are React islands with `client:load`. Every page is rendered on request and reads the database on every request.

## The data

| Table | What it holds |
|---|---|
| `users` | an account. One row, the owner, until accounts exist |
| `settings` | the search rules, one row per section; the role presets, which no run reads; the last exchange rates; and when the rules last changed |
| `career_companies`, `career_probes` | the companies of each career page, proposed, followed or hidden, with what the last check found; and the names a run tried on the platforms |
| `schedules` | whether the daily crawl is on, its time and time zone, when it was last switched on or moved, and when a scheduled crawl last started |
| `runs` | one crawl: its day, start, end, pid, lease, when it read the rules, outcome, counts and whether the Mac slept |
| `run_boards`, `run_unread` | what each board gave in one run, and which boards could not be read |
| `matches`, `rejections` | the roles a run listed and filtered out, each one JSON entry; a filtered-out role names the rule that dropped it. `matches.role_key` is a column PostgreSQL computes from the entry |
| `postings` | the postings already judged, with the verdict, the reason and `judged_at`, the time it was last judged |
| `reported_roles` | the roles reported before, and the day each was reported on |
| `role_statuses` | the status and the note of each role, one role status; a role whose status was cleared keeps its note with no status |

Every table that belongs to a person is keyed by `user_id`; until accounts exist, `currentUserId()` in src/server/db/users/ gives the one person.

A day is not a table: it is folded from the runs of that day that ended well, by foldDay() (src/core/domain/dayReport/) and the loaders in src/server/db/days/.

| Loader in src/server/db/days/ | Reads | Used by |
|---|---|---|
| `loadDayHeads(db, userId)` | every day without its filtered-out roles (`DayHead`), newest first | Dashboard, Review, Search, History |
| `loadDay(db, userId, date)` | one date with everything | the Day page |
| `adjacentDates(db, userId, date)` | the dates before and after with a run that ended well | the Day page |
| `countRejectedByDayAndBoard(db, userId)` | how many roles each board filtered out on each day | History |
| `searchRejections(db, userId, query)` | the filtered-out roles that match a query, at most `REJECTED_SEARCH_LIMIT`, with the count of all | GET /api/search/dropped |

What a change to the data must keep is in .claude/rules/data.md.

## How a crawl runs

find_jobs.py is a client of the dashboard and keeps nothing itself.

1. Run now, or the scheduler, calls startRun in src/server/crawl/runStart/. The dashboard opens the run record with a lease of its own, then starts the process, and refuses while another run is going on.
2. The script calls `POST /api/crawl/start` with its run id and lease. The dashboard claims the record, notes when the run read the rules, and answers the rules, the memory of the last 90 days (`CRAWL_MEMORY_DAYS` in src/core/constants/crawl.ts), the exchange rates, whether this is a first run, and careerPool: the companies to try on the career pages and the pages to check again.
3. The script searches the boards and calls `POST /api/crawl/result` with how it ended and what it found. The dashboard stores the run, its boards, its roles, its new postings and the career pages it found or checked in one transaction.
4. The scheduler in src/server/crawl/scheduler/ checks every 30 seconds whether the daily crawl is due (.claude/rules/data.md), and starts one only once the Mac has been awake for three minutes (docs/features/settings.md).

## Endpoints

| Method and path | Answers | Refuses |
|---|---|---|
| POST /api/status | the stored role status, or null when the role has neither a status nor a note | 400 for a role that is not in the history |
| POST /api/settings | the stored values, and the role presets when the change names a role | 409 when the stored section is no longer the one the page last read; 400 for a role that cannot be stored |
| POST /api/role-presets/remove | the stored role presets | 400 for a role that is not one of the owner's own |
| POST /api/career-companies/state, /add | the stored company | 400 for a board that is not a career page, a malformed token, or a company the board does not hold |
| POST /api/run | the run status | 409 while a run is active |
| GET /api/run-status | the latest crawls and the state of the newest one | nothing; it changes nothing |
| POST /api/schedule | the schedule, with its time zone | 400 for a time that is not HH:MM |
| GET /api/search/dropped?q= | the filtered-out roles that match, `{ rows, totalCount }` | nothing for a query shorter than two letters |
| POST /api/crawl/start | the rules, the memory of the crawl and the exchange rates | 401 without the crawl token, 403 for another lease, 409 for a run claimed already |
| POST /api/crawl/result | that the report is stored | 401 without the token, 403 for another lease, 409 for a run that is closed already |

## Build and run

- `.env` holds `DATABASE_URL`, `CRAWL_TOKEN` and `TEST_DATABASE_URL`. They are declared in the env schema of astro.config.mjs, which reads a secret at run time and never builds it into the server.
- DASHBOARD_DIR is not an environment variable. It is the folder of the project, a build-time constant set in astro.config.mjs and repeated in vitest.config.ts. The built server runs from dist/, where a path relative to the sources would not reach the script, so src/server/crawl/paths/ builds the two paths that remain from it.
- src/middleware.ts answers 403 to a request whose Host is not localhost, 127.0.0.1 or [::1], on any port, so a site whose DNS record points at this machine cannot use the dashboard from a browser.
- The script reaches the dashboard at the origin of the request that started it, else the last origin a request reached, else `http://localhost:PORT`. Only the dev server gives the address a request came to: a built server sees every request at `http://localhost:PORT`, because Astro trusts no Host without security.allowedDomains.
