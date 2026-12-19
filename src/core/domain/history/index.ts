import type { DayHead } from '@/core/schemas/daySchema';
import {
  calendarDays,
  summarizeDay,
  type DaySummary,
  type RejectedCounts,
} from '@/core/domain/summaries';

export interface History {
  /** Every calendar day from the first report to today, gaps included, oldest first. */
  dates: string[];
  /** The days with a readable report, newest first. */
  days: DayHead[];
  summaryByDate: Map<string, DaySummary>;
  /** The values of one measure for each of the given dates; null where there is no run. */
  valueOn: (
    dates: readonly string[],
    measure: (summary: DaySummary) => number,
  ) => (number | null)[];
}

export const buildHistory = (
  days: readonly DayHead[],
  rejectedCounts: RejectedCounts,
  today: string,
): History => {
  const firstDate = days.map(({ date }) => date).toSorted()[0];
  const summaryByDate = new Map(days.map((day) => [day.date, summarizeDay(day, rejectedCounts)]));
  return {
    dates: firstDate ? calendarDays(firstDate, today) : [],
    days: days.toSorted((first, second) => second.date.localeCompare(first.date)),
    summaryByDate,
    valueOn: (wantedDates, measure) =>
      wantedDates.map((date) => {
        const summary = summaryByDate.get(date);
        return summary ? measure(summary) : null;
      }),
  };
};
