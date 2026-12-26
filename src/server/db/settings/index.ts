import { z } from 'zod';
import type { Pool } from 'pg';
import { EDITABLE_SECTIONS } from '@/core/schemas/boards';
import {
  blankValuesOf,
  RULE_SECTIONS,
  type RuleSection,
  type SectionValues,
} from '@/core/schemas/ruleSections';
import { uniqueSorted } from '@/core/utils/uniqueSorted';
import { describeIssue } from '@/core/utils/errors';
import { inTransaction, type Queryable } from '@/server/db/database';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const valueAt = (object: unknown, path: readonly string[]): unknown =>
  path.reduce<unknown>((current, key) => (isRecord(current) ? current[key] : undefined), object);

/** A copy of `object` with `value` at `path`. A parent that is missing or not an object becomes one; other keys keep their place. */
export const withValueAt = (object: unknown, path: readonly string[], value: unknown): unknown => {
  const [key, ...rest] = path;
  if (key === undefined) return value;
  const parent = isRecord(object) ? object : {};
  return { ...parent, [key]: withValueAt(parent[key], rest, value) };
};

export interface SectionSnapshot {
  /** The id of the section: "boards" for the switch, the key of a board, or the id of a general section. */
  readonly id: string;
  /** The section's values as they are stored, with their defaults applied; empty when they are not in the expected shape. */
  readonly values: SectionValues;
  /** Null unless the values are not in the expected shape. The section cannot be edited until they are. */
  readonly problem: string | null;
  /** True when nothing of the section is stored and it cannot be read without it: the form starts blank, and Save stores it. */
  readonly startsBlank: boolean;
}

export interface Rules {
  /** One per section the Settings page edits: the boards' switch, each board, then the general sections. */
  readonly sections: readonly SectionSnapshot[];
}

/** One stored key of the search rules: a top-level key, with everything under it as its value. */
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

/** Reads every section of the search rules. Only the keys the page edits are checked; the rest is left alone. */
export const readRules = async (db: Queryable, userId: string): Promise<Rules> => {
  const { rows } = await db.query('select key, value from settings where user_id = $1', [userId]);
  const stored: Record<string, unknown> = Object.fromEntries(
    z
      .array(settingRowSchema)
      .parse(rows)
      .map(({ key, value }): [string, unknown] => [key, value]),
  );
  return { sections: EDITABLE_SECTIONS.map((section) => readSection(stored, section)) };
};

/** The settings row that keeps when the search rules last changed. It is not a rule: startCrawl sends a dismissed posting again when it was judged before this time. */
export const RULES_CHANGED_KEY = 'rules_changed_at';

/**
 * The keys of the general sections: the rules a posting is judged by. The switch of the boards and the search and the
 * companies of a board decide only what a run reads, so a change to them judges nothing again.
 */
const JUDGING_KEYS: ReadonlySet<string> = new Set(
  RULE_SECTIONS.flatMap(({ fields }) => fields.map(({ id }) => id.split('.')[0])),
);

/**
 * Writes the fields of one section as they are given, in one transaction, so that a section is saved as a whole.
 * A field the values do not hold is left as it is, and every other key is carried through unchanged and never checked.
 * A save that changes a rule a posting is judged by notes the time of the change, from the clock of the database, the
 * clock that stamps every judged posting; a save that changes nothing else, or the same values saved again, does not.
 */
export const writeRuleSection = async (
  pool: Pool,
  userId: string,
  section: RuleSection,
  values: SectionValues,
): Promise<void> => {
  const fields = section.fields.filter(({ id }) => values[id] !== undefined);
  const keys = uniqueSorted(fields.map(({ id }) => id.split('.')[0]));
  await inTransaction(pool, async (client) => {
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
  });
};
