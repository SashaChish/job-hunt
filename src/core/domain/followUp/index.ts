import { getStatusLabel } from '@/core/constants/applicationStatuses';
import { FOLLOW_UP_AFTER_DAYS, WAITING_STATUSES } from '@/core/constants/followUp';
import type { Application } from '@/core/schemas/applicationSchema';
import { daysSince, formatTimeAgo } from '@/core/utils/formatDate';

/** When the current status was set. */
export const statusSince = (application: Application): string =>
  application.since ?? application.updated;

export const isWaitingTooLong = (application: Application, now = new Date()): boolean =>
  WAITING_STATUSES.includes(application.status) &&
  daysSince(statusSince(application), now) >= FOLLOW_UP_AFTER_DAYS;

/** "Applied 10 days ago" */
export const formatTimeInStatus = (application: Application, now = new Date()): string =>
  `${getStatusLabel(application.status)} ${formatTimeAgo(daysSince(statusSince(application), now))}`;
