import type { Board, Match, Rejected } from '@/core/schemas/daySchema';
import type { Queryable } from '@/server/db/database';
import { OWNER_ID } from '@/server/db/users';

export interface StoredRun {
  day: string;
  startedAt: string;
  endedAt?: string | null;
  outcome?: string;
  userId?: string;
  isFirstRun?: boolean;
  checked?: number;
  otherTitles?: number;
  boards?: Board[];
  unread?: { board: string; reason: string }[];
  matches?: Match[];
  rejected?: Rejected[];
}

/** Writes one run and what it reported, the way the report of a crawl is stored, and returns the id of the run. */
export const insertRun = async (
  db: Queryable,
  {
    day,
    startedAt,
    endedAt = null,
    outcome = 'ok',
    userId = OWNER_ID,
    isFirstRun = false,
    checked = 0,
    otherTitles = 0,
    boards = [],
    unread = [],
    matches = [],
    rejected = [],
  }: StoredRun,
): Promise<number> => {
  const { rows } = await db.query<{ id: number }>(
    'insert into runs (user_id, day, started_at, ended_at, outcome, detail, is_first_run, checked, other_titles) values ($1, $2::date, $3, $4, $5, $6, $7, $8, $9) returning id::int as id',
    [userId, day, startedAt, endedAt, outcome, '', isFirstRun, checked, otherTitles],
  );
  const id = rows[0].id;
  for (const [position, entry] of matches.entries()) {
    await db.query('insert into matches (run_id, position, entry) values ($1, $2, $3::jsonb)', [
      id,
      position,
      JSON.stringify(entry),
    ]);
  }
  for (const [position, entry] of rejected.entries()) {
    await db.query('insert into rejections (run_id, position, entry) values ($1, $2, $3::jsonb)', [
      id,
      position,
      JSON.stringify(entry),
    ]);
  }
  for (const board of boards) {
    await db.query(
      'insert into run_boards (run_id, name, listings, fresh, notes) values ($1, $2, $3, $4, $5::jsonb)',
      [id, board.name, board.listings, board.fresh, JSON.stringify(board.notes)],
    );
  }
  for (const { board, reason } of unread) {
    await db.query('insert into run_unread (run_id, board, reason) values ($1, $2, $3)', [
      id,
      board,
      reason,
    ]);
  }
  return id;
};
