import { Pool, type PoolClient } from 'pg';

/** At most this many connections to PostgreSQL from one process of the dashboard. */
const MAX_POOL_CONNECTIONS = 5;

/** A pool, or a client inside a transaction: anything that can run a statement. */
export type Queryable = Pick<Pool, 'query'>;

export const createDatabase = (connectionString: string): Pool => new Pool({ connectionString, max: MAX_POOL_CONNECTIONS });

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
export const inTransaction = async <T>(pool: Pool, work: (client: PoolClient) => Promise<T>): Promise<T> => {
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
