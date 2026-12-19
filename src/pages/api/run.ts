import type { APIRoute } from 'astro';
import { jsonResponse } from '@/core/api/http';
import { defaultStartRunContext, startRun } from '@/core/script/runStart';
import { appDatabase } from '@/core/store/appDatabase';
import { currentUserId } from '@/core/store/users';

export const POST: APIRoute = async () => {
  const result = await startRun(defaultStartRunContext(appDatabase(), currentUserId()));
  if (result.kind === 'conflict') return jsonResponse({ message: 'A run is already in progress.' }, 409);
  if (result.kind === 'failed') return jsonResponse({ message: result.message }, 500);
  return jsonResponse(result.status);
};
