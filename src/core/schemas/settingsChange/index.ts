import { z } from 'zod';
import { rolePresetRefSchema } from '@/core/schemas/rolePresets';

export const settingsChangeSchema = z.object({
  section: z.string().min(1),
  values: z.record(z.string(), z.unknown()),
  expected: z.record(z.string(), z.unknown()),
  /** Only a save of the Role section has one: the role it stores the lists under. */
  preset: rolePresetRefSchema.optional(),
});
export type SettingsChange = z.infer<typeof settingsChangeSchema>;
