import type { DayHead } from '@/core/schemas/daySchema';

export const runNotices = (data: {
  latest: DayHead | undefined;
  dayProblems: readonly { date: string; problem: string }[];
  roleStatusesProblem: string | null;
}): string[] => {
  const { latest, dayProblems, roleStatusesProblem } = data;
  const notices: string[] = [];
  if (!latest) {
    notices.push(
      'No run has been recorded yet. The first run of the shortlist records the first day.',
    );
  } else {
    if (latest.unread.length > 0)
      notices.push(
        `Could not read in the last run: ${latest.unread.map(({ board, reason }) => `${board}: ${reason}`).join('; ')}.`,
      );
  }
  for (const { date, problem } of dayProblems) notices.push(`The report of ${date} is ${problem}.`);
  if (roleStatusesProblem !== null)
    notices.push(
      `${roleStatusesProblem} Those roles are left out of every list until their statuses are in order again.`,
    );
  return notices;
};
