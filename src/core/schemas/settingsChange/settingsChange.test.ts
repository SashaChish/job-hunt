import { describe, expect, it } from 'vitest';
import { MAX_ROLE_NAME_LENGTH } from '@/core/constants/limits';
import { settingsChangeSchema } from './index';

const OWN_ID = '0b504bcd-45a2-4101-bcbe-4764892f7f6c';
const FAMILY_ID = 'frontend-react';

const problemsOfPreset = (preset: Record<string, unknown>): string[] => {
  const parsed = settingsChangeSchema.safeParse({
    section: 'role',
    values: {},
    expected: {},
    preset,
  });
  return parsed.success ? [] : parsed.error.issues.map(({ message }) => message);
};

describe('a settings change', () => {
  it('accepts a change that names a section and holds its values and the values it replaces', () => {
    const change = (fields: Record<string, unknown>) =>
      settingsChangeSchema.safeParse(fields).success;
    expect(change({ section: 'pay', values: {}, expected: {} })).toBe(true);
    expect(change({ section: 'nofluffjobs', values: {}, expected: {} })).toBe(true);
    expect(change({ section: '', values: {}, expected: {} })).toBe(false);
    expect(change({ section: 'pay', expected: {} })).toBe(false);
    expect(change({ section: 'pay', values: [], expected: {} })).toBe(false);
    expect(change({ section: 'pay', values: {} })).toBe(false);
  });

  it('names a role family by its id alone, and trims the name of a role of the owner', () => {
    const withPreset = (preset: Record<string, unknown>) =>
      settingsChangeSchema.safeParse({ section: 'role', values: {}, expected: {}, preset });

    expect(withPreset({ id: FAMILY_ID }).success).toBe(true);
    const own = withPreset({ id: OWN_ID, label: `  ${'a'.repeat(MAX_ROLE_NAME_LENGTH)}  ` });
    expect(own.success && own.data.preset?.label).toBe('a'.repeat(MAX_ROLE_NAME_LENGTH));
  });

  it('refuses a role that is neither a family nor one of the owner', () => {
    expect(problemsOfPreset({ id: 'my-role' })).toEqual([
      'There is no role with this id.',
      'Give this role a name.',
    ]);
    expect(problemsOfPreset({ id: OWN_ID })).toEqual(['Give this role a name.']);
    expect(problemsOfPreset({ id: OWN_ID, label: '  ' })).toEqual(['Give this role a name.']);
    expect(problemsOfPreset({ id: OWN_ID, label: 'a'.repeat(MAX_ROLE_NAME_LENGTH + 1) })).toEqual([
      `A name has at most ${MAX_ROLE_NAME_LENGTH} characters.`,
    ]);
    expect(problemsOfPreset({ id: FAMILY_ID, label: 'Another name' })).toEqual([
      'A role family keeps its name.',
    ]);
    expect(problemsOfPreset({ label: 'No id' })).toEqual([
      'Invalid input: expected string, received undefined',
    ]);
  });
});
