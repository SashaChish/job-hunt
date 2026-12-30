import { dueMoment } from '@/core/domain/scheduleRule';
import type { ScheduleState } from '@/core/schemas/runSchema';

export const describeNextRun = (
  { time, timeZone }: Pick<ScheduleState, 'time' | 'timeZone'>,
  now: Date,
): string => `${now < dueMoment(now, time, timeZone) ? 'today' : 'tomorrow'} at ${time}`;
