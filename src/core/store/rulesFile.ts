import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { RULE_SECTIONS, describeIssue, type RuleSection, type SectionId, type SectionValues } from '@/core/schemas/ruleSections';
import { describeError } from '@/core/utils/errors';
import { scriptConfigPath } from './paths';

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
  readonly id: SectionId;
  /** The section's values as the file holds them, with its defaults applied; empty when they are not in the expected shape. */
  readonly values: SectionValues;
  /** Null unless the values are not in the expected shape. The section cannot be edited until the file is fixed. */
  readonly problem: string | null;
}

export interface RulesFile {
  /** One per section, in the order of RULE_SECTIONS; empty when the file itself cannot be read. */
  sections: readonly SectionSnapshot[];
  /** Null unless settings/config.json is missing or is not a JSON object. */
  problem: string | null;
}

const describeFileProblem = (error: unknown): string => `settings/config.json is not in the expected shape (${describeError(error)})`;

const readObject = (file: string): { object: Record<string, unknown> | null; problem: string | null } => {
  if (!existsSync(file)) return { object: null, problem: 'settings/config.json does not exist.' };
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
    return isRecord(parsed)
      ? { object: parsed, problem: null }
      : { object: null, problem: describeFileProblem(new Error('the top level is not an object')) };
  } catch (error) {
    return { object: null, problem: describeFileProblem(error) };
  }
};

const readSection = (object: Record<string, unknown>, section: RuleSection): SectionSnapshot => {
  const stored = Object.fromEntries(section.fields.map((field) => [field.id, valueAt(object, field.id.split('.'))]));
  const parsed = section.valuesSchema.safeParse(stored);
  if (parsed.success) return { id: section.id, values: parsed.data, problem: null };
  return { id: section.id, values: {}, problem: `settings/config.json: ${describeIssue(parsed.error)}` };
};

/** Reads every section of the script's settings. Only the keys the page edits are checked; the rest of the file is left alone. */
export const readRulesFile = (file: string = scriptConfigPath): RulesFile => {
  const { object, problem } = readObject(file);
  if (object === null) return { sections: [], problem };
  return { sections: RULE_SECTIONS.map((section) => readSection(object, section)), problem: null };
};

/**
 * Writes the fields of one section into the file as it is at that moment. A field the values do not hold is left as
 * it is, and every other key is carried through unchanged and never checked. Throws when the file cannot be read;
 * a damaged file is never overwritten.
 */
export const writeRuleSection = (section: RuleSection, values: SectionValues, file: string = scriptConfigPath): void => {
  const { object, problem } = readObject(file);
  if (object === null) throw new Error(problem ?? 'settings/config.json cannot be read.');
  const merged = section.fields.reduce<unknown>(
    (current, field) => (values[field.id] === undefined ? current : withValueAt(current, field.id.split('.'), values[field.id])),
    object,
  );
  const temporary = `${file}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(merged, null, 2)}\n`);
  renameSync(temporary, file);
};
