import { CRAWL_TOKEN } from 'astro:env/server';

export const crawlToken = (): string | undefined =>
  CRAWL_TOKEN === undefined || CRAWL_TOKEN === '' ? undefined : CRAWL_TOKEN;
