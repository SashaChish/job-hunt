import { Pool, TypeOverrides, types, type PoolClient } from 'pg';

const MAX_POOL_CONNECTIONS = 5;

export type Queryable = Pick<Pool, 'query'>;

const typeParsers = new TypeOverrides();
typeParsers.setTypeParser(types.builtins.DATE, (value) => value);
typeParsers.setTypeParser(types.builtins.INT8, Number);

/**
 * When the server drops a connection that waits idle in the pool, as a restart of PostgreSQL or of
 * the Podman machine does, the pool reports it as an error event; without a listener that would end
 * the process.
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
const NOT_READY_CODES = new Set(['28000', '28P01', '3D000', '42P01']);

const codeOf = (error: unknown): string | undefined =>
  error instanceof Error && 'code' in error && typeof error.code === 'string'
    ? error.code
    : undefined;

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
 * The connection goes back to the pool only when its rollback worked; one whose rollback failed is
 * closed instead.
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
