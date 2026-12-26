import { isSuccessful, postJson, readMessage } from '@/core/requests/request';
import { ROUTES } from '@/core/constants/routes';
import {
  scheduleStateSchema,
  type ScheduleChange,
  type ScheduleState,
} from '@/core/schemas/runSchema';

const NOT_SAVED_MESSAGE = 'The schedule was not saved.';

/** Sends the schedule and returns it as it is stored; throws an Error that says why when it was not saved. */
export const saveSchedule = async (change: ScheduleChange): Promise<ScheduleState> => {
  const response = await postJson(ROUTES.saveSchedule, change);
  if (!isSuccessful(response)) throw new Error(readMessage(response) ?? NOT_SAVED_MESSAGE);

  const state = scheduleStateSchema.safeParse(response.data);
  if (!state.success)
    throw new Error('The schedule was saved, but the server answer could not be read.');
  return state.data;
};
