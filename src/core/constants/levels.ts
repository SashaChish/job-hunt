/**
 * The ladder of levels, the lowest first. script/vocab.py maps the words of each board and of each title onto it, so
 * nobody types the spelling of a board.
 */
export const LEVELS = ['trainee', 'junior', 'mid', 'senior', 'lead', 'expert', 'manager'] as const;

export type Level = (typeof LEVELS)[number];

export const LEVEL_LABELS: Record<Level, string> = {
  trainee: 'Trainee or intern',
  junior: 'Junior',
  mid: 'Mid',
  senior: 'Senior',
  lead: 'Lead',
  expert: 'Expert',
  manager: 'Manager',
};
