import type { Rejected } from '@/core/schemas/daySchema';

export interface RejectionGroup {
  name: string;
  roles: Rejected[];
}

const DATE_IN_REASON = /\b\d{1,2} [A-Z][a-z]{2} \d{4}\b/g;
const TITLE_STAGE = 'title';

/** Reasons such as "posted 8 Dec 2026 (more than 10 days ago)" share one group; the date is replaced by an ellipsis. */
export const rejectionGroupName = (reason: string): string => reason.replace(DATE_IN_REASON, '…');

/**
 * Filtered-out roles grouped by reason, the largest group first. A role whose title named no looked-for role was never
 * a candidate: its group comes last, because it is the largest and says the least.
 */
export const groupRejections = (roles: readonly Rejected[]): RejectionGroup[] => {
  const groups = new Map<string, { roles: Rejected[]; isByTitle: boolean }>();
  for (const role of roles) {
    const name = rejectionGroupName(role.reason);
    const group = groups.get(name) ?? { roles: [], isByTitle: role.stage === TITLE_STAGE };
    group.roles.push(role);
    groups.set(name, group);
  }
  return [...groups]
    .map(([name, { roles: groupRoles, isByTitle }]) => ({ name, roles: groupRoles, isByTitle }))
    .toSorted(
      (first, second) =>
        Number(first.isByTitle) - Number(second.isByTitle) ||
        second.roles.length - first.roles.length ||
        first.name.localeCompare(second.name),
    )
    .map(({ isByTitle: _isByTitle, ...group }) => group);
};
