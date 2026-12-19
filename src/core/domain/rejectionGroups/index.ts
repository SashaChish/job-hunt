import type { Rejected } from '@/core/schemas/daySchema';

export interface RejectionGroup {
  name: string;
  roles: Rejected[];
}

const DATE_IN_REASON = /\b\d{1,2} [A-Z][a-z]{2} \d{4}\b/g;

/** Reasons such as "posted 8 Dec 2026 (more than 10 days ago)" share one group; the date is replaced by an ellipsis. */
export const rejectionGroupName = (reason: string): string => reason.replace(DATE_IN_REASON, '…');

/** Filtered-out roles grouped by reason, the largest group first. */
export const groupRejections = (roles: readonly Rejected[]): RejectionGroup[] => {
  const groups = new Map<string, Rejected[]>();
  for (const role of roles) {
    const name = rejectionGroupName(role.reason);
    const group = groups.get(name) ?? [];
    group.push(role);
    groups.set(name, group);
  }
  return [...groups]
    .map(([name, groupRoles]) => ({ name, roles: groupRoles }))
    .toSorted(
      (first, second) =>
        second.roles.length - first.roles.length || first.name.localeCompare(second.name),
    );
};
