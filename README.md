# Job search dashboard

Shows the history of the daily shortlist, tracks the application status of each role, and runs the shortlist. One user, on one Mac. Everything it keeps is in a PostgreSQL database.

## Open it

```sh
cp .env.example .env   # once: fill in a password for PostgreSQL and a crawl token
pnpm db:up             # PostgreSQL in Podman
pnpm db:migrate        # the first time, and after a new migration
cd ~/Work/Own\ Projects/job-hunt/dashboard
pnpm start
```

The last command starts a local server on `http://localhost:4321` and opens the browser. Stop it with `q` + Enter, or with `pnpm astro dev stop` from another terminal. It listens on localhost only. A page that cannot reach the database says so and names `pnpm db:up`.

## Pages

| Page | What it is for |
|---|---|
| Today | The inbox: every listed role without a status, newest first. Also a warning when the last run was not today or a board could not be read. |
| Applications | Every role with a status, grouped by status. A role is flagged after seven days in one status. |
| History | A day strip, charts per day, and what each board gave over every day. |
| Search | The listed roles with filters. Typing two or more letters also searches the filtered-out roles and shows why each was dropped. |
| `/day/YYYY-MM-DD` | The report of one day: the roles it listed, the filtered-out roles grouped by reason, and the boards. It prints from the browser with its Print button. |
| Settings | Starts the shortlist, sets the time of the daily run, switches boards on and off, and edits what the script looks for. |

## Running the shortlist

Open Settings and press **Run now**. The page shows that the run is going on, and then how it went: the boards it read, what it found, or why it stopped.

To have the dashboard start it every day, switch **Daily schedule** on and set a time. The dashboard must be running at that time; if it was not, the run starts when it is back.

The shortlist is started by the dashboard and reports back to it, so it cannot be started by hand any more. Two runs never overlap.

## What the script looks for

The search rules are kept in the database, and the Settings page edits the ones that change the results: search terms, location, salary, seniority, languages, CV match and how old a posting may be. `settings/config.json` in the repository is the rules from before the database, kept for reference; the rules in use are rows of the settings table.

## Where the data comes from

- `script/find_jobs.py` is the daily shortlist, a Python script with no packages to install. It takes its rules and the postings already judged from the dashboard, searches the job boards, and reports what it found.
- PostgreSQL holds everything: the runs, the roles each run listed and filtered out, the postings already judged, the statuses and the rules. The dashboard is the only writer.
- `state/run.log` holds everything the runs printed.

## Structure

```
script/       The daily shortlist (Python)
db/           The migrations that make the schema
settings/     The default search rules
tools/        Checks of the development setup
src/
  (In core, server, and the utils and hooks of a feature, each module is a folder named after it: index.ts and its test.)
  core/       Shared code with no UI of its own that may run in the browser: no pg, no node:, no secrets
    constants/  Boards, statuses, limits, routes
    domain/     Rules and calculations on the data
    hooks/      React hooks
    requests/   Every call the browser makes to src/pages/api
    schemas/    Zod schemas of the data and of the API
    state/      The zustand store that several pages share
    utils/      Formatting, search, chart axes
  server/     Code only the server runs: it may use pg, node: and secrets
    db/         PostgreSQL: every SQL statement of the dashboard
    crawl/      Starting find_jobs.py, the daily schedule, the crawl token and its check
    appDatabase.ts  The pool of the process
    http.ts     The JSON helpers of the endpoints
  test/       Shared test data and the database of each test file; only tests import it
  components/   General UI controls and UI used by more than one page, one folder per component
  features/     One folder per page, split by kind
    <page>/     index.ts (the screen), then as far as the page needs them: components/, hooks/, utils/, styles/, and types.ts and constants.ts
  layouts/      The page frame and the tooltip script
  pages/        Routes; each page file only renders its screen
  styles/       Tokens and styles shared by several components
```

Inside a feature, each part goes into the folder of its kind, and the page imports its screen from the feature's `index.ts`. A style or helper used by one shared component lives next to it. Tests sit next to the code they cover. oxlint checks which folder may import which (`.oxlintrc.json`). The map in full, with the tables and what every endpoint answers, is in [docs/architecture.md](docs/architecture.md).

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
| `pnpm check:code-quality-setup` | Check that the formatter, the linters and the Git hooks work on this machine |
| `pnpm test:run` | Run the tests (PostgreSQL must be up) |
| `pnpm build` | Build the production server into `dist/` |

Node 22.23.4 or higher is required (`nvm use 22`, the major in `.nvmrc`).

## Code quality

`pnpm install` also installs the Git hooks (through the `prepare` script) and points `git blame` at `.git-blame-ignore-revs`, so blame skips the commit that formatted the whole codebase. Run `pnpm check:code-quality-setup` after a fresh clone, or when a hook misbehaves.

- **Prettier** formats: `.prettierrc`, with `prettier-plugin-astro` for `.astro` files. Markdown files are left as written.
- **oxlint** lints the TypeScript, the React islands and the scripts of `.astro` files: `.oxlintrc.json`. Import cycles are errors.
- **stylelint** checks the CSS files and the style blocks of `.astro` files: `.stylelintrc.json`.
- **commitlint** checks the commit message: `type: subject`, where the type is one of `add`, `update`, `fix`, `refactor`, `chore`, `docs`, `test`, `style`, `perf`, `build`, `ci`, `revert` or `feat`.
- `.editorconfig` and `.gitattributes` keep UTF-8, LF line ends and two-space indentation.

The pre-commit hook runs oxlint, stylelint and Prettier on the **staged files only**, never on the whole repository, and adds their fixes to the commit. `.husky/node-path.sh` puts a node installed with nvm, fnm, volta or asdf on the PATH, so the hooks also work from a Git client that does not load the shell profile. For a setup it does not cover, export node in `~/.config/husky/init.sh`.

The editor must use the Prettier of the project, not a global one; `.vscode/extensions.json` recommends the extensions.
