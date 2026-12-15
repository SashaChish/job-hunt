import { join, resolve } from 'node:path';

/** Where find_jobs.py writes the PDF and the JSON of each day. */
export const resultsDir = resolve(DASHBOARD_DIR, '../search-result');
export const applicationsPath = join(DASHBOARD_DIR, 'data', 'applications.json');
