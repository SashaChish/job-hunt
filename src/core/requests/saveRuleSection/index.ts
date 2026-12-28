import { z } from 'zod';
import { isSuccessful, postJson, readMessage } from '@/core/requests/request';
import { ROUTES } from '@/core/constants/routes';
import { storedRolePresetsSchema, type StoredRolePresets } from '@/core/schemas/rolePresets';
import type { SectionValues } from '@/core/schemas/ruleSections';
import type { SettingsChange } from '@/core/schemas/settingsChange';

const NOT_SAVED_MESSAGE = 'The settings were not saved.';

export interface SavedSection {
  readonly values: SectionValues;
  /** Only a save under a role answers it: the role presets as they are stored now. */
  readonly presets?: StoredRolePresets;
}

const storedSchema = z.object({
  values: z.record(z.string(), z.unknown()),
  presets: storedRolePresetsSchema.optional(),
});

export const saveRuleSection = async (change: SettingsChange): Promise<SavedSection> => {
  const response = await postJson(ROUTES.saveSettings, change);
  if (response.status === 400 || response.status === 409)
    throw new Error(readMessage(response) ?? NOT_SAVED_MESSAGE);
  if (!isSuccessful(response)) throw new Error(NOT_SAVED_MESSAGE);

  const stored = storedSchema.safeParse(response.data);
  if (!stored.success)
    throw new Error('The settings were saved, but the server answer could not be read.');
  return stored.data;
};
