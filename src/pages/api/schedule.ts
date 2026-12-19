import type { APIRoute } from 'astro';
import { jsonResponse, readJsonBody } from '@/server/http';
import { MAX_SCHEDULE_REQUEST_LENGTH } from '@/core/constants/limits';
import { scheduleChangeSchema } from '@/core/schemas/runSchema';
import { appDatabase } from '@/server/appDatabase';
import { saveSchedule } from '@/server/db/schedules';
import { currentUserId } from '@/server/db/users';

/** Switches the daily crawl on or off, or moves it to another time. */
export const POST: APIRoute = async ({ request }) => {
  const parsedChange = scheduleChangeSchema.safeParse(
    await readJsonBody(request, MAX_SCHEDULE_REQUEST_LENGTH),
  );
  if (!parsedChange.success)
    return jsonResponse({ message: 'The body is not a schedule change.' }, 400);

  const { isEnabled, time, timeZone } = await saveSchedule(
    appDatabase(),
    currentUserId(),
    parsedChange.data,
  );
  return jsonResponse({ isEnabled, time, timeZone });
};
