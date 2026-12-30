import { PIPELINE_STATUSES } from '@/core/constants/statuses';
import { newestRoleFirst } from '@/core/domain/reportOrder';
import { hasStatus, isWaitingTooLong, statusSince, type WithStatus } from '@/core/domain/followUp';
import type { TrackedRole } from '@/core/domain/roles';
import type { RoleStatuses } from '@/core/schemas/roleStatus';

export interface InProgressRole {
  readonly role: TrackedRole;
  readonly roleStatus: WithStatus;
  readonly isOverdue: boolean;
}

export interface RoleSummary {
  toReview: TrackedRole[];
  inProgress: InProgressRole[];
}

interface RoleSummaryInput {
  roles: readonly TrackedRole[];
  roleStatuses: RoleStatuses;
  now?: Date;
}

const longestInStatusFirst = (first: InProgressRole, second: InProgressRole): number =>
  statusSince(first.roleStatus).localeCompare(statusSince(second.roleStatus));

export const summarizeRoles = ({
  roles,
  roleStatuses,
  now = new Date(),
}: RoleSummaryInput): RoleSummary => {
  const toReview = roles
    .filter((role) => (roleStatuses[role.key]?.status ?? null) === null)
    .toSorted(newestRoleFirst);
  const inProgress = roles
    .flatMap((role): InProgressRole[] => {
      const roleStatus = roleStatuses[role.key];
      return hasStatus(roleStatus) && PIPELINE_STATUSES.includes(roleStatus.status)
        ? [{ role, roleStatus, isOverdue: isWaitingTooLong(roleStatus, now) }]
        : [];
    })
    .toSorted(longestInStatusFirst);
  return { toReview, inProgress };
};
