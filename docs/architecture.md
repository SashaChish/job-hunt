# Architecture

The map of the dashboard: its folders, its data, its endpoints and its build. CLAUDE.md holds the decisions, the rules under .claude/rules/ hold what a change must keep, the theme is in [theme.md](theme.md), and each page of the dashboard has one in [features/](features/).

## The folders

- `script/`: find_jobs.py with its modules: boards/ (a reader per board, one module each, with what they share in common.py and career.py), sources.py (the list of the boards and the settings a run needs), matching.py (the rules), pay.py (the rules of pay: reading a figure and converting it to PLN a month) and vocab.py (the words of levels, languages, regions, technologies, pay periods and currencies); and crawl_api.py, its two calls to the dashboard.
- `db/migrations/`: the schema, one SQL file per change, applied by dbmate. `compose.yml`: PostgreSQL in Podman. `.env`: the secrets and the address of the database; `.env.example` says what each line is. Neither `.env` nor the database is under version control.
- `logs/run.log`: everything find_jobs.py prints, appended by the dashboard.
- `src/core/`: shared code with no UI of its own that may run in the browser, in constants, domain, hooks, schemas, requests, state and utils. `requests/` holds every call the browser makes to the endpoints, `schemas/` the Zod schemas the types are derived from, and `state/` the zustand store.
- `src/server/`: code only the server runs. `db/` holds every SQL statement, in days, applications and settings for the pages, and in crawls and schedules for a crawl. `crawl/` starts find_jobs.py, schedules the daily crawl and checks the crawl token; everything there takes its dependencies as parameters, so the tests use a fake spawner. `appDatabase.ts` is the one pool of the process, and `http.ts` holds the JSON helpers of the endpoints.
- `src/components/`: one folder per component: the general controls, the UI that more than one page uses, such as MatchCard and JobLinks, and SideNav, the navigation of every page.
- `src/features/<page>/`: one folder per page, split by kind (.claude/rules/placement.md).
- `src/layouts/`: BaseLayout.astro, the head and the page frame, which places the navigation and the snackbar on every page, and tooltip.ts, the one page script.
- `src/pages/`: the routes. A page file renders the screen of its feature, `day/[date].astro` is the day page, `settings/` holds the three tabs of Settings, and `api/` holds the endpoints.
- `src/styles/`: tokens.css, the theme, and global.css, the styles shared by several components.
- `src/test/`: the shared test data and the database of each test file.
- `tools/`: check-code-quality-setup.sh, behind pnpm check:code-quality-setup.

## A page

A screen is an .astro file that wraps itself in BaseLayout, reads what it needs from the database, and renders the page as HTML. Its interactive parts are React islands with `client:load`. Every page is rendered on request and reads the database on every request.

A screen takes the pool from appDatabase() and the person from currentUserId() and passes both to the store functions, so a test calls the same functions with a database of its own. `src/middleware.ts` renders each page to its end first, and when the database cannot be used it answers a page with one sentence that names the command that helps, and an endpoint with the same sentence as JSON.

## The data

| Table | What it holds |
|---|---|
| `users` | an account. One row, the owner, until accounts exist |
| `settings` | the search rules, one row per section and per board that has settings of its own; the last exchange rates; and when the rules last changed |
| `schedules` | whether the daily crawl is on, its time and time zone, and when a scheduled crawl last started |
| `runs` | one crawl: its day, start, end, pid, lease, when it read the rules, outcome and counts |
| `run_boards`, `run_unread` | what each board gave in one run, and which boards could not be read |
| `matches`, `rejections` | the roles a run listed and filtered out, each one JSON entry; a filtered-out role names the rule that dropped it. `matches.role_key` is a column PostgreSQL computes from the entry |
| `postings` | the postings already judged, with the verdict, the reason and `judged_at`, the time it was last judged |
| `reported_roles` | the roles reported before, and the day each was reported on |
| `applications` | the status and the note of each role; a role whose status was cleared keeps its note with no status |

Every table that belongs to a person is keyed by `user_id`; until accounts exist, `currentUserId()` in src/server/db/users/ gives the one person.

The search rules are declared once for the page: the sections in RULE_SECTIONS (src/core/schemas/ruleSections/), which are the role looked for and then location, pay, level, languages, CV skills, freshness and companies; the settings of each board in src/core/schemas/boards/, where a board declares its search, at most its companies, and the general fields a run also asks it for. No rule is the word of a board: the page offers levels, languages and regions as chips (src/core/constants/), and the categories a board accepts, while script/vocab.py knows how each board, each title and each ad spells them. src/core/utils/wordKey is the spelling key of a word, which is spell_key in script/vocab.py; the test of one runs the other on the same words. The role families the Role section starts from are in src/core/constants/rolePresets.ts.

A day is not stored: `foldDay()` (src/core/domain/dayReport/) folds it from the runs of that day that ended well. A role is identified by roleKey(identity) (src/core/domain/roleKey/). The loaders in src/server/db/days/ fold a day in one query, with its runs, boards, matches and, where needed, its filtered-out roles as JSON lists. loadDayHeads() and countRejectedByDayAndBoard() fold the whole history, so each result is kept in memory per person and folded again only when the count or the newest id of the runs that ended well changes; the signature is read on every request.

