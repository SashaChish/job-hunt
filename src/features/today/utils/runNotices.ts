import { formatDayDate } from '@/core/utils/formatDate';
import type { UnreadableDay } from '@/core/store/dashboardData';
import type { Day } from '@/core/schemas/daySchema';

/** What is wrong with the data, in the order it should be read; empty when everything is in order. */
export const runNotices = (data: {
  latest: Day | undefined;
  unreadableDays: readonly UnreadableDay[];
  applicationsProblem: string | null;
  today: string;
}): string[] => {
  const { latest, unreadableDays, applicationsProblem, today } = data;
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
      notices.push(`Could not read in the last run: ${latest.unread.join('; ')}.`);
  }
  for (const { date, problem } of unreadableDays) notices.push(`The report of ${date} ${problem}.`);
  if (applicationsProblem !== null)
    notices.push(`${applicationsProblem} Statuses cannot be shown until they are in order again.`);
  return notices;
};
