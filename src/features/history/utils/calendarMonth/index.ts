import { z } from 'zod';
import { formatLongDate, formatMonth } from '@/core/utils/formatDate';

const DAYS_PER_WEEK = 7;

export const monthOf = (date: string): string => date.slice(0, 7);

const toMonth = (date: Date): string =>
  `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;

export const yearsBetween = (firstMonth: string, lastMonth: string): number[] => {
  const firstYear = Number(firstMonth.slice(0, 4));
  const lastYear = Number(lastMonth.slice(0, 4));
  return Array.from({ length: lastYear - firstYear + 1 }, (_, index) => firstYear + index);
};

export const shiftMonth = (month: string, steps: number): string => {
  const shifted = new Date(`${month}-01T00:00:00Z`);
  shifted.setUTCMonth(shifted.getUTCMonth() + steps);
  return toMonth(shifted);
};

const daysBeforeMonth = (month: string): number =>
  (new Date(`${month}-01T00:00:00Z`).getUTCDay() + 6) % DAYS_PER_WEEK;

const lastDayOfMonth = (month: string): number => {
  const day = new Date(`${shiftMonth(month, 1)}-01T00:00:00Z`);
  day.setUTCDate(0);
  return day.getUTCDate();
};

export const weeksOfMonth = (month: string): (string | null)[][] => {
  const daysBefore = daysBeforeMonth(month);
  const lastDay = lastDayOfMonth(month);
  const weekCount = Math.ceil((daysBefore + lastDay) / DAYS_PER_WEEK);

  return Array.from({ length: weekCount }, (_, weekIndex) =>
    Array.from({ length: DAYS_PER_WEEK }, (_, dayIndex) => {
      const dayOfMonth = weekIndex * DAYS_PER_WEEK + dayIndex - daysBefore + 1;
      const isInsideMonth = dayOfMonth >= 1 && dayOfMonth <= lastDay;
      return isInsideMonth ? `${month}-${String(dayOfMonth).padStart(2, '0')}` : null;
    }),
  );
};

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;
const monthSchema = z.string().regex(MONTH_PATTERN);

export const monthToShow = (
  requested: string | null,
  firstReport: string,
  today: string,
): string => {
  const firstMonth = monthOf(firstReport);
  const currentMonth = monthOf(today);
  const asked = monthSchema.safeParse(requested);
  if (!asked.success) return currentMonth;
  if (asked.data < firstMonth) return firstMonth;
  if (asked.data > currentMonth) return currentMonth;
  return asked.data;
};

export interface MonthBounds {
  readonly firstMonth: string;
  readonly currentMonth: string;
  readonly nothingBefore: string;
  readonly nothingAfter: string;
  isTracked: (month: string) => boolean;
}

export const monthBounds = (firstReport: string, today: string): MonthBounds => {
  const firstMonth = monthOf(firstReport);
  const currentMonth = monthOf(today);
  return {
    firstMonth,
    currentMonth,
    nothingBefore: `No reports before ${formatMonth(firstMonth)}.`,
    nothingAfter: `No reports after ${formatLongDate(today)}.`,
    isTracked: (month) => month >= firstMonth && month <= currentMonth,
  };
};
