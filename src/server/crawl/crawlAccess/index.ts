import { crawlToken } from '@/server/crawl/crawlToken';
import { bearsToken } from '@/server/crawl/bearerToken';
import { jsonResponse } from '@/server/http';

/**
 * The answer that refuses a crawl request the dashboard must not take: it has no token to check (503), or the request
 * carries a wrong one (401). Null when the request may go on.
 */
export const refuseCrawl = (request: Request): Response | null => {
  const token = crawlToken();
  if (token === undefined || token === '') {
    return jsonResponse(
      {
        message:
          'The dashboard has no crawl token, so it cannot take a run. Set CRAWL_TOKEN in .env.',
      },
      503,
    );
  }
  return bearsToken(request.headers.get('authorization'), token)
    ? null
    : jsonResponse({ message: 'The crawl token is missing or wrong.' }, 401);
};
