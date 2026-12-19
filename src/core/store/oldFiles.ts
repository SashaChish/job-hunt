import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const DAY_FILE = /^\d{4}-\d{2}-\d{2}\.json$/;

const readJson = (file: string): unknown => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : undefined);

export interface DayFile {
  readonly date: string;
  readonly report: unknown;
}

/** The files the dashboard and find_jobs.py kept before the database, read from a folder in the old layout. A file that is missing is undefined. */
export interface OldFiles {
  /** data/applications.json */
  readonly applications: unknown;
  /** settings/config.json */
  readonly config: unknown;
  /** state/runs.json */
  readonly runs: unknown;
  /** state/seen.json */
  readonly seen: unknown;
  /** search-result/YYYY-MM-DD.json, newest first. */
  readonly days: readonly DayFile[];
}

export const readOldFiles = (folder: string): OldFiles => {
  const results = join(folder, 'search-result');
  return {
    applications: readJson(join(folder, 'data', 'applications.json')),
    config: readJson(join(folder, 'settings', 'config.json')),
    runs: readJson(join(folder, 'state', 'runs.json')),
    seen: readJson(join(folder, 'state', 'seen.json')),
    days: existsSync(results)
      ? readdirSync(results)
          .filter((name) => DAY_FILE.test(name))
          .toSorted()
          .reverse()
          .map((date) => ({ date: date.slice(0, 10), report: readJson(join(results, date)) }))
      : [],
  };
};

/** Whether the folder holds anything of the old layout. */
export const holdsOldFiles = ({ applications, config, runs, seen, days }: OldFiles): boolean =>
  days.length > 0 || [applications, config, runs, seen].some((file) => file !== undefined);
