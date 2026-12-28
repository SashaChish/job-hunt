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
