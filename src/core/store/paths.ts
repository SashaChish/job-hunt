import { homedir } from 'node:os';
import { join } from 'node:path';
import { SCHEDULE_LABEL } from '@/core/constants/schedule';

/** Where find_jobs.py writes the PDF and the JSON of each day. */
export const resultsDir = join(DASHBOARD_DIR, 'search-result');
export const applicationsPath = join(DASHBOARD_DIR, 'data', 'applications.json');

export const scriptPath = join(DASHBOARD_DIR, 'script', 'find_jobs.py');
export const scriptConfigPath = join(DASHBOARD_DIR, 'settings', 'config.json');
export const scriptStateDir = join(DASHBOARD_DIR, 'state');
export const scriptRunsPath = join(scriptStateDir, 'runs.json');
/** Everything find_jobs.py prints, from the schedule and from a start on the page; it is appended to, never trimmed. */
export const scriptRunLogPath = join(scriptStateDir, 'run.log');

/** launchd needs absolute paths, so the LaunchAgent of the daily run is fixed for this Mac as much as for this folder. */
export const schedulePlistPath = join(homedir(), 'Library', 'LaunchAgents', `${SCHEDULE_LABEL}.plist`);
