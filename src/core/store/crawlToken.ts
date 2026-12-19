import { CRAWL_TOKEN } from 'astro:env/server';

/** The shared secret of the two crawl endpoints; undefined when the dashboard has none. It is read at run time and never built into the server. */
export const crawlToken = (): string | undefined => CRAWL_TOKEN;
