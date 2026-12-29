# Job search dashboard

Shows the history of the daily job shortlist, tracks the status and the note of each role, and runs the shortlist. One user, on one Mac. Everything it keeps is in a PostgreSQL database.

## Open it

```sh
pnpm install           # also installs the Git hooks
cp .env.example .env   # once: fill in a password for PostgreSQL and a crawl token
pnpm db:up             # PostgreSQL in Podman
pnpm db:migrate        # the first time, and after a new migration
pnpm start
```

`pnpm start` starts a local server on `http://localhost:4321` and opens the browser. Stop it with `q` + Enter, or with `pnpm astro dev stop` from another terminal. Node 22.23.4 or higher is required (`nvm use 22`). A page that cannot reach the database says so and names `pnpm db:up`.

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
| `pnpm test:run` | Run the tests (PostgreSQL must be up), and those of the script (Python 3.9 or later) |
| `pnpm build` | Build the production server into `dist/` |
| `pnpm check:code-quality-setup` | Check that the formatter, the linters and the Git hooks work on this machine |

The pages are described in docs/features/. The map of the project, with its tables and endpoints, is in [docs/architecture.md](docs/architecture.md).
