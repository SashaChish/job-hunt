import { z } from 'zod';
import type { Pool } from 'pg';
import { STATUSES } from '@/core/constants/statuses';
import { MAX_NOTE_LENGTH } from '@/core/constants/limits';
import { statusSince } from '@/core/domain/followUp';
import {
  roleStatusesSchema,
  type RoleStatus,
  type RoleStatuses,
  type RoleStatusChange,
} from '@/core/schemas/roleStatus';
import { describeProblem } from '@/core/utils/errors';
import { countOf } from '@/core/utils/plural';
import { inTransaction, type Queryable } from '@/server/db/database';

/**
 * The status is null on a role that keeps only its note, and since is null then and on an entry
 * written before statuses were dated.
 */
const roleStatusRowSchema = z.object({
  status: z.enum(STATUSES).nullable(),
  note: z.string(),
  since: z.date().nullable(),
  updated: z.date(),
});
type RoleStatusRow = z.infer<typeof roleStatusRowSchema>;

const toRoleStatus = ({ status, note, since, updated }: RoleStatusRow): RoleStatus => ({
  status,
  note,
  since: since === null ? undefined : since.toISOString(),
  updated: updated.toISOString(),
});

export interface RoleStatusesRecord {
  roleStatuses: RoleStatuses;
  unreadableKeys: string[];
  problem: string | null;
}

const storedRowSchema = roleStatusRowSchema.extend({ role_key: z.string() });
const keyOf = (row: unknown): string[] => {
  const key = z.object({ role_key: z.string() }).safeParse(row);
  return key.success ? [key.data.role_key] : [];
};

export const readRoleStatuses = async (
  db: Queryable,
  userId: string,
): Promise<RoleStatusesRecord> => {
  const { rows } = await db.query(
    'select role_key, status, note, since, updated from role_statuses where user_id = $1 order by role_key',
    [userId],
  );
  const results = rows.map((row) => ({ row, result: storedRowSchema.safeParse(row) }));
  const stored = results.flatMap(({ result }) =>
    result.success ? [[result.data.role_key, toRoleStatus(result.data)] as const] : [],
  );
  const unreadable = results.filter(({ result }) => !result.success);
  const firstError = unreadable[0]?.result.error;
  return {
    roleStatuses: roleStatusesSchema.parse(Object.fromEntries(stored)),
    unreadableKeys: unreadable.flatMap(({ row }) => keyOf(row)),
    problem:
      firstError === undefined
        ? null
        : `${countOf(unreadable.length, 'status is', 'statuses are')} not in the expected shape (${describeProblem(firstError)}).`,
  };
};

export const roleExists = async (db: Queryable, userId: string, key: string): Promise<boolean> => {
  const { rows } = await db.query(
    "select 1 from matches m join runs r on r.id = m.run_id where r.user_id = $1 and r.outcome = 'ok' and m.role_key = $2 limit 1",
    [userId, key],
  );
  return rows.length > 0;
};

const truncateNote = (note: string): string => note.trim().slice(0, MAX_NOTE_LENGTH);

const storedRoleStatus = async (
  client: Queryable,
  userId: string,
  key: string,
): Promise<RoleStatus | undefined> => {
  const { rows } = await client.query(
    'select status, note, since, updated from role_statuses where user_id = $1 and role_key = $2',
    [userId, key],
  );
  return rows.length === 0 ? undefined : toRoleStatus(roleStatusRowSchema.parse(rows[0]));
};

export const setRoleStatus = async (
  pool: Pool,
  userId: string,
  { key, status, note }: RoleStatusChange,
): Promise<RoleStatus | null> =>
  inTransaction(pool, async (client) => {
    await client.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [
      `role_statuses|${userId}|${key}`,
    ]);
    const current = await storedRoleStatus(client, userId, key);
    const role = [userId, key];
    const nextStatus = status === undefined ? (current?.status ?? null) : status;
    const nextNote = note === undefined ? (current?.note ?? '') : truncateNote(note);
    if (nextStatus === null && nextNote === '') {
      await client.query('delete from role_statuses where user_id = $1 and role_key = $2', role);
      return null;
    }
    const now = new Date().toISOString();
    const since =
      nextStatus === null
        ? undefined
        : current !== undefined && current.status === nextStatus
          ? statusSince(current)
          : now;
    const roleStatus: RoleStatus = {
      status: nextStatus,
      note: nextNote,
      ...(since === undefined ? {} : { since }),
      updated: now,
    };
    await client.query(
      `insert into role_statuses (user_id, role_key, status, note, since, updated) values ($1, $2, $3, $4, $5, $6)
       on conflict (user_id, role_key) do update set status = excluded.status, note = excluded.note, since = excluded.since, updated = excluded.updated`,
      [...role, roleStatus.status, roleStatus.note, since ?? null, roleStatus.updated],
    );
    return roleStatus;
  });
