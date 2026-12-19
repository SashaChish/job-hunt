import type { APIRoute } from 'astro';
import { refuseCrawl } from '@/core/api/crawlAccess';
import { jsonResponse, readJsonBody } from '@/core/api/http';
import { MAX_CRAWL_REQUEST_LENGTH } from '@/core/constants/limits';
import { crawlResultRequestSchema } from '@/core/schemas/crawlSchema';
import { appDatabase } from '@/core/store/appDatabase';
import { finishCrawl } from '@/core/store/crawls';
import { currentUserId } from '@/core/store/users';

/** Stores how a run ended and what it found, in one transaction. */
export const POST: APIRoute = async ({ request }) => {
  const refused = refuseCrawl(request);
  if (refused !== null) return refused;

  const parsed = crawlResultRequestSchema.safeParse(
    await readJsonBody(request, MAX_CRAWL_REQUEST_LENGTH),
  );
  if (!parsed.success)
    return jsonResponse({ message: 'The body does not say how a crawl ended.' }, 400);
  if (parsed.data.outcome === 'ok' && parsed.data.report === undefined) {
    return jsonResponse({ message: 'A crawl that ended well must bring its report.' }, 400);
  }

  const finished = await finishCrawl(appDatabase(), currentUserId(), parsed.data, new Date());
  if (finished === 'unknown')
    return jsonResponse({ message: 'There is no such run for this account.' }, 404);
  if (finished === 'closed') return jsonResponse({ message: 'This run was closed already.' }, 409);
  return jsonResponse({ stored: true });
};
