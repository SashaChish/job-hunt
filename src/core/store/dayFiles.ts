import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { daySchema, type Day } from '@/core/schemas/daySchema';
import { describeError } from '@/core/utils/errors';
import { resultsDir } from './paths';

const dayFilePattern = /^(?<date>\d{4}-\d{2}-\d{2})\.json$/;
const pdfPattern = /^\d{4}-\d{2}-\d{2}\.pdf$/;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

export interface TrackedDay {
  date: string;
  /** Null when the file exists but is not in the expected shape. */
  day: Day | null;
  problem: string | null;
}

const describeProblem = (error: unknown): string => `not in the expected shape (${describeError(error)})`;

const listResultFiles = (dir: string): string[] => (existsSync(dir) ? readdirSync(dir) : []);

const readDayFile = (dir: string, name: string): TrackedDay => {
  const date = name.match(dayFilePattern)?.groups?.date ?? '';
  try {
    const day = daySchema.parse(JSON.parse(readFileSync(join(dir, name), 'utf8')));
    return { date, day, problem: null };
  } catch (error) {
    return { date, day: null, problem: describeProblem(error) };
  }
};

/** Every day file, newest first. */
export const loadTrackedDays = (dir: string = resultsDir): TrackedDay[] =>
  listResultFiles(dir)
    .filter((name) => dayFilePattern.test(name))
    .toSorted()
    .reverse()
    .map((name) => readDayFile(dir, name));

export const isDate = (value: string): boolean => datePattern.test(value);

export const loadDay = (date: string, dir: string = resultsDir): Day | null =>
  isDate(date) ? readDayFile(dir, `${date}.json`).day : null;

/** Dates that have a PDF but no day file, newest first: reports from before the dashboard. */
export const pdfOnlyDates = (dir: string = resultsDir): string[] => {
  const names = new Set(listResultFiles(dir));
  return [...names]
    .filter((name) => pdfPattern.test(name) && !names.has(name.replace(/\.pdf$/, '.json')))
    .map((name) => name.slice(0, -4))
    .toSorted()
    .reverse();
};

export const readPdf = (date: string, dir: string = resultsDir): Buffer | null => {
  if (!isDate(date)) return null;
  const file = join(dir, `${date}.pdf`);
  return existsSync(file) ? readFileSync(file) : null;
};
