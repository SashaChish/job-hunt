import type { APIRoute } from 'astro';
import { refuseCrawl } from '@/server/crawl/crawlAccess';
import { jsonResponse, readJsonBody } from '@/server/http';
import { MAX_CRAWL_REQUEST_LENGTH } from '@/core/constants/limits';
import { crawlStartRequestSchema } from '@/core/schemas/crawlSchema';
import { isPidAlive } from '@/server/crawl/commands';
import { appDatabase } from '@/server/appDatabase';
import { startCrawl } from '@/server/db/crawls';
import { currentUserId } from '@/server/db/users';

/** Opens the record of a run and says what the script needs: the rules, the memory and the last exchange rates. */
export const POST: APIRoute = async ({ request }) => {
  const refused = refuseCrawl(request);
  if (refused !== null) return refused;

  const parsed = crawlStartRequestSchema.safeParse(
    await readJsonBody(request, MAX_CRAWL_REQUEST_LENGTH),
  );
  if (!parsed.success)
    return jsonResponse({ message: 'The body does not say how a crawl starts.' }, 400);

  const started = await startCrawl(appDatabase(), currentUserId(), parsed.data, {
    now: new Date(),
    isAlive: isPidAlive,
  });
  if (started.kind === 'conflict')
    return jsonResponse({ message: 'A crawl of this account is still going on.' }, 409);
  return jsonResponse(started.crawl);
};
