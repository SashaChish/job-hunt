# Architecture

How the dashboard is built: where code and data live, how a page is put together, and what the server answers. CLAUDE.md holds the decisions of the project, and the rules under .claude/rules/ hold what a change must keep. This page holds the map and the reasons. The theme has a page of its own in [theme.md](theme.md), and each page of the dashboard has one in [features/](features/).

## The folders

- `script/`: find_jobs.py with its modules sources.py, matching.py and report.py, the daily shortlist. It is stdlib-only Python and must run on Python 3.9.
- `settings/config.json`: what find_jobs.py looks for, read at the start of every run.
- `state/`: the script's own folder, not under version control. seen.json remembers the postings already judged, runs.json holds the last 30 runs, find_jobs.lock keeps two runs apart, and run.log holds what the runs printed.
- `search-result/`: the day files and PDFs written by find_jobs.py, one JSON and one PDF per day, not under version control.
- `data/applications.json`: status, note and date per role. It is written by the dashboard and is not under version control.
- `src/core/`: code with no UI, shared by every page.
  - `api/`: the calls from the browser to the server: saveStatus, saveRuleSection, saveSchedule and runJob. http.ts holds the JSON helpers of the endpoints, and request.ts those of the browser calls.
  - `constants/`: statuses, boards, schedule, follow-up limit, limits, routes.
  - `domain/`: rules and calculations on the data: roles, history, board yield, rejection groups, follow-up dates and the state of the latest run.
  - `hooks/`: useApplications, which edits statuses and notes and saves every change.
  - `schemas/`: Zod schemas of the day files, the status file, the status request, the editable keys of settings/config.json (ruleSections.ts), the run records, and the notice a Snackbar hands to the next page (snackbarSchema.ts). Types are derived from them.
  - `script/`: starting find_jobs.py (runStart.ts), its launchd schedule (schedule.ts) and the one runner of external commands (commands.ts). Everything there takes its dependencies as parameters, so the tests use a temporary folder and fakes.
  - `store/`: reading and writing files on disk. loadDashboardData() in dashboardData.ts is what pages call.
  - `state/`: the zustand store that several pages share, in slices. The store is useAppStore in index.ts; createAppStore.ts builds it, snackbarSlice.ts holds the notice and its actions, and snackbarStorage.ts is what goes to session storage and comes back.
  - `utils/`: formatting, search, chart axes, and the preference of the side panel (navPreference.ts).
- `src/components/`: one folder per component. General UI controls: Button, Checkbox, TextField, NumberField, PillInput, StatusSelect, SortHeader, PillLink, ErrorNotice, SaveMessage, Snackbar. UI used by more than one page: MatchCard, JobLinks. The navigation of every page: SideNav.
  - PillInput edits a list of short entries as pills: click one to edit it, its cross removes it, and the field at the end adds one (Enter, a comma, or a pasted list).
- `src/features/`: one folder per page: today, applications, history, search, day, settings. Each holds an index.ts and, as far as the page needs them, the folders components, hooks, utils, types, constants and styles.
- `src/layouts/`: BaseLayout.astro, the head and the page frame, which places the navigation and the snackbar on every page, and tooltip.ts, the one page script.
- `src/pages/`: the routes.
  - `index.astro`, `applications.astro`, `history.astro` and `search.astro`: Today, Applications, History and Search. A page file renders the screen of its feature.
  - `day/[date].astro`: the day page.
  - `settings/index.astro` and `settings/[tab].astro`: the tabs of the Settings page. index.astro is the Run tab at /settings; [tab].astro is one rule section each.
  - `api/status.ts`: the POST endpoint that saves one status change. `api/settings.ts`, `run.ts`, `run-status.ts` and `schedule.ts`: the endpoints of the Settings page.
  - `pdf/[date].ts`: serves the PDF of a day.
- `src/styles/global.css`: styles shared by several components: the page frame, cards, notices, tables and form controls. `src/styles/tokens.css`: the theme.
- `docs/`: this page, theme.md, and one page per feature.

## The alias

`@/` stands for `src/`. The alias is set in tsconfig.json, which Astro reads, and repeated in vitest.config.ts.

Where a new part goes is a rule, in `.claude/rules/placement.md`, which Claude Code loads for any file under src/.

## A page

A page file in src/pages is a route and nothing more: it renders the screen of its feature. The screen is an .astro file that wraps itself in BaseLayout, reads the data it needs from disk, and renders the page as HTML. The interactive parts are React islands with `client:load`.

| Island | Placed by | What it does |
|---|---|---|
| SideNav, Snackbar | BaseLayout.astro | the navigation of every page, and the one snackbar |
| StatusControl | MatchCard.astro | the status and the note of one role |
| ApplicationsBoard | ApplicationsScreen.astro | the roles with a status, grouped by status |
| SearchBoard | SearchScreen.astro | the filters, the sorting and the rows |
| RunControl, ScheduleControl | SettingsScreen.astro, on the Run tab | starting a run, and the daily schedule |
| RuleSectionCard | SettingsScreen.astro, on a rule tab | the form of one section |

- Every page is rendered on request and reads the data files on every request, so a new day shows up without a build or a restart.
- day/[date].astro and settings/[tab].astro look their data up in the page file itself, because Astro.rewrite works only there (CLAUDE.md, under Gotchas).

### The frame

The navigation is the side panel SideNav. Closed, it is a rail as wide as the toggle: the icons sit under the toggle, and its surface ends at the last icon. Open, it shows the labels. From 721px it pushes the page to the right; below that the open panel lies over the page and closes when a route is chosen. Whether it is open is kept in the cookie navPreference, which BaseLayout reads, so a page is rendered in the right layout from the start.

