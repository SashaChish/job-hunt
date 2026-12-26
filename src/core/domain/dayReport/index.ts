import { BOARD_NAMES } from '@/core/constants/boards';
import type { Board, Day, Identity, Match, Rejected } from '@/core/schemas/daySchema';

/** A board that could not be read in one run, and why. */
export interface UnreadBoard {
  readonly board: string;
  readonly reason: string;
}

/** One run of a day, with everything it reported. */
export interface RunOfADay {
  readonly id: number;
  readonly startedAt: Date;
  /** Null while the run is open. */
  readonly endedAt: Date | null;
  readonly isFirstRun: boolean;
  readonly checked: number;
  readonly otherTitles: number;
  readonly boards: readonly Board[];
  readonly unread: readonly UnreadBoard[];
  readonly matches: readonly Match[];
  readonly rejected: readonly Rejected[];
}

const isPartOf = (part: readonly string[], whole: readonly string[]): boolean =>
  part.every((value) => whole.includes(value));

const isSameSet = (first: readonly string[], second: readonly string[]): boolean =>
  first.length === second.length && isPartOf(first, second);

/**
 * Whether two identities are one role, as find_jobs.py judges it: one company, and the title words of the one
 * contained in the other's. The levels must be the same when both state them.
 */
const sameRole = (first: Identity, second: Identity): boolean => {
  if (first.company !== second.company || first.tokens.length === 0 || second.tokens.length === 0)
    return false;
  if (
    first.levels.length > 0 &&
    second.levels.length > 0 &&
    !isSameSet(first.levels, second.levels)
  )
    return false;
  return isPartOf(first.tokens, second.tokens) || isPartOf(second.tokens, first.tokens);
};

/** Two filtered-out roles with one key are one drop: the same board, title, company and reason. */
const dropKey = ({ source, title, company, reason }: Rejected): string =>
  JSON.stringify([source, title, company, reason]);

/** The boards in the order they are listed in BOARD_NAMES; a board that is not listed there comes last. */
const inBoardOrder = (boards: readonly Board[]): Board[] => {
  const position = (name: string): number => {
    const index = BOARD_NAMES.findIndex((board) => board === name);
    return index === -1 ? BOARD_NAMES.length : index;
  };
  return boards.toSorted((first, second) => position(first.name) - position(second.name));
};

const formatClockTime = (moment: Date): string =>
  `${String(moment.getHours()).padStart(2, '0')}:${String(moment.getMinutes()).padStart(2, '0')}`;

const latestEnd = (runs: readonly RunOfADay[]): Date | undefined =>
  runs.reduce<Date | undefined>((latest, run) => {
    const moment = run.endedAt ?? run.startedAt;
    return latest === undefined || moment > latest ? moment : latest;
  }, undefined);

/**
 * The report of one day, folded from its runs in the order they ran. A role found again is not added twice. A board
 * read in any run is listed, with the listings of the latest run that read it and its new postings added up over the
 * day, as are the postings checked and the other titles. The warnings and the boards that could not be read are those
 * of the latest run that read any board.
 */
export const foldDay = (date: string, runs: readonly RunOfADay[]): Day => {
  const matches: Match[] = [];
  const rejected: Rejected[] = [];
  const dropKeys = new Set<string>();
  const boards = new Map<string, Board>();
  let latestRead: RunOfADay | undefined;

  for (const run of runs) {
    for (const match of run.matches) {
      if (!matches.some(({ identity }) => sameRole(identity, match.identity))) matches.push(match);
    }
    for (const drop of run.rejected) {
      const key = dropKey(drop);
      if (dropKeys.has(key)) continue;
      dropKeys.add(key);
      rejected.push(drop);
    }
    for (const board of run.boards) {
      boards.set(board.name, {
        ...board,
        fresh: board.fresh + (boards.get(board.name)?.fresh ?? 0),
      });
    }
    if (run.boards.length > 0) latestRead = run;
  }

  const lastEnd = latestEnd(runs);
  return {
    date,
    first_run: runs.some(({ isFirstRun }) => isFirstRun),
    matches,
    rejected,
    other_titles: runs.reduce((total, { otherTitles }) => total + otherTitles, 0),
    checked: runs.reduce((total, { checked }) => total + checked, 0),
    boards: inBoardOrder([...boards.values()]),
    warnings: (latestRead?.boards ?? []).flatMap(({ name, notes }) =>
      notes.map((note) => `${name}: ${note}`),
    ),
    unread: [...(latestRead?.unread ?? [])],
    updated: lastEnd === undefined ? '' : formatClockTime(lastEnd),
  };
};
