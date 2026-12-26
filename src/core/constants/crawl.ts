/**
 * The names under which the server passes its own address and the crawl token to the script. script/find_jobs.py reads
 * the same names, and answers nothing without them.
 */
export const CRAWL_SERVER_VARIABLE = 'CRAWL_SERVER';
export const CRAWL_TOKEN_VARIABLE = 'CRAWL_TOKEN';
export const CRAWL_RUN_ID_VARIABLE = 'CRAWL_RUN_ID';
export const CRAWL_RUN_LEASE_VARIABLE = 'CRAWL_RUN_LEASE';

/** Rows older than this are kept and not sent. */
export const CRAWL_MEMORY_DAYS = 90;
