import type { APIRoute } from 'astro';
import { jsonResponse, messageResponse, parseJsonBody, serverErrorResponse } from '@/server/http';
import { MAX_STATUS_REQUEST_LENGTH } from '@/core/constants/limits';
import { roleStatusChangeSchema } from '@/core/schemas/roleStatus';
import { appDatabase } from '@/server/appDatabase';
import { roleExists, setRoleStatus } from '@/server/db/roleStatuses';
import { currentUserId } from '@/server/db/users';

export const POST: APIRoute = async ({ request }) => {
  const parsedChange = await parseJsonBody(
    request,
    roleStatusChangeSchema,
    MAX_STATUS_REQUEST_LENGTH,
  );
  if (!parsedChange.success) return messageResponse('The body is not a valid status change.', 400);
  const db = appDatabase();
  const userId = currentUserId();

  if (!(await roleExists(db, userId, parsedChange.data.key)))
    return messageResponse('The role is not in the shortlist history.', 400);

  try {
    return jsonResponse(await setRoleStatus(db, userId, parsedChange.data));
  } catch {
    return serverErrorResponse();
  }
};
