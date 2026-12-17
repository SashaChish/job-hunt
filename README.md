# Job search dashboard

Shows the history of the daily shortlist, tracks the application status of each role, and runs the shortlist. One user, on one Mac.

## Open it

```sh
cd ~/Documents/alex/job-search/job-hunt/dashboard
pnpm dashboard
```

This starts a local server on `http://localhost:4321` and opens the browser. Stop it with `q` + Enter, or with `pnpm astro dev stop` from another terminal. It listens on localhost only.

## Pages

| Page | What it is for |
|---|---|
| Today | The inbox: every listed role without a status, newest first. Also a warning when the last run was not today or a board could not be read. |
| Applications | Every role with a status, grouped by status. A role is flagged after seven days in one status. |
| History | A day strip, charts per day, and what each board gave over every day. |
| Search | The listed roles with filters. Typing two or more letters also searches the filtered-out roles and shows why each was dropped. |
| `/day/YYYY-MM-DD` | The report of one day: the same content as the PDF, grouped reasons for the filtered-out roles, and the boards. |
| Settings | Starts the shortlist, sets the time of the daily run, switches boards on and off, and edits what the script looks for. |

## Running the shortlist

Open Settings and press **Run now**. The page shows that the run is going on, and then how it went: the boards it read, what it found, or why it stopped.

To have macOS start it every day, switch **Daily schedule** on and set a time. The page writes a LaunchAgent (a small file in `~/Library/LaunchAgents`), so the run also happens when the dashboard is closed. If the Mac is asleep at that time, the run starts when it wakes.

The same can be done by hand:

```sh
python3 script/find_jobs.py
```

Two runs never overlap: a second one that starts while the first is still going is skipped.

## What the script looks for

`settings/config.json` holds the rules. The Settings page edits the ones that change the results: search terms, location, salary, seniority, languages, CV match and how old a posting may be. Everything in the file can also be edited by hand; the page keeps what it does not edit, such as the addresses of the boards.

## Where the data comes from

- `script/find_jobs.py` is the daily shortlist, a Python script with no packages to install. Run it with `python3 script/find_jobs.py`.
- `settings/config.json` holds what the script looks for: boards, search terms, location, salary floor, seniority and languages.
- `search-result/YYYY-MM-DD.json` is written by `find_jobs.py` on every run. Pages are rendered on request and read these files each time, so a new day shows up without a restart.
- `search-result/YYYY-MM-DD.pdf` is linked from each day page.
- `state/` is the script's own folder: the postings it has already judged, a record of the last 30 runs (`runs.json`), and everything the runs printed (`run.log`).
- `data/applications.json` holds the status and note of each role, with the date the status was set. It is created on the first change and is not under version control.

`state/`, `search-result/` and `data/` are not under version control.

## Structure

```
script/       The daily shortlist (Python)
settings/     What the script looks for
src/
  core/         Code with no UI, shared by every page
    api/        Calls to the server
    constants/  Boards, statuses, limits, routes
    domain/     Rules and calculations on the data
    hooks/      React hooks
    schemas/    Zod schemas of the files and of the API
    script/     Starting find_jobs.py and managing its schedule
    store/      Reading and writing the files on disk
    utils/      Formatting, search, chart axes
  components/   General UI controls and UI used by more than one page, one folder per component
  features/     One folder per page, split by kind
    <page>/     index.ts (the screen), then as far as the page needs them: components/, hooks/, utils/, types/, constants/, styles/
  layouts/      The page frame and the tooltip script
  pages/        Routes; each page file only renders its screen
  styles/       Tokens and styles shared by several components
```

Inside a feature, each part goes into the folder of its kind, and the page imports its screen from the feature's `index.ts`. A style or helper used by one shared component lives next to it. Tests sit next to the code they cover. The map in full, with the data folders and what every endpoint answers, is in [docs/architecture.md](docs/architecture.md).

## Commands

| Command | What it does |
|---|---|
| `pnpm dashboard` | Start the local server and open the browser |
| `pnpm typecheck` | Type-check the project |
| `pnpm lint` | Run ESLint |
| `pnpm test:run` | Run the tests |
| `pnpm build` | Build the production server into `dist/` |

Node 22.23.4 or higher is required (`nvm use 22`).
