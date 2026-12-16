# Job search dashboard

Shows the history of the daily shortlist and tracks the application status of each role. One user, on one Mac.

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

## Where the data comes from

- `script/find_jobs.py` is the daily shortlist, a Python script with no packages to install. Run it with `python3 script/find_jobs.py`.
- `settings/config.json` holds what the script looks for: boards, search terms, location, salary floor, seniority and languages.
- `search-result/YYYY-MM-DD.json` is written by `find_jobs.py` on every run. Pages are rendered on request and read these files each time, so a new day shows up without a restart.
- `search-result/YYYY-MM-DD.pdf` is linked from each day page.
- `state/` is the script's own folder: the postings it has already judged, and one record per run.
- `data/applications.json` holds the status and note of each role, with the date the status was set. It is created on the first change and is not under version control.

`state/`, `search-result/` and `data/` are not under version control.

## Structure

```
script/       The daily shortlist (Python)
settings/     What the script looks for
src/
  core/         Code with no UI, shared by every page
    api/        Calls to the server
    constants/  Statuses, limits, routes
    domain/     Rules and calculations on the data
    hooks/      React hooks
    schemas/    Zod schemas of the files and of the API
    store/      Reading and writing the files on disk
    utils/      Formatting, search, chart axes
  components/   UI used by more than one page, one folder per component
  features/     One folder per page: its screen and the parts only it uses
  layouts/      The page frame and the tooltip script
  pages/        Routes; each page file only renders its screen
  styles/       Tokens and styles shared by several components
```

A style, constant or helper used by one component lives next to it. Tests sit next to the code they cover.

## Commands

| Command | What it does |
|---|---|
| `pnpm dashboard` | Start the local server and open the browser |
| `pnpm typecheck` | Type-check the project |
| `pnpm lint` | Run ESLint |
| `pnpm test:run` | Run the tests |
| `pnpm build` | Build the production server into `dist/` |

Node 22.23.4 or higher is required (`nvm use 22`).
