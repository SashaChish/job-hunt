import type { SectionId } from '@/core/schemas/ruleSections';
import type { RunOutcome } from '@/core/schemas/runSchema';

export const RUN_OUTCOME_LABELS: Record<RunOutcome, string> = {
  running: 'Running',
  ok: 'Finished',
  failed: 'Failed',
  interrupted: 'Did not finish',
};

/** The tab of the Settings page that is not a rule section: the run and its schedule. It lives at /settings. */
export const RUN_TAB = 'run' as const;
export type SettingsTab = typeof RUN_TAB | SectionId;
