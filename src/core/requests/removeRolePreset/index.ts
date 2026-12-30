import { postForData } from '@/core/requests/request';
import { ROUTES } from '@/core/constants/routes';
import { storedRolePresetsSchema, type StoredRolePresets } from '@/core/schemas/rolePresets';

export const removeRolePreset = (id: string): Promise<StoredRolePresets> =>
  postForData({
    route: ROUTES.removeRolePreset,
    body: { id },
    schema: storedRolePresetsSchema,
    refusedStatuses: [400],
    failedMessage: 'The role was not removed.',
    unreadableMessage: 'The role was removed, but the server answer could not be read.',
  });
