import { z } from 'zod';
import type { Pool } from 'pg';
import { STATUSES } from '@/core/constants/applicationStatuses';
import { MAX_NOTE_LENGTH } from '@/core/constants/limits';
import { statusSince } from '@/core/domain/followUp';
import {
  applicationsSchema,
  type Application,
  type Applications,
  type StatusChange,
} from '@/core/schemas/applicationSchema';
import { describeProblem } from '@/core/utils/errors';
import { inTransaction, type Queryable } from '@/server/db/database';

/**
 * A status as a row holds it: the times are Dates. The status is null on a role that keeps only its note, and since is
 * null then and on an entry written before statuses were dated.
 */
const applicationRowSchema = z.object({
  status: z.enum(STATUSES).nullable(),
  note: z.string(),
  since: z.date().nullable(),
  updated: z.date(),
});
type ApplicationRow = z.infer<typeof applicationRowSchema>;

const toApplication = ({ status, note, since, updated }: ApplicationRow): Application => ({
  status,
  note,
  since: since === null ? undefined : since.toISOString(),
  updated: updated.toISOString(),
});

export interface ApplicationsRecord {
  /** The statuses that are in the expected shape. */
  applications: Applications;
  /** The keys of the stored statuses that are not: those roles have a status that cannot be shown. */
  unreadableKeys: string[];
  /** Null unless some stored statuses are not in the expected shape. */
  problem: string | null;
}

const storedRowSchema = applicationRowSchema.extend({ role_key: z.string() });
const keyOf = (row: unknown): string[] => {
  const key = z.object({ role_key: z.string() }).safeParse(row);
  return key.success ? [key.data.role_key] : [];
};

/** Every status of the person. A row that is not in the expected shape is left out alone and named in the problem. */
export const readApplications = async (
  db: Queryable,
  userId: string,
): Promise<ApplicationsRecord> => {
  const { rows } = await db.query(
    'select role_key, status, note, since, updated from applications where user_id = $1 order by role_key',
    [userId],
  );
  const results = rows.map((row) => ({ row, result: storedRowSchema.safeParse(row) }));
  const stored = results.flatMap(({ result }) =>
    result.success ? [[result.data.role_key, toApplication(result.data)] as const] : [],
  );
  const unreadable = results.filter(({ result }) => !result.success);
  const firstError = unreadable[0]?.result.error;
  return {
    applications: applicationsSchema.parse(Object.fromEntries(stored)),
    unreadableKeys: unreadable.flatMap(({ row }) => keyOf(row)),
    problem:
      firstError === undefined
        ? null
        : `${unreadable.length} ${unreadable.length === 1 ? 'status is' : 'statuses are'} not in the expected shape (${describeProblem(firstError)}).`,
  };
};

/** Whether a run of the person that ended well listed the role with this key. */
export const roleExists = async (db: Queryable, userId: string, key: string): Promise<boolean> => {
  const { rows } = await db.query(
    "select 1 from matches m join runs r on r.id = m.run_id where r.user_id = $1 and r.outcome = 'ok' and m.role_key = $2 limit 1",
    [userId, key],
  );
  return rows.length > 0;
};

const truncateNote = (note: string): string => note.trim().slice(0, MAX_NOTE_LENGTH);

const storedApplication = async (
  client: Queryable,
  userId: string,
  key: string,
): Promise<Application | undefined> => {
  const { rows } = await client.query(
    'select status, note, since, updated from applications where user_id = $1 and role_key = $2',
    [userId, key],
  );
  return rows.length === 0 ? undefined : toApplication(applicationRowSchema.parse(rows[0]));
};

/**
 * Saves one role's status, its note, or both; what the change leaves out stays as it is. A role with neither a status
 * nor a note has no entry. The change is one transaction under a lock of the role's key, taken before the row is read,
 * so that two changes to one role both arrive, the first change of a role included, when there is no row to lock yet.
 */
export const setApplication = async (
  pool: Pool,
  userId: string,
  { key, status, note }: StatusChange,
): Promise<Application | null> =>
  inTransaction(pool, async (client) => {
    await client.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [
      `applications|${userId}|${key}`,
    ]);
    const current = await storedApplication(client, userId, key);
    const role = [userId, key];
    const nextStatus = status === undefined ? (current?.status ?? null) : status;
    const nextNote = note === undefined ? (current?.note ?? '') : truncateNote(note);
    if (nextStatus === null && nextNote === '') {
      await client.query('delete from applications where user_id = $1 and role_key = $2', role);
      return null;
    }
    const now = new Date().toISOString();
    const since =
      nextStatus === null
        ? undefined
        : current !== undefined && current.status === nextStatus
          ? statusSince(current)
          : now;
    const application: Application = {
      status: nextStatus,
      note: nextNote,
      ...(since === undefined ? {} : { since }),
      updated: now,
    };
    await client.query(
      `insert into applications (user_id, role_key, status, note, since, updated) values ($1, $2, $3, $4, $5, $6)
       on conflict (user_id, role_key) do update set status = excluded.status, note = excluded.note, since = excluded.since, updated = excluded.updated`,
      [...role, application.status, application.note, since ?? null, application.updated],
    );
    return application;
  });
