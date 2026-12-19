import type { APIRoute } from 'astro';
import { jsonResponse } from '@/core/api/http';
import { RECENT_RUNS_SHOWN } from '@/core/constants/limits';
import { toRunStatus } from '@/core/domain/scriptRun';
import { isPidAlive } from '@/core/script/commands';
import { appDatabase } from '@/core/store/appDatabase';
import { readLatestRuns } from '@/core/store/runs';
import { currentUserId } from '@/core/store/users';

export const GET: APIRoute = async () =>
  jsonResponse(
    toRunStatus(await readLatestRuns(appDatabase(), currentUserId(), RECENT_RUNS_SHOWN), {
      now: new Date(),
      isAlive: isPidAlive,
    }),
  );
