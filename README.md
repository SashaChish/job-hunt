# Job search dashboard

Shows the history of the daily shortlist, tracks the application status of each role, and runs the shortlist. One user, on one Mac. Everything it keeps is in a PostgreSQL database.

## Open it

```sh
cp .env.example .env   # once: fill in a password for PostgreSQL and a crawl token
pnpm db:up             # PostgreSQL in Podman
pnpm db:migrate        # the first time, and after a new migration
pnpm start
```

`pnpm start` starts a local server on `http://localhost:4321` and opens the browser. It listens on localhost only. Stop it with `q` + Enter, or with `pnpm astro dev stop` from another terminal. Node 22.23.4 or higher is required (`nvm use 22`, the major in `.nvmrc`). A page that cannot reach the database says so and names `pnpm db:up`.

## Pages

| Page | What it is for |
|---|---|
| Inbox | Every listed role without a status, newest first, until it gets one. Also a warning when the last run was not today or a board could not be read. |
| Applications | Every role with a status, grouped by status. A role is flagged after seven days in one status. |
| History | A month calendar of the days, charts per day, and what each board gave over every day. |
| Search | The listed roles with filters. Typing two or more letters also searches the filtered-out roles and shows why each was dropped. |
| `/day/YYYY-MM-DD` | The report of one day: the roles it listed, the filtered-out roles grouped by reason, and the boards. It prints from the browser with its Print button. |
| Settings | Starts the shortlist, sets the time of the daily run, switches boards on and off, and edits what the script looks for. |

## Running the shortlist

Open Settings and press **Run now**. The page shows that the run is going on, and then how it went. To have the dashboard start it every day, switch **Daily schedule** on and set a time: the dashboard must be running at that time, and if it was not, the run starts when it is back. The shortlist is started only by the dashboard and reports back to it, so it cannot be started by hand. Two runs never overlap.

## What the script looks for

The search rules are kept in the database, and the Settings page edits the ones that change the results. The Boards tab decides which boards are read and what each is asked for. The General tab edits the role to look for, then where the role may be, the pay, the level, the languages, the CV skills, how old a posting may be and the companies to skip.

The role starts from a role family on the General tab (frontend, backend, full-stack, mobile, data, DevOps, QA, and others), so any IT role can be set from the page. The words of each board are not typed: a level, a language and a region are ticked, and the categories of a board are picked from its own list. A save that changes a rule makes the next run judge again the postings that were dropped before it.

## Where the data comes from

- `script/find_jobs.py` is the daily shortlist, a Python script with no packages to install. It takes its rules and the postings already judged from the dashboard, searches the job boards, and reports what it found.
- PostgreSQL holds everything: the runs, the roles each run listed and filtered out, the postings already judged, the statuses and the rules. The dashboard is the only writer.
- `logs/run.log` holds everything the runs printed.

The map of the project, with its tables and what every endpoint answers, is in [docs/architecture.md](docs/architecture.md).

## Commands

| Command | What it does |
|---|---|
| `pnpm start` | Start the local server and open the browser |
| `pnpm db:up` | Start PostgreSQL in Podman |
| `pnpm db:down` | Stop PostgreSQL |
| `pnpm db:migrate` | Apply the migrations in `db/migrations` |
| `pnpm db:console` | Open psql on the database |
| `pnpm typecheck` | Type-check the project |
| `pnpm lint` | Lint with oxlint (`pnpm lint:fix` fixes what it can) |
| `pnpm format` | Format the code with Prettier (`pnpm format:check` only reports) |
| `pnpm stylelint` | Check the CSS files and the style blocks of `.astro` files (`pnpm stylelint:fix` fixes what it can) |
| `pnpm test:run` | Run the tests (PostgreSQL must be up), and those of the rules of the script (Python 3.9 or later) |
| `pnpm build` | Build the production server into `dist/` |
| `pnpm check:code-quality-setup` | Check that the formatter, the linters and the Git hooks work on this machine |

## Code quality

`pnpm install` also installs the Git hooks and points `git blame` at `.git-blame-ignore-revs`. Prettier, oxlint and stylelint each hold their config in a file at the root, and commitlint checks the commit message as `type: subject`. The pre-commit hook runs them on the staged files only. Run `pnpm check:code-quality-setup` after a fresh clone, or when a hook misbehaves. The editor must use the Prettier of the project; `.vscode/extensions.json` recommends the extensions.
