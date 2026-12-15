import type { APIRoute } from 'astro';
import { MAX_STATUS_REQUEST_LENGTH } from '@/core/constants/limits';
import { collectRoles } from '@/core/domain/roles';
import { statusChangeSchema } from '@/core/schemas/applicationSchema';
import { setApplication } from '@/core/store/applications';
import { loadTrackedDays } from '@/core/store/dayFiles';

const readValidChange = async (request: Request) => {
  const text = await request.text();
  if (text.length > MAX_STATUS_REQUEST_LENGTH) return null;
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return null;
  }
  const parsed = statusChangeSchema.safeParse(body);
  return parsed.success ? parsed.data : null;
};

const reject = (message: string): Response =>
  new Response(JSON.stringify({ message }), { status: 400, headers: { 'Content-Type': 'application/json' } });

export const POST: APIRoute = async ({ request }) => {
  const change = await readValidChange(request);
  if (!change) return reject('The body is not a valid status change.');

  const days = loadTrackedDays().flatMap(({ day }) => (day ? [day] : []));
  const knownKeys = new Set(collectRoles(days).map((role) => role.key));
  if (!knownKeys.has(change.key)) return reject('The role is not in the shortlist history.');

  try {
    const application = setApplication(change);
    return new Response(JSON.stringify(application), { headers: { 'Content-Type': 'application/json' } });
  } catch {
    return new Response(null, { status: 500 });
  }
};
