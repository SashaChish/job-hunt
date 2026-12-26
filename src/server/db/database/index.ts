import { Pool, TypeOverrides, types, type PoolClient } from 'pg';

/** At most this many connections to PostgreSQL from one process of the dashboard. */
const MAX_POOL_CONNECTIONS = 5;

/** A pool, or a client inside a transaction: anything that can run a statement. */
export type Queryable = Pick<Pool, 'query'>;

/** A DATE column stays the text "2026-12-19" (not a Date at local midnight) and a bigint a number (ids and counts stay far below 2^53). Set on the pool, so no other client of the process is changed. */
const typeParsers = new TypeOverrides();
typeParsers.setTypeParser(types.builtins.DATE, (value) => value);
typeParsers.setTypeParser(types.builtins.INT8, Number);

/**
 * A pool of connections to PostgreSQL. When the server drops a connection that waits idle in the pool, as a restart of
 * PostgreSQL or of the Podman machine does, the pool reports it as an error event; without a listener that would end
 * the process. The next statement opens a new connection.
 */
export const createDatabase = (connectionString: string): Pool => {
  const pool = new Pool({ connectionString, max: MAX_POOL_CONNECTIONS, types: typeParsers });
  pool.on('error', (error) => {
    console.error(`PostgreSQL dropped an idle connection: ${error.message}`);
  });
  return pool;
};

export const DATABASE_UNREACHABLE_MESSAGE =
  'PostgreSQL cannot be reached. Start it with pnpm db:up.';
const DATABASE_NOT_READY_MESSAGE =
  'The database is not ready for the dashboard. Run pnpm db:migrate, and check DATABASE_URL in .env when that does not help.';

/** The codes of the driver and of PostgreSQL for a server that cannot be reached or is stopping. */
const UNREACHABLE_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ENOTFOUND',
  'ETIMEDOUT',
  '08000',
  '08003',
  '08004',
  '08006',
  '08001',
  '57P01',
  '57P02',
  '57P03',
]);
/** The codes for a database that refuses the dashboard: a wrong password, no such database, a table that was never made. */
const NOT_READY_CODES = new Set(['28000', '28P01', '3D000', '42P01']);

const codeOf = (error: unknown): string | undefined =>
  error instanceof Error && 'code' in error && typeof error.code === 'string'
    ? error.code
    : undefined;

/** The sentence that names the command that helps, for an error that means the database cannot be used; null for any other error. */
export const describeUnavailableDatabase = (error: unknown): string | null => {
  const code = codeOf(error);
  if (code === undefined) return null;
  if (UNREACHABLE_CODES.has(code)) return DATABASE_UNREACHABLE_MESSAGE;
  return NOT_READY_CODES.has(code) ? DATABASE_NOT_READY_MESSAGE : null;
};

const rollback = async (client: PoolClient): Promise<boolean> => {
  try {
    await client.query('rollback');
    return true;
  } catch {
    return false;
  }
};

/**
 * Runs `work` in one transaction, so that two requests cannot overwrite each other's change. When a
 * statement fails, the transaction is rolled back and the error is thrown. The connection goes back to
 * the pool only when its rollback worked; one whose rollback failed is closed instead.
 */
export const inTransaction = async <T>(
  pool: Pool,
  work: (client: PoolClient) => Promise<T>,
): Promise<T> => {
  const client = await pool.connect();
  /** The pool takes its error listener off a client it hands out, and a connection that dies while it is out reports that as an error event. Without a listener that ends the process; the statement waiting on the connection fails, and that is how the transaction hears of it. */
  const onError = (): void => {};
  client.on('error', onError);
  let canBeReused = true;
  try {
    await client.query('begin');
    const result = await work(client);
    await client.query('commit');
    return result;
  } catch (error) {
    canBeReused = await rollback(client);
    throw error;
  } finally {
    client.release(canBeReused ? undefined : true);
    client.removeListener('error', onError);
  }
};
