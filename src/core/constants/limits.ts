export const MAX_NOTE_LENGTH = 500;
export const MAX_ROLE_KEY_LENGTH = 300;
export const MAX_STATUS_REQUEST_LENGTH = 2000;
export const MAX_SETTINGS_REQUEST_LENGTH = 20000;
export const MAX_SCHEDULE_REQUEST_LENGTH = 200;
/** A first run reports every open match and thousands of judged postings. */
export const MAX_CRAWL_REQUEST_LENGTH = 20_000_000;

export const MIN_REJECTED_SEARCH_LENGTH = 2;
export const REJECTED_SEARCH_LIMIT = 50;

export const MAX_RULE_ENTRY_LENGTH = 100;

/** How long starting a run waits for the script to write its record, and how often the page asks for the run status. */
export const RUN_START_WAIT_MS = 5000;
export const RUN_POLL_INTERVAL_MS = 2000;
/** How long the snackbar shows a notice that nothing holds. */
export const SNACKBAR_DURATION_MS = 4000;
/**
 * How far the start of a process may lie from the start of the run record it belongs to. A process with the pid of a run
 * that started at another time is a later process that reuses the pid, and the run is over.
 */
export const PROCESS_START_SLACK_MS = 30_000;
export const RECENT_RUNS_SHOWN = 5;
export const MAX_RUN_LOG_CHARS = 2000;
