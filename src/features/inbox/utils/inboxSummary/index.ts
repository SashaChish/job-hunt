import { PIPELINE_STATUSES } from '@/core/constants/applicationStatuses';
import { newestRoleFirst } from '@/core/domain/reportOrder';
import { isWaitingTooLong } from '@/core/domain/followUp';
import type { TrackedRole } from '@/core/domain/roles';
import type { Applications } from '@/core/schemas/applicationSchema';

export interface InboxSummary {
  /** Roles without a status, newest first: the inbox. */
  toReview: TrackedRole[];
  inProgress: number;
  /** Open roles that have waited in one status for too long. */
  waiting: number;
}

interface InboxInput {
  roles: readonly TrackedRole[];
  applications: Applications;
  now?: Date;
}

const statusOf = (applications: Applications, role: TrackedRole) =>
  applications[role.key]?.status ?? null;

export const summarizeInbox = ({
  roles,
  applications,
  now = new Date(),
}: InboxInput): InboxSummary => {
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
    inProgress: roles.filter(isOpen).length,
    waiting: roles.filter(isWaiting).length,
  };
};
