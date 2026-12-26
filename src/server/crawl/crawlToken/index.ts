import { CRAWL_TOKEN } from 'astro:env/server';

/** It is read at run time and never built into the server. */
export const crawlToken = (): string | undefined =>
  CRAWL_TOKEN === undefined || CRAWL_TOKEN === '' ? undefined : CRAWL_TOKEN;
