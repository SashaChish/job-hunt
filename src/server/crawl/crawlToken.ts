import { CRAWL_TOKEN } from 'astro:env/server';
import type { CrawlAccess } from '@/server/crawl/runStart';

const DEV_PORT = 4321;

/** The shared secret of the two crawl endpoints; undefined when the dashboard has none. It is read at run time and never built into the server. */
export const crawlToken = (): string | undefined => CRAWL_TOKEN;

/** How the script reaches the dashboard: the address a request came to, or the one a process of this machine reaches it on. */
export const crawlAccess = (origin?: string): CrawlAccess => ({
  server: origin ?? `http://localhost:${process.env.PORT ?? DEV_PORT}`,
  token: crawlToken(),
});
