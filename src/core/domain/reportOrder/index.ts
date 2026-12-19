import type { Match } from '@/core/schemas/daySchema';
import { matchRatio } from '@/core/utils/formatRole';
import type { TrackedRole } from '@/core/domain/roles';

/** The order of the day report: CV match first, then salary, then the board name. */
export const byReportOrder = (first: Match, second: Match): number => {
  if (first.is_polish !== second.is_polish) return first.is_polish ? 1 : -1;
  const ratioDifference = (matchRatio(second) ?? 0) - (matchRatio(first) ?? 0);
  if (ratioDifference !== 0) return ratioDifference;
  const salaryDifference = (second.salary_from ?? 0) - (first.salary_from ?? 0);
  if (salaryDifference !== 0) return salaryDifference;
  return first.source.localeCompare(second.source);
};

/** The newest day first, and inside a day the order of the day report. */
export const newestRoleFirst = (first: TrackedRole, second: TrackedRole): number =>
  second.foundOn.localeCompare(first.foundOn) || byReportOrder(first.match, second.match);
