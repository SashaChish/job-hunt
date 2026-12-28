import { isSuccessful, postJson, readMessage } from '@/core/requests/request';
import { ROUTES } from '@/core/constants/routes';
import { storedRolePresetsSchema, type StoredRolePresets } from '@/core/schemas/rolePresets';

const NOT_REMOVED_MESSAGE = 'The role was not removed.';

export const removeRolePreset = async (id: string): Promise<StoredRolePresets> => {
  const response = await postJson(ROUTES.removeRolePreset, { id });
  if (response.status === 400) throw new Error(readMessage(response) ?? NOT_REMOVED_MESSAGE);
  if (!isSuccessful(response)) throw new Error(NOT_REMOVED_MESSAGE);

  const stored = storedRolePresetsSchema.safeParse(response.data);
  if (!stored.success)
    throw new Error('The role was removed, but the server answer could not be read.');
  return stored.data;
};
