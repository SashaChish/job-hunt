import type { RunOutcome } from '@/core/schemas/runSchema';

export const RUN_OUTCOME_LABELS: Record<RunOutcome, string> = {
  running: 'Running',
  ok: 'Finished',
  failed: 'Failed',
  interrupted: 'Did not finish',
};

/** The tabs of the Settings page. Run lives at /settings; Boards and General name a folder of addresses under it. */
export type SettingsTab = 'run' | 'boards' | 'general';

/** Which of the two panes of a tab a phone shows: the list, or the form of the item chosen in it. */
export type SettingsView = 'list' | 'detail';
