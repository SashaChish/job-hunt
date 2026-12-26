import { getStatusLabel, type Status } from '@/core/constants/applicationStatuses';
import { FOLLOW_UP_AFTER_DAYS, WAITING_STATUSES } from '@/core/constants/followUp';
import type { Application } from '@/core/schemas/applicationSchema';
import { calendarDaysSince, daysSince, formatTimeAgo } from '@/core/utils/formatDate';

/** An entry that holds a status, not only a note. */
export type StatusEntry = Application & { readonly status: Status };

export const hasStatus = (application: Application | undefined): application is StatusEntry =>
  application !== undefined && application.status !== null;

/** When the current status was set. */
export const statusSince = (application: Application): string =>
  application.since ?? application.updated;

export const isWaitingTooLong = (application: Application, now = new Date()): boolean =>
  hasStatus(application) &&
  WAITING_STATUSES.includes(application.status) &&
  daysSince(statusSince(application), now) >= FOLLOW_UP_AFTER_DAYS;

/** "Applied 10 days ago" */
export const formatTimeInStatus = (application: StatusEntry, now = new Date()): string =>
  `${getStatusLabel(application.status)} ${formatTimeAgo(calendarDaysSince(statusSince(application), now))}`;
