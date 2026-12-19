import type { APIRoute } from 'astro';
import { jsonResponse } from '@/core/api/http';
import { defaultStartRunContext, startRun } from '@/core/script/runStart';
import { appDatabase } from '@/core/store/appDatabase';
import { crawlToken } from '@/core/store/crawlToken';
import { currentUserId } from '@/core/store/users';

/** Starts the shortlist. The script reports back to this server, so it is given the address this request came to. */
export const POST: APIRoute = async ({ url }) => {
  const result = await startRun(defaultStartRunContext(appDatabase(), currentUserId(), { server: url.origin, token: crawlToken() }));
  if (result.kind === 'conflict') return jsonResponse({ message: 'A run is already in progress.' }, 409);
  if (result.kind === 'failed') return jsonResponse({ message: result.message }, 500);
  return jsonResponse(result.status);
};
