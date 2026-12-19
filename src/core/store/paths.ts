import { homedir } from 'node:os';
import { join } from 'node:path';
import { SCHEDULE_LABEL } from '@/core/constants/schedule';

export const scriptPath = join(DASHBOARD_DIR, 'script', 'find_jobs.py');
/** Everything find_jobs.py prints, from the schedule and from a start on the page; it is appended to, never trimmed. */
export const scriptRunLogPath = join(DASHBOARD_DIR, 'state', 'run.log');

/** launchd needs absolute paths, so the LaunchAgent of the daily run is fixed for this Mac as much as for this folder. */
export const schedulePlistPath = join(homedir(), 'Library', 'LaunchAgents', `${SCHEDULE_LABEL}.plist`);