BaseLayout also renders the Snackbar. A notice stays when the page changes, with the time it had left, because the store keeps it in session storage. The storage is per tab, so a notice never turns up in another tab. An action that links to a page is kept; one that runs a function of its page is not.

### Shared state

The store that several pages share is one zustand store with slices: `useAppStore` in src/core/state/index.ts. `createAppStore(getStorage)` in createAppStore.ts builds it out of the slices, one file per slice, so a new piece of shared state is a new slice file joined to the others there. `snackbarSlice.ts` is the slice of today. It holds the notice and its actions. The store counts a notice down and ends it, so it ends on time also on a page that has no snackbar. The rule for a store is in .claude/rules/ui.md.

## The data

| Path | What it holds | Written by | Under version control |
|---|---|---|---|
| `search-result/YYYY-MM-DD.json` and `.pdf` | the shortlist of one day | find_jobs.py | no |
| `data/applications.json` | status, note and date per role | the dashboard | no |
| `state/seen.json` | the postings already judged | find_jobs.py | no |
| `state/runs.json` | the last 30 runs | find_jobs.py | no |
| `state/run.log` | what the runs printed | find_jobs.py | no |
| `settings/config.json` | what the script looks for | the Settings page, or by hand | yes |

What a change to the data must keep is in .claude/rules/data.md.

### Roles and statuses

- A role is identified by roleKey(identity) in src/core/domain/roleKey.ts: company, title words and level. One role found on several boards or days gets the same key.
- The statuses are saved, applied, reply, interview, offer, rejected and not interested, in that order. An entry of data/applications.json holds status, note, since and updated.
- A role is flagged for follow-up after seven days in one waiting status: saved, applied, reply or interview (FOLLOW_UP_AFTER_DAYS in src/core/constants/followUp.ts).
- A file that is not in the expected shape gives a problem instead of data, and the page shows the problem.

### The rule keys of settings/config.json

The keys the Settings page may edit are declared once, in RULE_SECTIONS in src/core/schemas/ruleSections.ts, and the page, the store and the endpoint are built from that list. The rest of the file is left to the script and to a hand that edits it.

## What the script leaves behind, and how it starts

find_jobs.py keeps its memory in state/ and takes a lock, so that two runs never overlap. Each run is recorded in state/runs.json with started_at, pid, ended_at, outcome and detail. ended_at stays empty while the run is open.

- A record is open while its outcome is running. The dashboard counts an open record as interrupted when its pid is gone or when it is an hour old, so a reused pid cannot block the page for good (runStateOf in src/core/domain/scriptRun.ts).
- The Run tab starts the script through POST /api/run. startRun in src/core/script/runStart.ts refuses while a run is going on, starts the process on its own with its output in state/run.log, so that it outlives a reload of the dev server, and waits until the script has written its record, so that the page is never told of a run that never began. A script that ends before it records itself is reported with the last line it printed.
- The daily schedule is a LaunchAgent, local.jobhunt.find-jobs.plist in ~/Library/LaunchAgents (SCHEDULE_LABEL in src/core/constants/schedule.ts). launchd starts the interpreter by absolute path, so the agent keeps the python3 it was written with. schedule.ts writes the file through a temporary one, loads it with launchctl, and reads back how macOS holds it.

## Endpoints

| Method and path | Body | Answers | Refuses |
|---|---|---|---|
| POST /api/status | key, status (null clears it) and an optional note | the stored entry, or null | 400 for a body over 2000 characters, a key with unexpected characters, a status outside the list, or a role that is not in the history |
| POST /api/settings | section and values | the stored values | 400 for a body over 20,000 characters, an unknown section, and values outside the schema, with the first problem as the message |
| POST /api/run | none that is read | the run status | 409 while a run is active; 500 with the reason when the script ended at once |
| GET /api/run-status | none | the latest runs and the state of the newest one | nothing; it changes nothing |
| POST /api/schedule | isEnabled and time as HH:MM | how macOS holds the schedule | 400 for a body over 200 characters or a time that is not HH:MM; 409 while a run is active, because replacing the job would end a run that launchd started |
| GET /pdf/YYYY-MM-DD | none | the PDF of that day | 404 when there is none |

A request from another site cannot change anything: Astro's same-origin check refuses a form, and a JSON request needs a preflight that no endpoint answers. State changes are POST only, and no endpoint sets CORS headers.

On the server, an endpoint reads its body with readJsonBody and answers with jsonResponse, both in src/core/api/http.ts. On the browser side, src/core/api goes through the axios client in request.ts: every status resolves, because the callers decide by the response code, and a call throws only when the server cannot be reached. Each call validates the answer with Zod before use.

## Tests

Unit tests with Vitest, in Node, without a DOM. They cover the utils, the domain rules, the stores (with a temporary folder), the script adapters (with a fake command runner or spawner) and the pure parts of the today, search and settings features.

The guard src/styles/tokens.test.ts reads every source file under src except test files, so a new stylesheet is covered without being registered.

## Build and run

- No environment variable is needed for development.
- DASHBOARD_DIR is not an environment variable. It is the folder of the project, a build-time constant set in astro.config.mjs and repeated in vitest.config.ts. The built server runs from dist/, where a path relative to the sources would not reach the data, so src/core/store/paths.ts builds every path from it.
- The built server reads HOST and PORT. Start it with HOST set to 127.0.0.1 so it stays local.
- find_jobs.py is started with the first python3 on the PATH of the server, else /usr/bin/python3 (resolvePythonPath in src/core/script/commands.ts).
- Node 22.23.4 or higher is required. The packages and their versions are in package.json.
- Formatting: there is no Prettier. .editorconfig sets UTF-8, LF line ends, two-space indentation, a final newline and no trailing whitespace.
