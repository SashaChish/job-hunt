import { DATABASE_URL } from 'astro:env/server';
import type { Pool } from 'pg';
import { ensureScheduler } from '@/server/crawl/scheduler';
import { createDatabase } from '@/server/db/database';
import { crawlAccess } from '@/server/crawl/crawlAccess';
import { currentUserId } from '@/server/db/users';

let pool: Pool | undefined;

export const appDatabase = (): Pool => {
  const current = (pool ??= createDatabase(DATABASE_URL));
  ensureScheduler(appDatabase, currentUserId, crawlAccess);
  return current;
};
