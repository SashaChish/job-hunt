import type { APIRoute } from 'astro';
import { jsonResponse, readJsonBody } from '@/core/api/http';
import { MAX_SCHEDULE_REQUEST_LENGTH } from '@/core/constants/limits';
import { scheduleChangeSchema } from '@/core/schemas/runSchema';
import { appDatabase } from '@/core/store/appDatabase';
import { saveSchedule } from '@/core/store/schedules';
import { currentUserId } from '@/core/store/users';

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
