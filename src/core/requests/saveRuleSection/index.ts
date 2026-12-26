import { z } from 'zod';
import { isSuccessful, postJson, readMessage } from '@/core/requests/request';
import { ROUTES } from '@/core/constants/routes';
import type { SectionValues, SettingsChange } from '@/core/schemas/ruleSections';

const NOT_SAVED_MESSAGE = 'The settings were not saved.';
const storedSchema = z.object({ values: z.record(z.string(), z.unknown()) });

/** Sends one section of the settings and returns what the server stored; throws an Error that says why when it was not saved. */
export const saveRuleSection = async (change: SettingsChange): Promise<SectionValues> => {
  const response = await postJson(ROUTES.saveSettings, change);
  if (response.status === 400 || response.status === 409)
    throw new Error(readMessage(response) ?? NOT_SAVED_MESSAGE);
  if (!isSuccessful(response)) throw new Error(NOT_SAVED_MESSAGE);

  const stored = storedSchema.safeParse(response.data);
  if (!stored.success)
    throw new Error('The settings were saved, but the server answer could not be read.');
  return stored.data.values;
};
