import { formatDayDate } from '@/core/utils/formatDate';
import type { DayHead } from '@/core/schemas/daySchema';

/** What is wrong with the data, in the order it should be read; empty when everything is in order. */
export const runNotices = (data: {
  latest: DayHead | undefined;
  dayProblems: readonly { date: string; problem: string }[];
  applicationsProblem: string | null;
  today: string;
}): string[] => {
  const { latest, dayProblems, applicationsProblem, today } = data;
  const notices: string[] = [];
  if (!latest) {
    notices.push(
      'No run has been recorded yet. The first run of the shortlist records the first day.',
    );
  } else {
    if (latest.date !== today)
      notices.push(
        `The last run was on ${formatDayDate(latest.date)} at ${latest.updated}, not today.`,
      );
    if (latest.unread.length > 0)
      notices.push(
        `Could not read in the last run: ${latest.unread.map(({ board, reason }) => `${board}: ${reason}`).join('; ')}.`,
      );
  }
  for (const { date, problem } of dayProblems) notices.push(`The report of ${date} is ${problem}.`);
  if (applicationsProblem !== null)
    notices.push(
      `${applicationsProblem} Those roles are left out of every list until their statuses are in order again.`,
    );
  return notices;
};
