import { PIPELINE_STATUSES } from '@/core/constants/applicationStatuses';
import { newestRoleFirst } from '@/core/domain/reportOrder';
import { isWaitingTooLong } from '@/core/domain/followUp';
import type { TrackedRole } from '@/core/domain/roles';
import type { Applications } from '@/core/schemas/applicationSchema';

export interface TodaySummary {
  /** Roles without a status, newest first: the inbox. */
  toReview: TrackedRole[];
  /** How many of those came from the latest run. */
  fromLatestRun: number;
  inProgress: number;
  /** Open roles that have waited in one status for too long. */
  waiting: number;
}

interface TodayInput {
  roles: readonly TrackedRole[];
  applications: Applications;
  latestDate: string | undefined;
  now?: Date;
}

const statusOf = (applications: Applications, role: TrackedRole) =>
  applications[role.key]?.status ?? null;

export const summarizeToday = ({
  roles,
  applications,
  latestDate,
  now = new Date(),
}: TodayInput): TodaySummary => {
  const isOpen = (role: TrackedRole): boolean => {
    const status = statusOf(applications, role);
    return status !== null && PIPELINE_STATUSES.includes(status);
  };
  const isWaiting = (role: TrackedRole): boolean => {
    const application = applications[role.key];
    return application !== undefined && isWaitingTooLong(application, now);
  };
  const toReview = roles
    .filter((role) => statusOf(applications, role) === null)
    .toSorted(newestRoleFirst);
  return {
    toReview,
    fromLatestRun: toReview.filter((role) => role.foundOn === latestDate).length,
    inProgress: roles.filter(isOpen).length,
    waiting: roles.filter(isWaiting).length,
  };
};
