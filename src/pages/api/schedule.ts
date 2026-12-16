import type { APIRoute } from 'astro';
import { jsonResponse, readJsonBody } from '@/core/api/http';
import { MAX_SCHEDULE_REQUEST_LENGTH } from '@/core/constants/limits';
import { toRunStatus } from '@/core/domain/scriptRun';
import { scheduleChangeSchema } from '@/core/schemas/runSchema';
import { isPidAlive } from '@/core/script/commands';
import { saveSchedule } from '@/core/script/schedule';
import { readRunsFile } from '@/core/store/runsFile';

export const POST: APIRoute = async ({ request }) => {
  const parsedChange = scheduleChangeSchema.safeParse(await readJsonBody(request, MAX_SCHEDULE_REQUEST_LENGTH));
  if (!parsedChange.success) return jsonResponse({ message: 'The body is not a schedule change.' }, 400);

  // Replacing the job makes launchd end a run it started, so the schedule waits for a run that is going on.
  const runs = toRunStatus(readRunsFile(), { now: new Date(), isAlive: isPidAlive });
  if (runs.state === 'running') {
    return jsonResponse({ message: 'A run is in progress. Wait until it has finished, then change the schedule.' }, 409);
  }

  try {
    return jsonResponse(await saveSchedule(parsedChange.data));
  } catch {
    return new Response(null, { status: 500 });
  }
};
