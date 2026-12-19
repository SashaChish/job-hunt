import { DATABASE_URL } from 'astro:env/server';
import type { Pool } from 'pg';
import { createDatabase } from './database';

let pool: Pool | undefined;

/**
 * The one pool of the process, on the database that DATABASE_URL names. The variable is read at run time and never
 * built into the server. astro:env stops the server when it is missing, before this runs.
 */
export const appDatabase = (): Pool => {
  pool ??= createDatabase(DATABASE_URL);
  return pool;
};
