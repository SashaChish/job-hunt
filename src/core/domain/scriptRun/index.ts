import { PROCESS_START_SLACK_MS, RUN_START_WAIT_MS } from '@/core/constants/limits';
import type { RunRecord, RunState, RunStatus } from '@/core/schemas/runSchema';

export interface RunContext {
  now: Date;
  /** When the process with this pid started; null when there is none. */
  processStartedAt: (pid: number) => Date | null;
}

/** An open record as the store holds it: the pid is null while the dashboard is still starting its process. */
export interface OpenRecord {
  readonly pid: number | null;
  /** An ISO time. */
  readonly started_at: string;
}

/**
 * Whether the run of an open record is still going on: its process exists and started when the record was opened, so
 * a later process that reuses the pid does not count. A record whose process is being started counts for as long as a
 * start may take.
 */
export const isRunGoingOn = (
  { pid, started_at }: OpenRecord,
  { now, processStartedAt }: RunContext,
): boolean => {
  const openedAt = new Date(started_at).getTime();
  if (pid === null) return now.getTime() - openedAt <= RUN_START_WAIT_MS + PROCESS_START_SLACK_MS;
  const processStart = processStartedAt(pid);
  return (
    processStart !== null && Math.abs(processStart.getTime() - openedAt) <= PROCESS_START_SLACK_MS
  );
};

/** The outcome of a record as the page shows it. A record that is still open belongs to a run that is over when its process is gone. */
export const runStateOf = (record: RunRecord | null, context: RunContext): RunState => {
  if (record === null) return 'none';
  if (record.outcome !== 'running') return record.outcome;
  return isRunGoingOn(record, context) ? 'running' : 'interrupted';
};

/** What the page shows of the records: the latest few as they were read, newest first, and the state of the newest. */
export const toRunStatus = (
  { runs, problem }: { runs: readonly RunRecord[]; problem: string | null },
  context: RunContext,
): RunStatus => ({
  runs: [...runs],
  state: runStateOf(runs[0] ?? null, context),
  problem,
  now: context.now.toISOString(),
});
