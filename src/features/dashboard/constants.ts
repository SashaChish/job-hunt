import type { RunOutcome } from '@/core/schemas/runSchema';

export const RUN_OUTCOME_LABELS: Record<RunOutcome, string> = {
  running: 'Running',
  ok: 'Finished',
  failed: 'Failed',
  interrupted: 'Did not finish',
};

export const ROLES_SHOWN_TO_REVIEW = 3;
export const IN_PROGRESS_SHOWN = 4;
