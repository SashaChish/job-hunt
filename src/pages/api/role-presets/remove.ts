import type { APIRoute } from 'astro';
import { jsonResponse, messageResponse, parseJsonBody, serverErrorResponse } from '@/server/http';
import { MAX_ROLE_REMOVAL_REQUEST_LENGTH } from '@/core/constants/limits';
import { rolePresetRemovalSchema } from '@/core/schemas/rolePresets';
import { appDatabase } from '@/server/appDatabase';
import { describeIssue } from '@/core/utils/errors';
import { removeOwnRole } from '@/server/db/settings';
import { currentUserId } from '@/server/db/users';

const NOT_OWN_MESSAGE = 'This is not a role of your own, so it is not removed.';

export const POST: APIRoute = async ({ request }) => {
  const parsed = await parseJsonBody(
    request,
    rolePresetRemovalSchema,
    MAX_ROLE_REMOVAL_REQUEST_LENGTH,
  );
  if (!parsed.success)
    return messageResponse(`The role was not removed: ${describeIssue(parsed.error)}`, 400);

  try {
    const removed = await removeOwnRole(appDatabase(), currentUserId(), parsed.data.id);
    if (removed === 'not a role of the owner') return messageResponse(NOT_OWN_MESSAGE, 400);
    return jsonResponse(removed.presets);
  } catch {
    return serverErrorResponse();
  }
};
