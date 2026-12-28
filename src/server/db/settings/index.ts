import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import type { Pool, PoolClient } from 'pg';
import { withRolePreset, withoutOwnRole } from '@/core/domain/rolePresets';
import { EDITABLE_SECTIONS } from '@/core/schemas/boards';
import {
  blankValuesOf,
  RULE_SECTIONS,
  type RuleSection,
  type SectionValues,
} from '@/core/schemas/ruleSections';
import {
  NO_ROLE_PRESETS,
  storedRolePresetsSchema,
  type RolePresetRef,
  type StoredRolePresets,
} from '@/core/schemas/rolePresets';
import { uniqueSorted } from '@/core/utils/uniqueSorted';
import { describeIssue } from '@/core/utils/errors';
import { inTransaction, type Queryable } from '@/server/db/database';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const valueAt = (object: unknown, path: readonly string[]): unknown =>
  path.reduce<unknown>((current, key) => (isRecord(current) ? current[key] : undefined), object);

export const withValueAt = (object: unknown, path: readonly string[], value: unknown): unknown => {
  const [key, ...rest] = path;
  if (key === undefined) return value;
  const parent = isRecord(object) ? object : {};
  return { ...parent, [key]: withValueAt(parent[key], rest, value) };
};

export interface SectionSnapshot {
  readonly id: string;
  readonly values: SectionValues;
  readonly problem: string | null;
  readonly startsBlank: boolean;
}

export interface Rules {
  readonly sections: readonly SectionSnapshot[];
}

const settingRowSchema = z.object({ key: z.string(), value: z.unknown() });

const storedValueSchema = z.object({ value: z.unknown() });

const readSection = (stored: Record<string, unknown>, section: RuleSection): SectionSnapshot => {
  const values = Object.fromEntries(
    section.fields.map(({ id }): [string, unknown] => [id, valueAt(stored, id.split('.'))]),
  );
  const parsed = section.valuesSchema.safeParse(values);
  if (parsed.success)
    return { id: section.id, values: parsed.data, problem: null, startsBlank: false };
  if (Object.values(values).every((value) => value === undefined))
    return { id: section.id, values: blankValuesOf(section), problem: null, startsBlank: true };
  return { id: section.id, values: {}, problem: describeIssue(parsed.error), startsBlank: false };
};

const toStoredRules = (rows: unknown): Record<string, unknown> =>
  Object.fromEntries(
    z
      .array(settingRowSchema)
      .parse(rows)
      .map(({ key, value }): [string, unknown] => [key, value]),
  );

export const readRules = async (db: Queryable, userId: string): Promise<Rules> => {
  const { rows } = await db.query('select key, value from settings where user_id = $1', [userId]);
  const stored = toStoredRules(rows);
  return { sections: EDITABLE_SECTIONS.map((section) => readSection(stored, section)) };
};

export const ROLE_PRESETS_KEY = 'role_presets';

export interface RolePresetsSnapshot {
  readonly presets: StoredRolePresets;
  readonly problem: string | null;
}

/** No row is nothing changed and nothing added. */
export const readRolePresets = async (
  db: Queryable,
  userId: string,
): Promise<RolePresetsSnapshot> => {
  const { rows } = await db.query('select value from settings where user_id = $1 and key = $2', [
    userId,
    ROLE_PRESETS_KEY,
  ]);
  const stored = z.array(storedValueSchema).parse(rows)[0]?.value;
  if (stored === undefined) return { presets: NO_ROLE_PRESETS, problem: null };
  const parsed = storedRolePresetsSchema.safeParse(stored);
  return parsed.success
    ? { presets: parsed.data, problem: null }
    : { presets: NO_ROLE_PRESETS, problem: describeIssue(parsed.error) };
};

const keysOf = (fields: readonly { id: string }[]): string[] =>
  uniqueSorted(fields.map(({ id }) => id.split('.')[0]));

/** Values as they travel as JSON, so a field left undefined and one that is missing compare equal. */
const asJson = (values: SectionValues): unknown => JSON.parse(JSON.stringify(values));

const isStoredAs = async (
  client: PoolClient,
  userId: string,
  section: RuleSection,
  expected: SectionValues,
): Promise<boolean> => {
  const { rows } = await client.query(
    'select key, value from settings where user_id = $1 and key = any($2::text[])',
    [userId, keysOf(section.fields)],
  );
  const current = readSection(toStoredRules(rows), section);
  return current.problem === null && isDeepStrictEqual(asJson(current.values), asJson(expected));
};

export const RULES_CHANGED_KEY = 'rules_changed_at';

