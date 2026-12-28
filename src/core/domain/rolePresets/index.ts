import { ROLE_PRESETS, rolePresetOf, type RolePreset } from '@/core/constants/rolePresets';
import { ROLE_STARTER, type SectionValues } from '@/core/schemas/ruleSections';
import type { RolePresetRef, StoredOwnRole, StoredRolePresets } from '@/core/schemas/rolePresets';

/** A role the picker offers: a family, as it came or as the owner changed it, or a role of the owner's own. */
export type RoleChoice =
  | {
      readonly kind: 'family';
      readonly id: string;
      readonly label: string;
      readonly values: SectionValues;
      readonly originalValues: SectionValues;
    }
  | {
      readonly kind: 'own';
      readonly id: string;
      readonly label: string;
      readonly values: SectionValues;
    };

export type RolePresetsChange =
  { readonly presets: StoredRolePresets } | { readonly problem: string };

const ROLE_FIELD_IDS = [
  ROLE_STARTER.titlesAny,
  ROLE_STARTER.titlesNone,
  ROLE_STARTER.skillsCore,
  ROLE_STARTER.skillsOther,
] as const;

export const roleValuesOf = (family: RolePreset): SectionValues => ({
  [ROLE_STARTER.titlesAny]: [...family.titlesAny],
  [ROLE_STARTER.titlesNone]: [...family.titlesNone],
  [ROLE_STARTER.skillsCore]: [...family.skillsCore],
  [ROLE_STARTER.skillsOther]: [...family.skillsOther],
});

/** List by list, so the order of the keys of two values does not matter. */
export const sameRoleValues = (one: SectionValues, other: SectionValues): boolean =>
  ROLE_FIELD_IDS.every((id) => JSON.stringify(one[id]) === JSON.stringify(other[id]));

export const roleChoicesOf = (stored: StoredRolePresets): readonly RoleChoice[] => [
  ...ROLE_PRESETS.map((family): RoleChoice => {
    const originalValues = roleValuesOf(family);
    return {
      kind: 'family',
      id: family.id,
      label: family.label,
      values: stored.families[family.id] ?? originalValues,
      originalValues,
    };
  }),
  ...stored.own.map(({ id, label, values }): RoleChoice => ({ kind: 'own', id, label, values })),
];

export const roleChoiceOf = (choices: readonly RoleChoice[], id: string): RoleChoice | undefined =>
  choices.find(({ id: choiceId }) => choiceId === id);

/** The role whose lists these are: the first of two that share them. */
export const currentRoleId = (
  choices: readonly RoleChoice[],
  values: SectionValues,
): string | undefined => choices.find(({ values: lists }) => sameRoleValues(lists, values))?.id;

export const isChangedFamily = (choice: RoleChoice): boolean =>
  choice.kind === 'family' && !sameRoleValues(choice.values, choice.originalValues);

export const withRolePreset = (
  stored: StoredRolePresets,
  ref: RolePresetRef,
  values: SectionValues,
): RolePresetsChange => {
  const family = rolePresetOf(ref.id);
  if (family !== undefined) {
    const isAsItCame = sameRoleValues(values, roleValuesOf(family));
    const families = isAsItCame
      ? Object.fromEntries(Object.entries(stored.families).filter(([id]) => id !== family.id))
      : { ...stored.families, [family.id]: values };
    return { presets: { ...stored, families } };
  }
  const { label } = ref;
  if (label === undefined) return { problem: 'Give this role a name.' };
  const isNameTaken = stored.own.some((role) => role.id !== ref.id && role.label === label);
  if (isNameTaken) return { problem: 'Another role of yours has this name.' };
  const role: StoredOwnRole = { id: ref.id, label, values };
  const isKnown = stored.own.some(({ id }) => id === ref.id);
  return {
    presets: {
      ...stored,
      own: isKnown
        ? stored.own.map((current) => (current.id === ref.id ? role : current))
        : [...stored.own, role],
    },
  };
};

export const withoutOwnRole = (stored: StoredRolePresets, id: string): RolePresetsChange => {
  const isOwn = stored.own.some((role) => role.id === id);
  if (!isOwn) return { problem: 'This is not a role of your own.' };
  return { presets: { ...stored, own: stored.own.filter((role) => role.id !== id) } };
};
