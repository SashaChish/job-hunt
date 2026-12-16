import type { APIRoute } from 'astro';
import { jsonResponse, readJsonBody } from '@/core/api/http';
import { MAX_STATUS_REQUEST_LENGTH } from '@/core/constants/limits';
import { collectRoles } from '@/core/domain/roles';
import { statusChangeSchema } from '@/core/schemas/applicationSchema';
import { setApplication } from '@/core/store/applications';
import { loadTrackedDays } from '@/core/store/dayFiles';

export const POST: APIRoute = async ({ request }) => {
  const parsedChange = statusChangeSchema.safeParse(await readJsonBody(request, MAX_STATUS_REQUEST_LENGTH));
  if (!parsedChange.success) return jsonResponse({ message: 'The body is not a valid status change.' }, 400);
  const change = parsedChange.data;

  const days = loadTrackedDays().flatMap(({ day }) => (day ? [day] : []));
  const knownKeys = new Set(collectRoles(days).map((role) => role.key));
  if (!knownKeys.has(change.key)) return jsonResponse({ message: 'The role is not in the shortlist history.' }, 400);

  try {
    const application = setApplication(change);
    return jsonResponse(application);
  } catch {
    return new Response(null, { status: 500 });
  }
};
