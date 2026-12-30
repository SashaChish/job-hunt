import { z } from 'zod';
import { postForData } from '@/core/requests/request';
import { ROUTES } from '@/core/constants/routes';
import { storedRolePresetsSchema, type StoredRolePresets } from '@/core/schemas/rolePresets';
import type { SectionValues } from '@/core/schemas/ruleSections';
import type { SettingsChange } from '@/core/schemas/settingsChange';

export interface SavedSection {
  readonly values: SectionValues;
  readonly presets?: StoredRolePresets;
}

const storedSchema = z.object({
  values: z.record(z.string(), z.unknown()),
  presets: storedRolePresetsSchema.optional(),
});

export const saveRuleSection = (change: SettingsChange): Promise<SavedSection> =>
  postForData({
    route: ROUTES.saveSettings,
    body: change,
    schema: storedSchema,
    refusedStatuses: [400, 409],
    failedMessage: 'The settings were not saved.',
    unreadableMessage: 'The settings were saved, but the server answer could not be read.',
  });
