import { dataNotices } from '@/core/domain/dataNotices';
import { collectRoles, type TrackedRole } from '@/core/domain/roles';
import type { DayHead } from '@/core/schemas/daySchema';
import type { RoleStatuses } from '@/core/schemas/roleStatus';
import type { Queryable } from '@/server/db/database';
import { loadDayHeads } from '@/server/db/days';
import { readRoleStatuses } from '@/server/db/roleStatuses';

export interface TrackedRoles {
  days: DayHead[];
  roles: TrackedRole[];
  roleStatuses: RoleStatuses;
  notices: string[];
}

export const loadTrackedRoles = async (db: Queryable, userId: string): Promise<TrackedRoles> => {
  const [{ days, dayProblems }, { roleStatuses, unreadableKeys, problem: roleStatusesProblem }] =
    await Promise.all([loadDayHeads(db, userId), readRoleStatuses(db, userId)]);
  return {
    days,
    roles: collectRoles(days).filter(({ key }) => !unreadableKeys.includes(key)),
    roleStatuses,
    notices: dataNotices({ dayProblems, roleStatusesProblem }),
  };
};
