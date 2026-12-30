import { byReportOrder } from '@/core/domain/reportOrder';
import { roleKey } from '@/core/domain/roleKey';
import { pickRoleStatuses, type RoleCard } from '@/core/domain/roles';
import type { Day, Match } from '@/core/schemas/daySchema';
import type { RoleStatuses } from '@/core/schemas/roleStatus';

export interface DayMatchCards {
  readonly stated: readonly RoleCard[];
  readonly unstated: readonly RoleCard[];
  readonly roleStatuses: RoleStatuses;
}

const toCard = (match: Match): RoleCard => ({ roleKey: roleKey(match.identity), match });

export const dayMatchCards = (day: Day, roleStatuses: RoleStatuses): DayMatchCards => {
  const cards = day.matches.toSorted(byReportOrder).map(toCard);
  return {
    stated: cards.filter(({ match }) => match.salary_from !== null),
    unstated: cards.filter(({ match }) => match.salary_from === null),
    roleStatuses: pickRoleStatuses(
      roleStatuses,
      cards.map(({ roleKey: key }) => key),
    ),
  };
};
