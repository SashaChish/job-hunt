import { postForData } from '@/core/requests/request';
import { ROUTES } from '@/core/constants/routes';
import {
  scheduleStateSchema,
  type ScheduleChange,
  type ScheduleState,
} from '@/core/schemas/runSchema';

export const saveSchedule = (change: ScheduleChange): Promise<ScheduleState> =>
  postForData({
    route: ROUTES.saveSchedule,
    body: change,
    schema: scheduleStateSchema,
    refusedStatuses: [400, 503],
    failedMessage: 'The schedule was not saved.',
    unreadableMessage: 'The schedule was saved, but the server answer could not be read.',
  });
