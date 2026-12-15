import type { Status } from './applicationStatuses';

/** A role that has sat this many days in one waiting status is flagged. */
export const FOLLOW_UP_AFTER_DAYS = 7;

export const WAITING_STATUSES: readonly Status[] = ['saved', 'applied', 'reply', 'interview'];
