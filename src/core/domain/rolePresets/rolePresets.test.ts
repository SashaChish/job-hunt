import { describe, expect, it } from 'vitest';
import { ROLE_PRESETS, rolePresetOf, type RolePreset } from '@/core/constants/rolePresets';
import { NO_ROLE_PRESETS, type StoredRolePresets } from '@/core/schemas/rolePresets';
import {
  currentRoleId,
  isChangedFamily,
  roleChoiceOf,
  roleChoicesOf,
  roleValuesOf,
  sameRoleValues,
  withRolePreset,
  withoutOwnRole,
} from './index';

const OWN_ID = '0b504bcd-45a2-4101-bcbe-4764892f7f6c';
const OTHER_OWN_ID = '11111111-2222-4333-8444-555555555555';

const family = (id: string): RolePreset => {
  const found = rolePresetOf(id);
  if (found === undefined) throw new Error(`There is no role family ${id}.`);
  return found;
};

const listsOf = (titles: string[], skills: string[] = []): Record<string, unknown> => ({
  'role.titles_any': titles,
  'role.titles_none': [],
  'role.skills_core': skills,
  'role.skills_other': [],
});

const CHANGED = listsOf(['flutter'], ['Flutter']);
const OWN_LISTS = listsOf(['banking'], ['React']);
const OWN = { id: OWN_ID, label: 'React at a bank', values: OWN_LISTS };

describe('the lists of a role family', () => {
  it('are the lists of its four fields, each under the id of its field', () => {
    const frontend = family('frontend-react');

    expect(roleValuesOf(frontend)).toEqual({
      'role.titles_any': frontend.titlesAny,
      'role.titles_none': frontend.titlesNone,
      'role.skills_core': frontend.skillsCore,
      'role.skills_other': frontend.skillsOther,
    });
  });

  it('compare the same whatever the order of their keys', () => {
    expect(sameRoleValues(listsOf(['react']), listsOf(['react']))).toBe(true);
    expect(
      sameRoleValues(
        { 'role.skills_core': [], 'role.titles_any': ['react'] },
        { 'role.titles_any': ['react'], 'role.skills_core': [] },
      ),
    ).toBe(true);
    expect(sameRoleValues(listsOf(['react']), listsOf(['react', 'vue']))).toBe(false);
  });
});

describe('the roles the picker offers', () => {
  it('are the families as they came when nothing is stored, in the order of the code', () => {
    const choices = roleChoicesOf(NO_ROLE_PRESETS);

    expect(choices.map(({ id }) => id)).toEqual(ROLE_PRESETS.map(({ id }) => id));
    expect(choices.every(({ kind }) => kind === 'family')).toBe(true);
    expect(choices.every((choice) => !isChangedFamily(choice))).toBe(true);
  });

  it('give a changed family the lists the owner saved, and keep the ones it came with', () => {
    const stored: StoredRolePresets = { families: { 'frontend-react': CHANGED }, own: [] };
    const choice = roleChoiceOf(roleChoicesOf(stored), 'frontend-react');

    expect(choice?.kind === 'family' && choice.values).toEqual(CHANGED);
    expect(choice?.kind === 'family' && choice.originalValues).toEqual(
      roleValuesOf(family('frontend-react')),
    );
    expect(choice !== undefined && isChangedFamily(choice)).toBe(true);
  });

  it('come after the families, in the order they were added, each changed', () => {
    const second = { id: OTHER_OWN_ID, label: 'Second', values: CHANGED };
    const choices = roleChoicesOf({ families: {}, own: [OWN, second] });
    const own = choices.filter(({ kind }) => kind === 'own');

    expect(own.map(({ label }) => label)).toEqual(['React at a bank', 'Second']);
    expect(choices.slice(-2)).toEqual(own);
    expect(own.every((choice) => !isChangedFamily(choice))).toBe(true);
  });
});

describe('the role of given lists', () => {
  it('is the first role whose lists they are, and none when no role has them', () => {
    const choices = roleChoicesOf({ families: {}, own: [OWN] });

    expect(currentRoleId(choices, roleValuesOf(family('frontend-react')))).toBe('frontend-react');
    expect(currentRoleId(choices, OWN_LISTS)).toBe(OWN_ID);
    expect(currentRoleId(choices, listsOf(['gardener']))).toBeUndefined();
  });
});

describe('a save under a role', () => {
  it('stores the lists of a family it changed, and drops them when they are those it came with', () => {
    const original = roleValuesOf(family('frontend-react'));

    const changed = withRolePreset(NO_ROLE_PRESETS, { id: 'frontend-react' }, CHANGED);
    expect(changed).toEqual({ presets: { families: { 'frontend-react': CHANGED }, own: [] } });

    const restored = withRolePreset(
      { families: { 'frontend-react': CHANGED }, own: [OWN] },
      { id: 'frontend-react' },
      original,
    );
    expect(restored).toEqual({ presets: { families: {}, own: [OWN] } });
  });

  it('adds a role of the owner, and changes the one it knows by its id', () => {
    const added = withRolePreset(
      NO_ROLE_PRESETS,
      { id: OWN_ID, label: 'React at a bank' },
      OWN_LISTS,
    );
    expect(added).toEqual({ presets: { families: {}, own: [OWN] } });

    const renamed = withRolePreset(
      { families: {}, own: [OWN] },
      { id: OWN_ID, label: 'React at a bank, remote' },
      CHANGED,
    );
    expect(renamed).toEqual({
      presets: {
        families: {},
        own: [{ id: OWN_ID, label: 'React at a bank, remote', values: CHANGED }],
      },
    });
  });

  it('is refused for a name another role of the owner has, or for no name', () => {
    const stored = { families: {}, own: [OWN] };

    expect(withRolePreset(stored, { id: OTHER_OWN_ID, label: 'React at a bank' }, CHANGED)).toEqual(
      {
        problem: 'Another role of yours has this name.',
      },
    );
    expect(withRolePreset(stored, { id: OTHER_OWN_ID }, CHANGED)).toEqual({
      problem: 'Give this role a name.',
    });
    // A role may save under the name it already has.
    expect(withRolePreset(stored, { id: OWN_ID, label: 'React at a bank' }, CHANGED)).toEqual({
      presets: { families: {}, own: [{ id: OWN_ID, label: 'React at a bank', values: CHANGED }] },
    });
  });
});

describe('the removal of a role', () => {
  it('takes a role of the owner out, and refuses a family or a role that is not there', () => {
    const second = { id: OTHER_OWN_ID, label: 'Second', values: CHANGED };

    expect(withoutOwnRole({ families: {}, own: [OWN, second] }, OWN_ID)).toEqual({
      presets: { families: {}, own: [second] },
    });
    expect(withoutOwnRole({ families: {}, own: [OWN] }, 'frontend-react')).toEqual({
      problem: 'This is not a role of your own.',
    });
    expect(withoutOwnRole({ families: {}, own: [OWN] }, OTHER_OWN_ID)).toEqual({
      problem: 'This is not a role of your own.',
    });
  });
});
