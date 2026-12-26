import { DATABASE_URL } from 'astro:env/server';
import type { Pool } from 'pg';
import { ensureScheduler } from '@/server/crawl/scheduler';
import { createDatabase } from '@/server/db/database';
import { crawlAccess } from '@/server/crawl/crawlAccess';
import { currentUserId } from '@/server/db/users';

let pool: Pool | undefined;

/**
 * The variable is read at run time and never built into the server. The first call also starts the
 * scheduler of the process.
 */
export const appDatabase = (): Pool => {
  const current = (pool ??= createDatabase(DATABASE_URL));
  ensureScheduler(appDatabase, currentUserId, crawlAccess);
  return current;
};
