import type { DayHead } from '@/core/schemas/daySchema';

/**
 * How many roles each board filtered out on each day, date to board to count. A role filtered out again on the same
 * day for the same reason counts once, as foldDay() keeps it.
 */
export type RejectedCounts = ReadonlyMap<string, ReadonlyMap<string, number>>;

export interface DaySummary {
  date: string;
  stated: number;
  unstated: number;
  rejected: number;
  checked: number;
  otherTitles: number;
  boardsRead: number;
  boardsUnread: number;
  warnings: number;
}

const sum = (counts: Iterable<number>): number =>
  [...counts].reduce((total, count) => total + count, 0);

export const summarizeDay = (day: DayHead, rejectedCounts: RejectedCounts): DaySummary => {
  const unstated = day.matches.filter((match) => match.salary_from === null).length;
  return {
    date: day.date,
    stated: day.matches.length - unstated,
    unstated,
    rejected: sum(rejectedCounts.get(day.date)?.values() ?? []),
    checked: day.checked,
    otherTitles: day.other_titles,
    boardsRead: day.boards.length,
    boardsUnread: day.unread.length,
    warnings: day.warnings.length,
  };
};

/** What one board gave over every day, and how many listings it returned on the latest day. */
export interface BoardYield {
  name: string;
  listings: number;
  newPostings: number;
  filteredOut: number;
  matches: number;
  /** Why the board could not be read on its latest day; null when it was read. */
  problem: string | null;
}

const splitUnreadLine = (line: string): [string, string] => {
  const separator = line.indexOf(': ');
  const name = line.slice(0, separator);
  return [name, line.slice(separator + 2)];
};

/** One row per board, in the order the boards are listed in the reports. */
export const summarizeBoardYield = (
  days: readonly DayHead[],
  rejectedCounts: RejectedCounts,
): BoardYield[] => {
  const names: string[] = [];
  const latestListingCounts = new Map<string, number>();
  const problems = new Map<string, string>();
  const newPostings = new Map<string, number>();
  const filteredOut = new Map<string, number>();
  const matches = new Map<string, number>();
  const add = (counts: Map<string, number>, name: string, amount = 1): void => {
    counts.set(name, (counts.get(name) ?? 0) + amount);
  };
  const rememberName = (name: string): void => {
    if (!names.includes(name)) names.push(name);
  };

  for (const day of [...days].reverse()) {
    for (const { name, listings, fresh } of day.boards) {
      rememberName(name);
      latestListingCounts.set(name, listings);
      problems.delete(name);
      add(newPostings, name, fresh);
    }
    for (const line of day.unread) {
      const [name, reason] = splitUnreadLine(line);
      rememberName(name);
      latestListingCounts.set(name, 0);
      problems.set(name, reason);
    }
  }
  for (const day of days) {
    for (const [board, count] of rejectedCounts.get(day.date) ?? []) add(filteredOut, board, count);
    for (const match of day.matches) {
      for (const [board] of match.links) add(matches, board);
    }
  }

  return names.map((name) => ({
    name,
    listings: latestListingCounts.get(name) ?? 0,
    newPostings: newPostings.get(name) ?? 0,
    filteredOut: filteredOut.get(name) ?? 0,
    matches: matches.get(name) ?? 0,
    problem: problems.get(name) ?? null,
  }));
};

/** Every calendar day from the first to the last, gaps included, oldest first. */
export const calendarDays = (first: string, last: string): string[] => {
  const current = new Date(`${first}T00:00:00Z`);
  const final = new Date(`${last}T00:00:00Z`);
  const days: string[] = [];
  while (current <= final) {
    days.push(current.toISOString().slice(0, 10));
    current.setUTCDate(current.getUTCDate() + 1);
  }
  return days;
};
