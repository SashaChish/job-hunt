import { MAX_OPEN_RUN_MS, RECENT_RUNS_SHOWN } from '@/core/constants/limits';
import type { RunRecord, RunState, RunStatus } from '@/core/schemas/runSchema';

export interface RunContext {
  now: Date;
  isAlive: (pid: number) => boolean;
}

/**
 * The outcome of a record as the page shows it. A record that is still open belongs to a run that is over when its
 * process is gone, or when it has lasted longer than any run does.
 */
export const runStateOf = (record: RunRecord | null, { now, isAlive }: RunContext): RunState => {
  if (record === null) return 'none';
  if (record.outcome !== 'running') return record.outcome;
  const isOpenTooLong = now.getTime() - new Date(record.started_at).getTime() > MAX_OPEN_RUN_MS;
  return isAlive(record.pid) && !isOpenTooLong ? 'running' : 'interrupted';
};

/** What the page shows of the records: the newest few, newest first, and the state of the newest. */
export const toRunStatus = (
  { runs, problem }: { runs: readonly RunRecord[]; problem: string | null },
  context: RunContext,
): RunStatus => {
  const recent = runs.toReversed().slice(0, RECENT_RUNS_SHOWN);
  return {
    runs: recent,
    state: runStateOf(recent[0] ?? null, context),
    problem,
    now: context.now.toISOString(),
  };
};
