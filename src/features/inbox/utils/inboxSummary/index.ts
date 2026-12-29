import { PIPELINE_STATUSES } from '@/core/constants/statuses';
import { newestRoleFirst } from '@/core/domain/reportOrder';
import { isWaitingTooLong } from '@/core/domain/followUp';
import type { TrackedRole } from '@/core/domain/roles';
import type { RoleStatuses } from '@/core/schemas/roleStatus';

export interface InboxSummary {
  toReview: TrackedRole[];
  inProgress: number;
  waiting: number;
}

interface InboxInput {
  roles: readonly TrackedRole[];
  roleStatuses: RoleStatuses;
  now?: Date;
}

const statusOf = (roleStatuses: RoleStatuses, role: TrackedRole) =>
  roleStatuses[role.key]?.status ?? null;

export const summarizeInbox = ({
  roles,
  roleStatuses,
  now = new Date(),
}: InboxInput): InboxSummary => {
  const isOpen = (role: TrackedRole): boolean => {
    const status = statusOf(roleStatuses, role);
    return status !== null && PIPELINE_STATUSES.includes(status);
  };
  const isWaiting = (role: TrackedRole): boolean => {
    const roleStatus = roleStatuses[role.key];
    return roleStatus !== undefined && isWaitingTooLong(roleStatus, now);
  };
  const toReview = roles
    .filter((role) => statusOf(roleStatuses, role) === null)
    .toSorted(newestRoleFirst);
  return {
    toReview,
    inProgress: roles.filter(isOpen).length,
    waiting: roles.filter(isWaiting).length,
  };
};
