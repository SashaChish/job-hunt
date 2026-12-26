import { PROCESS_START_SLACK_MS, RUN_START_WAIT_MS } from '@/core/constants/limits';
import type { RunRecord, RunState, RunStatus } from '@/core/schemas/runSchema';

export interface RunContext {
  now: Date;
  processStartedAt: (pid: number) => Date | null;
}

export interface OpenRecord {
  readonly pid: number | null;
  /** An ISO time. */
  readonly started_at: string;
}

/**
 * A later process that reuses the pid does not count, and a record whose process is being started
 * counts for as long as a start may take.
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

export const runStateOf = (record: RunRecord | null, context: RunContext): RunState => {
  if (record === null) return 'none';
  if (record.outcome !== 'running') return record.outcome;
  return isRunGoingOn(record, context) ? 'running' : 'interrupted';
};

export const toRunStatus = (
  { runs, problem }: { runs: readonly RunRecord[]; problem: string | null },
  context: RunContext,
): RunStatus => ({
  runs: [...runs],
  state: runStateOf(runs[0] ?? null, context),
  problem,
  now: context.now.toISOString(),
});
