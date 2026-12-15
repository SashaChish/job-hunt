import type { Day } from '@/core/schemas/daySchema';
import type { Applications } from '@/core/schemas/applicationSchema';
import { collectRoles, type TrackedRole } from '@/core/domain/roles';
import { readApplicationsFile } from './applications';
import { loadTrackedDays } from './dayFiles';

export interface UnreadableDay {
  date: string;
  problem: string;
}

export interface DashboardData {
  /** Days with a readable day file, newest first. */
  days: Day[];
  /** Every listed role once, newest first. */
  roles: TrackedRole[];
  applications: Applications;
  /** Null unless data/applications.json exists and cannot be read. */
  applicationsProblem: string | null;
  unreadableDays: UnreadableDay[];
}

/** Everything the pages are built from, read from disk on each call. */
export const loadDashboardData = (): DashboardData => {
  const tracked = loadTrackedDays();
  const days = tracked.flatMap(({ day }) => (day ? [day] : []));
  const { applications, problem } = readApplicationsFile();
  return {
    days,
    roles: collectRoles(days),
    applications,
    applicationsProblem: problem,
    unreadableDays: tracked.flatMap(({ date, day, problem: dayProblem }) => (day ? [] : [{ date, problem: dayProblem ?? '' }])),
  };
};
