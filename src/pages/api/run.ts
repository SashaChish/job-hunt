import type { APIRoute } from 'astro';
import { jsonResponse } from '@/server/http';
import { defaultStartRunContext, startRun } from '@/server/crawl/runStart';
import { appDatabase } from '@/server/appDatabase';
import { crawlAccess } from '@/server/crawl/crawlAccess';
import { currentUserId } from '@/server/db/users';

export const POST: APIRoute = async ({ url }) => {
  const result = await startRun(
    defaultStartRunContext(appDatabase(), currentUserId(), crawlAccess(url.origin)),
  );
  if (result.kind === 'conflict')
    return jsonResponse({ message: 'A run is already in progress.' }, 409);
  if (result.kind === 'failed') return jsonResponse({ message: result.message }, 500);
  return jsonResponse(result.status);
};
