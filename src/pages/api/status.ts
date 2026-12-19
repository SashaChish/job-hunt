import type { APIRoute } from 'astro';
import { jsonResponse, readJsonBody } from '@/core/api/http';
import { MAX_STATUS_REQUEST_LENGTH } from '@/core/constants/limits';
import { collectRoles } from '@/core/domain/roles';
import { statusChangeSchema } from '@/core/schemas/applicationSchema';
import { appDatabase } from '@/core/store/appDatabase';
import { setApplication } from '@/core/store/applications';
import { loadDays } from '@/core/store/days';
import { currentUserId } from '@/core/store/users';

export const POST: APIRoute = async ({ request }) => {
  const parsedChange = statusChangeSchema.safeParse(
    await readJsonBody(request, MAX_STATUS_REQUEST_LENGTH),
  );
  if (!parsedChange.success)
    return jsonResponse({ message: 'The body is not a valid status change.' }, 400);
  const db = appDatabase();
  const userId = currentUserId();

  const days = (await loadDays(db, userId)).flatMap(({ day }) => (day ? [day] : []));
  const knownKeys = new Set(collectRoles(days).map((role) => role.key));
  if (!knownKeys.has(parsedChange.data.key))
    return jsonResponse({ message: 'The role is not in the shortlist history.' }, 400);

  try {
    return jsonResponse(await setApplication(db, userId, parsedChange.data));
  } catch {
    return new Response(null, { status: 500 });
  }
};
