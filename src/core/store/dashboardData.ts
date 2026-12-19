import type { Applications } from '@/core/schemas/applicationSchema';
import type { Day } from '@/core/schemas/daySchema';
import { collectRoles, type TrackedRole } from '@/core/domain/roles';
import { readApplications } from './applications';
import type { Queryable } from './database';
import { loadDays } from './days';

export interface UnreadableDay {
  date: string;
  problem: string;
}

export interface DashboardData {
  /** Days with a readable report, newest first. */
  days: Day[];
  /** Every listed role once, newest first. */
  roles: TrackedRole[];
  applications: Applications;
  /** Null unless the stored statuses are not in the expected shape. */
  applicationsProblem: string | null;
  unreadableDays: UnreadableDay[];
}

/** Everything the pages are built from, read from the database on each call. */
export const loadDashboardData = async (db: Queryable, userId: string): Promise<DashboardData> => {
  const [tracked, { applications, problem }] = await Promise.all([
    loadDays(db, userId),
    readApplications(db, userId),
  ]);
  const days = tracked.flatMap(({ day }) => (day ? [day] : []));
  return {
    days,
    roles: collectRoles(days),
    applications,
    applicationsProblem: problem,
    unreadableDays: tracked.flatMap(({ date, day, problem: dayProblem }) =>
      day ? [] : [{ date, problem: dayProblem ?? '' }],
    ),
  };
};
