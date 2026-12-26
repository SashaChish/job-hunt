import type { APIRoute } from 'astro';
import { jsonResponse } from '@/server/http';
import { RECENT_RUNS_SHOWN } from '@/core/constants/limits';
import { toRunStatus } from '@/core/domain/scriptRun';
import { processStartedAt } from '@/server/crawl/commands';
import { appDatabase } from '@/server/appDatabase';
import { readLatestRuns } from '@/server/db/runs';
import { currentUserId } from '@/server/db/users';

export const GET: APIRoute = async () =>
  jsonResponse(
    toRunStatus(await readLatestRuns(appDatabase(), currentUserId(), RECENT_RUNS_SHOWN), {
      now: new Date(),
      processStartedAt,
    }),
  );
