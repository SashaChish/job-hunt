import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { Pool } from 'pg';
import { afterAll, beforeAll } from 'vitest';
import { describeError } from '@/core/utils/errors';
import { createDatabase, type Queryable } from '@/server/db/database';

const MIGRATIONS_DIR = join(DASHBOARD_DIR, 'db', 'migrations');
const DBMATE = join(DASHBOARD_DIR, 'node_modules', '.bin', 'dbmate');
const ENV_FILE = join(DASHBOARD_DIR, '.env');
const TEST_DATABASE_NAME_PREFIX = 'jobhunt_test_';
/** A test database is named after the process that made it, so one whose process is gone is known as left behind. */
const TEST_DATABASE_NAME = new RegExp(`^${TEST_DATABASE_NAME_PREFIX}(\\d+)_[0-9a-f]{6}$`);
/** The database every PostgreSQL server has. */
const MAINTENANCE_DATABASE = 'postgres';
/** Making and migrating a database takes longer than a test may. */
const DATABASE_SETUP_TIMEOUT_MS = 30000;
const DBMATE_TIMEOUT_MS = 20000;

export const DATABASE_DOWN_MESSAGE =
  'PostgreSQL cannot be reached. Start it with pnpm db:up, then run the checks again.';

export interface TestDatabase {
  readonly pool: Pool;
  readonly connectionString: string;
}

/** The server the test databases are made on: from the environment first, then from .env. */
const testServerUrl = (): string => {
  const fromFile = existsSync(ENV_FILE)
    ? parseEnv(readFileSync(ENV_FILE, 'utf8')).TEST_DATABASE_URL
    : undefined;
  const url = process.env.TEST_DATABASE_URL ?? fromFile;
  if (url === undefined)
    throw new Error('TEST_DATABASE_URL is not set. Copy .env.example to .env and fill it in.');
  return url;
};

/** A pool on `url` that answers, or an error that says how to start PostgreSQL. The pool is closed when it does not answer. */
const connect = async (url: string): Promise<Pool> => {
  const pool = createDatabase(url);
  try {
    await pool.query('select 1');
    return pool;
  } catch (error) {
    await pool.end();
    throw new Error(`${DATABASE_DOWN_MESSAGE} (${describeError(error)})`, { cause: error });
  }
};

/** Applies every migration that is not applied yet. dbmate makes the database first when it does not exist. */
const migrate = (databaseUrl: string): Promise<void> =>
  new Promise((resolve, reject) => {
    const args = [
      '--no-dump-schema',
      '--url',
      databaseUrl,
      '--migrations-dir',
      MIGRATIONS_DIR,
      'up',
    ];
    execFile(
      DBMATE,
      args,
      { cwd: DASHBOARD_DIR, timeout: DBMATE_TIMEOUT_MS },
      (error, stdout, stderr) => {
        if (error === null) {
          resolve();
          return;
        }
        const output = [stdout, stderr]
          .filter((text) => text.trim() !== '')
          .join('\n')
          .trim();
        reject(new Error(output === '' ? error.message : output));
      },
    );
  });

const isProcessAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error instanceof Error && 'code' in error && error.code === 'EPERM';
  }
};

/** The process that made a test database, or undefined for a name of another shape, which is never dropped. */
export const ownerPidOf = (databaseName: string): number | undefined => {
  const pid = TEST_DATABASE_NAME.exec(databaseName)?.[1];
  return pid === undefined ? undefined : Number(pid);
};

/**
 * Drops the test databases of processes that are gone: a run stopped before afterAll leaves its databases behind. Two
 * test files may drop the same one at once, and the one that loses leaves it to the other.
 */
const dropLeftDatabases = async (server: Pool): Promise<void> => {
  const { rows } = await server.query<{ name: string }>(
    'select datname as name from pg_database where starts_with(datname, $1)',
    [TEST_DATABASE_NAME_PREFIX],
  );
  for (const { name } of rows) {
    const pid = ownerPidOf(name);
    if (pid === undefined || isProcessAlive(pid)) continue;
    await server.query(`drop database if exists "${name}" with (force)`).catch(() => undefined);
  }
};

const createTestDatabase = async (): Promise<TestDatabase> => {
  const serverUrl = testServerUrl();
  const server = await connect(serverUrl);
  const databaseUrl = new URL(serverUrl);
  databaseUrl.pathname = `/${TEST_DATABASE_NAME_PREFIX}${process.pid}_${randomBytes(3).toString('hex')}`;
  try {
    await dropLeftDatabases(server);
    await migrate(databaseUrl.toString());
  } finally {
    await server.end();
  }
  const connectionString = databaseUrl.toString();
  return { pool: createDatabase(connectionString), connectionString };
};

const dropTestDatabase = async ({ pool, connectionString }: TestDatabase): Promise<void> => {
  await pool.end();
  const databaseUrl = new URL(connectionString);
  const serverUrl = new URL(connectionString);
  serverUrl.pathname = `/${MAINTENANCE_DATABASE}`;
  const server = await connect(serverUrl.toString());
  try {
    await server.query(`drop database if exists "${databaseUrl.pathname.slice(1)}" with (force)`);
  } finally {
    await server.end();
  }
};

const requireDatabase = (database: TestDatabase | undefined): TestDatabase => {
  if (database === undefined)
    throw new Error(
      'The test database is made before the first test: use it inside a test or a hook.',
    );
  return database;
};

/** Empties every table but users and the record of migrations, so that a test starts from nothing. */
export const emptyTables = async (pool: Queryable): Promise<void> => {
  const { rows } = await pool.query<{ name: string }>(
    "select table_name as name from information_schema.tables where table_schema = 'public' and table_name not in ('users', 'schema_migrations')",
  );
  await pool.query(`truncate table ${rows.map(({ name }) => `"${name}"`).join(', ')}`);
};

/**
 * Gives the test file a database of its own: made and migrated before the first test, dropped after the last.
 * A test that cannot reach PostgreSQL fails with a message that says how to start it. It never skips.
 */
export const ownTestDatabase = (): TestDatabase => {
  let database: TestDatabase | undefined;
  beforeAll(async () => {
    database = await createTestDatabase();
  }, DATABASE_SETUP_TIMEOUT_MS);
  afterAll(async () => {
    if (database !== undefined) await dropTestDatabase(database);
  });
  return {
    get pool(): Pool {
      return requireDatabase(database).pool;
    },
    get connectionString(): string {
      return requireDatabase(database).connectionString;
    },
  };
};