| Loader in src/server/db/days/ | Reads | Used by |
|---|---|---|
| `loadDayHeads(db, userId)` | every day without its filtered-out roles (`DayHead`), newest first, and the days that could not be read or were read without a malformed match | Inbox, Applications, Search, History |
| `loadDay(db, userId, date)` | one date with everything but a malformed entry, which it names, or why it could not be read | the Day page |
| `adjacentDates(db, userId, date)` | the dates before and after with a run that ended well | the Day page |
| `countRejectedByDayAndBoard(db, userId)` | how many roles each board filtered out on each day; a role dropped by the title rule is left out | History |
| `searchRejections(db, userId, query)` | the filtered-out roles that match a query, newest first, at most `REJECTED_SEARCH_LIMIT`, with the count of all | GET /api/search/dropped |

What a change to the data must keep is in .claude/rules/data.md.

## How a crawl runs

find_jobs.py is a client of the dashboard and keeps nothing itself.

1. The Run tab, or the scheduler, calls startRun in src/server/crawl/runStart/. It opens the record of the run (openRun in src/server/db/runs/) as `starting`, with a lease of its own, and refuses while another run is going on; an open record whose process is gone is closed as interrupted, and a unique index keeps one open record a user. It starts the process on its own, with its output in logs/run.log and with `CRAWL_SERVER`, `CRAWL_TOKEN`, `CRAWL_RUN_ID` and `CRAWL_RUN_LEASE` in its environment, notes its pid, and waits until the script has claimed the record. A start that ends before the claim closes the record as failed, with the last line the script printed.
2. The script calls `POST /api/crawl/start` with its run id, lease, pid and day. In one transaction the dashboard claims the record, notes when the run read the rules, and answers the rules, the memory of the last 90 days (`CRAWL_MEMORY_DAYS` in src/core/constants/crawl.ts), the last exchange rates and whether this is a first run. A posting dismissed before the search rules last changed is sent as judged again (`memory.rejudged`) instead of dismissed, so the run judges it once more.
3. The script searches the boards and calls `POST /api/crawl/result` with its run id and lease, how it ended and what it found. The dashboard stores the run, its boards, its roles and its new postings in one transaction, and stamps the postings with the time the run read the rules. A SIGTERM ends the run as interrupted.
4. The scheduler in src/server/crawl/scheduler/ starts with the first request of the process and checks every 30 seconds whether the daily crawl is due: the schedule is on, the time has come in the time zone of the schedule since the schedule was last switched on or moved, and no crawl has started since then today. A dashboard that was not running at the time starts the crawl once a request reaches it again, since the scheduler starts with the first request.

## Endpoints

| Method and path | Body | Answers | Refuses |
|---|---|---|---|
| POST /api/status | key, and a status (null clears it), a note, or both; what is left out stays as it is | the stored entry, or null when the role has neither a status nor a note | 400 for a body over 2000 characters, a key with unexpected characters, a status outside the list, or a role that is not in the history |
| POST /api/settings | section, the id of the boards' switch, of a board or of a general section, values, and expected, the section as the page last read or saved it | the stored values | 400 for a body over 20,000 characters, an unknown section, and values outside the schema, with the first problem as the message; 409 when the stored section is no longer expected, as after a save from another tab |
| POST /api/run | none that is read | the run status | 409 while a run is active; 500 with the reason when the script ended at once or the dashboard has no crawl token |
| GET /api/run-status | none | the latest crawls and the state of the newest one | nothing; it changes nothing |
| POST /api/schedule | isEnabled and time as HH:MM | the schedule, with its time zone | 400 for a body over 200 characters or a time that is not HH:MM |
| GET /api/search/dropped?q= | none; the words are in `q` | the filtered-out roles that match, `{ rows, totalCount }`; nothing for a query shorter than two letters | nothing; it changes nothing |
| POST /api/crawl/start | the run id and lease the run was started with, its pid and its day | the run id, the rules, the memory, the exchange rates | 401 without the crawl token, 503 when the dashboard has none, 400 with the field at fault, 404 for a run that does not exist, 403 for another lease, 409 for a run claimed already |
| POST /api/crawl/result | the run id and lease, how it ended, and the report of a run that ended well | that it is stored | 401 without the token; 400 with the field at fault, an ok without a report included; 404 for a run that does not exist; 403 for another lease; 409 for a run that is closed already |

## Build and run

- src/middleware.ts answers 403 to a request whose Host is not localhost, 127.0.0.1 or [::1], on any port, so a site whose DNS record points at this machine cannot use the dashboard from a browser.
- `.env` holds `DATABASE_URL`, `CRAWL_TOKEN` and `TEST_DATABASE_URL`. They are declared in the env schema of astro.config.mjs, which reads a secret at run time and never builds it into the server.
- DASHBOARD_DIR is not an environment variable. It is the folder of the project, a build-time constant set in astro.config.mjs and repeated in vitest.config.ts. The built server runs from dist/, where a path relative to the sources would not reach the script, so src/server/crawl/paths/ builds the two paths that remain from it.
- The built server reads HOST and PORT. The script reaches the dashboard at the origin of the request that started it, else the last origin a request reached, else `http://localhost:PORT`, 4321 when PORT is not set. Only the dev server gives the address a request came to: a built server sees every request at `http://localhost:PORT`, whatever its Host header, because Astro trusts no Host without security.allowedDomains.
- find_jobs.py is started with the first python3 on the PATH of the server, else /usr/bin/python3.
