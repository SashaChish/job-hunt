import { join } from 'node:path';

export const scriptPath = join(DASHBOARD_DIR, 'script', 'find_jobs.py');
/** Everything find_jobs.py prints, from the schedule and from a start on the page; it is appended to, never trimmed. */
export const scriptRunLogPath = join(DASHBOARD_DIR, 'state', 'run.log');
