import type { MatchCardItem } from '@/components/MatchCard/MatchCards';
import type { RoleStatuses } from '@/core/schemas/roleStatus';

export interface ReviewCard extends MatchCardItem {
  readonly isFromLatestRun: boolean;
}

export const awaitingReview = (
  cards: readonly ReviewCard[],
  roleStatuses: RoleStatuses,
): ReviewCard[] => cards.filter(({ roleKey }) => (roleStatuses[roleKey]?.status ?? null) === null);

export const reviewNote = (cards: readonly ReviewCard[], roleStatuses: RoleStatuses): string => {
  if (cards.length === 0) return 'Nothing to review. New matches of the next run will appear here.';
  const awaiting = awaitingReview(cards, roleStatuses);
  if (awaiting.length === 0)
    return 'Every role here has a status now. They leave the Inbox when the page is opened again.';
  const fromLatestRun = awaiting.filter(({ isFromLatestRun }) => isFromLatestRun).length;
  return fromLatestRun === awaiting.length
    ? 'New matches wait here until you set a status.'
    : `${fromLatestRun} from the latest run, ${awaiting.length - fromLatestRun} from earlier days.`;
};
