import type { RunOutcome } from '@/core/schemas/runSchema';

export const RUN_OUTCOME_LABELS: Record<RunOutcome, string> = {
  running: 'Running',
  ok: 'Finished',
  failed: 'Failed',
  interrupted: 'Did not finish',
};

export type SettingsTab = 'run' | 'boards' | 'general';
