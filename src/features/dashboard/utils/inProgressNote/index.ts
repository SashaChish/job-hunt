import { FOLLOW_UP_AFTER_DAYS } from '@/core/constants/followUp';
import type { InProgressRole } from '@/core/domain/roleSummary';
import { countOf } from '@/core/utils/plural';

export const inProgressNote = (inProgress: readonly InProgressRole[]): string => {
  if (inProgress.length === 0)
    return 'Nothing in progress yet. A role you save or apply to is followed here.';
  const overdue = inProgress.filter(({ isOverdue }) => isOverdue).length;
  if (overdue === 0) return `None has waited ${FOLLOW_UP_AFTER_DAYS} days or more in its status.`;
  return `${countOf(overdue, 'has', 'have')} waited ${FOLLOW_UP_AFTER_DAYS} days or more: time to follow up.`;
};
