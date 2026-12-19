import type { APIRoute } from 'astro';
import { jsonResponse, readJsonBody } from '@/server/http';
import { MAX_STATUS_REQUEST_LENGTH } from '@/core/constants/limits';
import { statusChangeSchema } from '@/core/schemas/applicationSchema';
import { appDatabase } from '@/server/appDatabase';
import { roleExists, setApplication } from '@/server/db/applications';
import { currentUserId } from '@/server/db/users';

export const POST: APIRoute = async ({ request }) => {
  const parsedChange = statusChangeSchema.safeParse(
    await readJsonBody(request, MAX_STATUS_REQUEST_LENGTH),
  );
  if (!parsedChange.success)
    return jsonResponse({ message: 'The body is not a valid status change.' }, 400);
  const db = appDatabase();
  const userId = currentUserId();

  if (!(await roleExists(db, userId, parsedChange.data.key)))
    return jsonResponse({ message: 'The role is not in the shortlist history.' }, 400);

  try {
    return jsonResponse(await setApplication(db, userId, parsedChange.data));
  } catch {
    return new Response(null, { status: 500 });
  }
};
