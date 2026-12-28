import type { CareerCompany } from '@/core/schemas/careerCompanies';
import { calendarDaysSince, formatTimeAgo } from '@/core/utils/formatDate';

export const roleCounts = ({ openRoles, fittingRoles, goneAt }: CareerCompany): string | null =>
  openRoles === null || fittingRoles === null || goneAt !== null
    ? null
    : `${openRoles} open · ${fittingRoles} fit the role`;

export const checkedWhen = ({ checkedAt }: CareerCompany, now = new Date()): string =>
  checkedAt === null
    ? 'Not checked yet'
    : `Checked ${formatTimeAgo(calendarDaysSince(checkedAt, now))}`;

export const foundWhere = ({ foundVia }: CareerCompany): string | null =>
  foundVia === null ? null : `Seen on ${foundVia}`;