const JUDGING_KEYS: ReadonlySet<string> = new Set(
  RULE_SECTIONS.flatMap(({ fields }) => fields.map(({ id }) => id.split('.')[0])),
);

export type SectionWrite =
  | 'saved'
  | 'changed elsewhere'
  | { readonly refusal: string }
  | { readonly saved: StoredRolePresets };

/** Saves of one owner wait for each other, as a key without a row has nothing to lock. */
const lockSettingsOf = async (client: PoolClient, userId: string): Promise<void> => {
  await client.query("select pg_advisory_xact_lock(hashtextextended('settings:' || $1, 0))", [
    userId,
  ]);
};

// The row is read and written whole, under the lock of the owner: written any other way, a save under one
// role would undo a change made to another meanwhile.
const rolePresetsUnderLock = async (
  client: PoolClient,
  userId: string,
): Promise<StoredRolePresets> => {
  const { rows } = await client.query(
    'select value from settings where user_id = $1 and key = $2 for update',
    [userId, ROLE_PRESETS_KEY],
  );
  const stored = z.array(storedValueSchema).parse(rows)[0]?.value;
  return stored === undefined ? NO_ROLE_PRESETS : storedRolePresetsSchema.parse(stored);
};

const writeRolePresets = async (
  client: PoolClient,
  userId: string,
  presets: StoredRolePresets,
): Promise<void> => {
  await client.query(
    `insert into settings (user_id, key, value) values ($1, $2, $3::jsonb)
     on conflict (user_id, key) do update set value = excluded.value where settings.value is distinct from excluded.value`,
    [userId, ROLE_PRESETS_KEY, JSON.stringify(presets)],
  );
};

/** A save that names a role stores the lists under it too, in the same transaction. */
export const writeRuleSection = async (
  pool: Pool,
  userId: string,
  section: RuleSection,
  values: SectionValues,
  expected: SectionValues,
  preset?: RolePresetRef,
): Promise<SectionWrite> => {
  const fields = section.fields.filter(({ id }) => values[id] !== undefined);
  const keys = keysOf(fields);
  return inTransaction(pool, async (client) => {
    await lockSettingsOf(client, userId);
    if (!(await isStoredAs(client, userId, section, expected))) return 'changed elsewhere';
    // A role that cannot be stored refuses the save before anything is written.
    const roleChange =
      preset === undefined
        ? undefined
        : withRolePreset(await rolePresetsUnderLock(client, userId), preset, values);
    if (roleChange !== undefined && 'problem' in roleChange) return { refusal: roleChange.problem };
    let hasJudgingChange = false;
    for (const key of keys) {
      const { rows } = await client.query(
        'select value from settings where user_id = $1 and key = $2 for update',
        [userId, key],
      );
      const stored = z.array(storedValueSchema).parse(rows)[0]?.value ?? {};
      // The row of a key holds the value of the key itself. A field under a board, such as nofluffjobs.categories, is written inside the row of that board.
      const value = fields
        .filter(({ id }) => id.split('.')[0] === key)
        .reduce<unknown>(
          (current, field) => withValueAt(current, field.id.split('.').slice(1), values[field.id]),
          stored,
        );
      const { rowCount } = await client.query(
        `insert into settings (user_id, key, value) values ($1, $2, $3::jsonb)
         on conflict (user_id, key) do update set value = excluded.value where settings.value is distinct from excluded.value`,
        [userId, key, JSON.stringify(value)],
      );
      if (rowCount !== 0 && JUDGING_KEYS.has(key)) hasJudgingChange = true;
    }
    if (hasJudgingChange) {
      await client.query(
        'insert into settings (user_id, key, value) values ($1, $2, to_jsonb(now())) on conflict (user_id, key) do update set value = excluded.value',
        [userId, RULES_CHANGED_KEY],
      );
    }
    if (roleChange === undefined) return 'saved';
    await writeRolePresets(client, userId, roleChange.presets);
    return { saved: roleChange.presets };
  });
};

export type RolePresetRemoval = { readonly presets: StoredRolePresets } | 'not a role of the owner';

export const removeOwnRole = async (
  pool: Pool,
  userId: string,
  id: string,
): Promise<RolePresetRemoval> =>
  inTransaction(pool, async (client) => {
    await lockSettingsOf(client, userId);
    const removal = withoutOwnRole(await rolePresetsUnderLock(client, userId), id);
    if ('problem' in removal) return 'not a role of the owner';
    await writeRolePresets(client, userId, removal.presets);
    return removal;
  });
