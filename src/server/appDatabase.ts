import { DATABASE_URL } from 'astro:env/server';
import type { Pool } from 'pg';
import { ensureScheduler } from '@/server/crawl/scheduler';
import { createDatabase } from '@/server/db/database';
import { crawlAccess } from '@/server/crawl/crawlAccess';
import { currentUserId } from '@/server/db/users';

let pool: Pool | undefined;

/**
 * The one pool of the process, on the database that DATABASE_URL names. The variable is read at run time and never
 * built into the server. astro:env stops the server when it is missing, before this runs. The first call also starts
 * the scheduler of the process, which begins the scheduled crawl.
 */
export const appDatabase = (): Pool => {
  const current = (pool ??= createDatabase(DATABASE_URL));
  ensureScheduler(appDatabase, currentUserId, crawlAccess);
  return current;
};
