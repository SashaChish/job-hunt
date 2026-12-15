import type { Day } from '@/core/schemas/daySchema';
import { calendarDays, summarizeDay, type DaySummary } from './summaries';

export interface History {
  /** Every calendar day from the first report to today, gaps included, oldest first. */
  dates: string[];
  /** The days with a readable day file, newest first. */
  days: Day[];
  summaryByDate: Map<string, DaySummary>;
  /** The values of one measure for each of the given dates; null where there is no run. */
  valueOn: (dates: readonly string[], measure: (summary: DaySummary) => number) => (number | null)[];
}

const firstReportDate = (days: readonly Day[], pdfDates: readonly string[]): string | undefined =>
  [...days.map((day) => day.date), ...pdfDates].toSorted()[0];

export const buildHistory = (days: readonly Day[], pdfDates: readonly string[], today: string): History => {
  const firstDate = firstReportDate(days, pdfDates);
  const summaryByDate = new Map(days.map((day) => [day.date, summarizeDay(day)]));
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
