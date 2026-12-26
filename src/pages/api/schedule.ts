import type { APIRoute } from 'astro';
import { jsonResponse, readJsonBody } from '@/server/http';
import { describeIssue } from '@/core/utils/errors';
import { MAX_SCHEDULE_REQUEST_LENGTH } from '@/core/constants/limits';
import { scheduleChangeSchema } from '@/core/schemas/runSchema';
import { appDatabase } from '@/server/appDatabase';
import { saveSchedule, toScheduleState } from '@/server/db/schedules';
import { currentUserId } from '@/server/db/users';

/** Switches the daily crawl on or off, or moves it to another time. */
export const POST: APIRoute = async ({ request }) => {
  const parsedChange = scheduleChangeSchema.safeParse(
    await readJsonBody(request, MAX_SCHEDULE_REQUEST_LENGTH),
  );
  if (!parsedChange.success)
    return jsonResponse(
      { message: `The schedule was not saved: ${describeIssue(parsedChange.error)}` },
      400,
    );

  const stored = await saveSchedule(appDatabase(), currentUserId(), parsedChange.data, new Date());
  return jsonResponse(toScheduleState(stored));
};
