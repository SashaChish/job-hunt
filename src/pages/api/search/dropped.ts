import type { APIRoute } from 'astro';
import { jsonResponse } from '@/server/http';
import { SEARCH_QUERY_PARAMETER } from '@/core/constants/routes';
import { appDatabase } from '@/server/appDatabase';
import { searchRejections } from '@/server/db/days';
import { currentUserId } from '@/server/db/users';

export const GET: APIRoute = async ({ url }) =>
  jsonResponse(
    await searchRejections(
      appDatabase(),
      currentUserId(),
      url.searchParams.get(SEARCH_QUERY_PARAMETER) ?? '',
    ),
  );
