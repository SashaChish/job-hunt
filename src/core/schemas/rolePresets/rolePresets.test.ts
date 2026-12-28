import { describe, expect, it } from 'vitest';
import { ROLE_PRESETS, rolePresetOf, type RolePreset } from '@/core/constants/rolePresets';
import { roleValuesOf } from '@/core/domain/rolePresets';
import { NO_ROLE_PRESETS, rolePresetRemovalSchema, storedRolePresetsSchema } from './index';

const OWN_ID = '0b504bcd-45a2-4101-bcbe-4764892f7f6c';
const OTHER_OWN_ID = '11111111-2222-4333-8444-555555555555';

const listsOf = (titles: string[]): Record<string, unknown> => ({
  'role.titles_any': titles,
  'role.titles_none': [],
  'role.skills_core': [],
  'role.skills_other': [],
});

const ownRole = (id: string, label: string) => ({ id, label, values: listsOf(['a role']) });

const family = (id: string): RolePreset => {
  const found = rolePresetOf(id);
  if (found === undefined) throw new Error(`There is no role family ${id}.`);
  return found;
};

const problemsOf = (row: unknown): string[] => {
  const parsed = storedRolePresetsSchema.safeParse(row);
  return parsed.success
    ? []
    : parsed.error.issues.map(({ path, message }) => `${path.join('.')}: ${message}`);
};

describe('the row of the role presets', () => {
  it('reads a row that changed nothing, and every family as it came', () => {
    expect(storedRolePresetsSchema.parse(NO_ROLE_PRESETS)).toEqual({ families: {}, own: [] });
    for (const { id } of ROLE_PRESETS) {
      expect(problemsOf({ families: { [id]: roleValuesOf(family(id)) }, own: [] }), id).toEqual([]);
    }
  });

  it('holds a changed family by the id of its family, and a role of the owner with a name', () => {
    const changed = listsOf(['flutter']);

    const parsed = storedRolePresetsSchema.parse({
      families: { 'frontend-react': changed },
      own: [ownRole(OWN_ID, '  React at a bank  ')],
    });

    expect(parsed).toEqual({
      families: { 'frontend-react': changed },
      own: [{ id: OWN_ID, label: 'React at a bank', values: listsOf(['a role']) }],
    });
  });

  it('names a family the code no longer has', () => {
    expect(problemsOf({ families: { 'frontend-developer': listsOf(['x']) }, own: [] })).toEqual([
      'families.frontend-developer: There is no role family with this id.',
    ]);
  });

  it('refuses a row that lacks a part, or holds lists the Role section refuses', () => {
    expect(problemsOf({ own: [] })).toEqual([
      'families: Invalid input: expected record, received undefined',
    ]);
    expect(problemsOf({ families: { 'frontend-react': listsOf([]) }, own: [] })).toEqual([
      'families.frontend-react.role.titles_any: Add at least one entry.',
    ]);
  });

  it('refuses two roles of the owner with one name', () => {
    const row = { families: {}, own: [ownRole(OWN_ID, 'Same'), ownRole(OTHER_OWN_ID, 'Same')] };

    expect(problemsOf(row)).toEqual(['own.1.label: Another role of yours has this name.']);
  });

  it('refuses a role of the owner whose id is not the kind the browser makes', () => {
    const parsed = storedRolePresetsSchema.safeParse({
      families: {},
      own: [ownRole('my-role', 'Mine')],
    });

    expect(parsed.success ? [] : parsed.error.issues.map(({ path }) => path)).toEqual([
      ['own', 0, 'id'],
    ]);
  });
});

describe('the removal of a role', () => {
  it('names one role: which roles may go is for the store to say', () => {
    expect(rolePresetRemovalSchema.safeParse({ id: 'frontend-react' }).success).toBe(true);
    expect(rolePresetRemovalSchema.safeParse({ id: '' }).success).toBe(false);
    expect(rolePresetRemovalSchema.safeParse({}).success).toBe(false);
  });
});
