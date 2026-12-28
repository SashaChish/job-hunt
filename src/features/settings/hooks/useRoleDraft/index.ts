import { useState } from 'react';
import type { SelectOption } from '@/components/SelectField/SelectField';
import {
  currentRoleId,
  roleChoiceOf,
  roleChoicesOf,
  type RoleChoice,
} from '@/core/domain/rolePresets';
import { removeRolePreset } from '@/core/requests/removeRolePreset';
import type { SectionValues } from '@/core/schemas/ruleSections';
import {
  NO_ROLE_PRESETS,
  rolePresetRefSchema,
  type RolePresetRef,
  type StoredRolePresets,
} from '@/core/schemas/rolePresets';
import { describeError } from '@/core/utils/errors';

/** The role the lists on screen belong to: none, one being added, or one of the choices. */
export type RoleOnScreen =
  RoleChoice | { readonly kind: 'new'; readonly id: string } | { readonly kind: 'none' };

interface RoleStart {
  readonly id: string | null;
  readonly name: string;
}

export interface RoleDraft {
  readonly onScreen: RoleOnScreen;
  readonly options: readonly SelectOption[];
  readonly name: string;
  /** The name of a role of the owner's own, as typed. */
  readonly isNameChanged: boolean;
  /** The lists or the name differ from what is stored. */
  readonly isChanged: boolean;
  /** A change of the role would lose what is not stored, or a write is going on. */
  readonly isBlocked: boolean;
  readonly isRemoving: boolean;
  /** What a save names: nothing when the lists belong to no role. */
  readonly toSave: RolePresetRef | undefined;
  choose: (id: string) => void;
  add: () => void;
  resetFamily: () => void;
  changeName: (name: string) => void;
  /** Returns to the role the stored lists were saved under. */
  discard: () => void;
  saved: (presets: StoredRolePresets | undefined) => void;
  remove: () => Promise<void>;
  /** Why the role cannot be saved as it is named, or null. */
  saveProblem: () => string | null;
}

interface RoleDraftOptions {
  /** The role presets as the page read them; a section that starts from no role has none. */
  stored: StoredRolePresets | undefined;
  /** The lists as they are stored. */
  savedValues: SectionValues;
  /** What a role being added starts from. */
  blankValues: SectionValues;
  isListsChanged: boolean;
  isSaving: boolean;
  /** Puts other lists on screen: the form is built again, and the messages go. */
  showLists: (values: SectionValues) => void;
  clearMessages: () => void;
  showError: (message: string) => void;
}

const FAMILY_GROUP = 'Role families';
const OWN_GROUP = 'Your roles';
const NAME_TAKEN_MESSAGE = 'Another role of yours has this name.';

/** The role the stored lists were saved under, and its name. */
const startOf = (stored: StoredRolePresets | undefined, savedValues: SectionValues): RoleStart => {
  const choices = roleChoicesOf(stored ?? NO_ROLE_PRESETS);
  const choice = roleChoiceOf(choices, currentRoleId(choices, savedValues) ?? '');
  return { id: choice?.id ?? null, name: choice?.kind === 'own' ? choice.label : '' };
};

const toSaveUnder = (onScreen: RoleOnScreen, name: string): RolePresetRef | undefined => {
  switch (onScreen.kind) {
    case 'none':
      return undefined;
    case 'family':
      return { id: onScreen.id };
    case 'own':
    case 'new':
      return { id: onScreen.id, label: name };
    default: {
      const unhandled: never = onScreen;
      throw new Error(`Unknown role on screen: ${unhandled}`);
    }
  }
};

export const useRoleDraft = ({
  stored,
  savedValues,
  blankValues,
  isListsChanged,
  isSaving,
  showLists,
  clearMessages,
  showError,
}: RoleDraftOptions): RoleDraft => {
  const [presets, setPresets] = useState<StoredRolePresets>(stored ?? NO_ROLE_PRESETS);
  const [roleId, setRoleId] = useState<string | null>(() => startOf(stored, savedValues).id);
  const [name, setName] = useState<string>(() => startOf(stored, savedValues).name);
  const [isRemoving, setIsRemoving] = useState(false);

  const choices = roleChoicesOf(presets);
  const choice = roleId === null ? undefined : roleChoiceOf(choices, roleId);
  const onScreen: RoleOnScreen =
    choice ?? (roleId === null ? { kind: 'none' } : { kind: 'new', id: roleId });

  const isNameChanged = choice?.kind === 'own' && name !== choice.label;
  const isChanged = isListsChanged || isNameChanged;
  const isBlocked = isChanged || isSaving || isRemoving;
  const toSave = toSaveUnder(onScreen, name);

  const choose = (id: string): void => {
    if (isBlocked) return;
    const next = roleChoiceOf(choices, id);
    if (next === undefined) return;
    showLists(next.values);
    setRoleId(id);
    setName(next.kind === 'own' ? next.label : '');
  };

  const add = (): void => {
    if (isBlocked) return;
    showLists(blankValues);
    setRoleId(crypto.randomUUID());
    setName('');
  };

  const resetFamily = (): void => {
    if (isBlocked || onScreen.kind !== 'family') return;
    showLists(onScreen.originalValues);
  };

  const changeName = (next: string): void => {
    clearMessages();
    setName(next);
  };

  const discard = (): void => {
    setRoleId(currentRoleId(choices, savedValues) ?? null);
    setName('');
  };

  const saved = (next: StoredRolePresets | undefined): void => {
    if (next === undefined) return;
    setPresets(next);
    const storedRole = roleChoiceOf(roleChoicesOf(next), roleId ?? '');
    // The name as it is stored, trimmed.
    if (storedRole?.kind === 'own') setName(storedRole.label);
  };

  const remove = async (): Promise<void> => {
    if (isBlocked || onScreen.kind !== 'own') return;
    setIsRemoving(true);
    try {
      const next = await removeRolePreset(onScreen.id);
      setPresets(next);
      // A run keeps the lists on screen; they belong to a role only if one still has them.
      setRoleId(currentRoleId(roleChoicesOf(next), savedValues) ?? null);
      setName('');
    } catch (error) {
      showError(describeError(error));
    } finally {
      setIsRemoving(false);
    }
  };

  const saveProblem = (): string | null => {
    if (toSave === undefined) return null;
    const parsed = rolePresetRefSchema.safeParse(toSave);
    // Each sentence names the name of the role itself, so no path is put before it.
    if (!parsed.success) return parsed.error.issues.map(({ message }) => message).join(' ');
    const { label } = parsed.data;
    const isNameTaken = choices.some(
      ({ kind, id, label: taken }) => kind === 'own' && id !== toSave.id && label === taken,
    );
    return isNameTaken ? NAME_TAKEN_MESSAGE : null;
  };

  return {
    onScreen,
    options: choices.map((role) => ({
      value: role.id,
      label: role.label,
      group: role.kind === 'family' ? FAMILY_GROUP : OWN_GROUP,
    })),
    name,
    isNameChanged,
    isChanged,
    isBlocked,
    isRemoving,
    toSave,
    choose,
    add,
    resetFamily,
    changeName,
    discard,
    saved,
    remove,
    saveProblem,
  };
};
