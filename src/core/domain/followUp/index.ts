import type { Status } from '@/core/constants/statuses';
import { FOLLOW_UP_AFTER_DAYS, WAITING_STATUSES } from '@/core/constants/followUp';
import type { RoleStatus } from '@/core/schemas/roleStatus';
import { calendarDaysSince, daysSince, formatTimeAgo } from '@/core/utils/formatDate';

export type WithStatus = RoleStatus & { readonly status: Status };

export const hasStatus = (roleStatus: RoleStatus | undefined): roleStatus is WithStatus =>
  roleStatus !== undefined && roleStatus.status !== null;

export const statusSince = (roleStatus: RoleStatus): string =>
  roleStatus.since ?? roleStatus.updated;

export const isWaitingTooLong = (roleStatus: RoleStatus, now = new Date()): boolean =>
  hasStatus(roleStatus) &&
  WAITING_STATUSES.includes(roleStatus.status) &&
  daysSince(statusSince(roleStatus), now) >= FOLLOW_UP_AFTER_DAYS;

export const formatTimeInStatus = (roleStatus: WithStatus, now = new Date()): string =>
  formatTimeAgo(calendarDaysSince(statusSince(roleStatus), now));
