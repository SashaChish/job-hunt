import type { MatchCardItem } from '@/components/MatchCard/MatchCards';
import type { Applications } from '@/core/schemas/applicationSchema';

export interface ReviewCard extends MatchCardItem {
  readonly isFromLatestRun: boolean;
}

/** The cards whose role has no status yet: a role given one stays on the page until it is opened again. */
export const awaitingReview = (
  cards: readonly ReviewCard[],
  applications: Applications,
): ReviewCard[] => cards.filter(({ roleKey }) => (applications[roleKey]?.status ?? null) === null);

/** The line under the heading of the roles to review, as the statuses stand. */
export const reviewNote = (cards: readonly ReviewCard[], applications: Applications): string => {
  if (cards.length === 0) return 'Nothing to review. New matches of the next run will appear here.';
  const awaiting = awaitingReview(cards, applications);
  if (awaiting.length === 0)
    return 'Every role here has a status now. They leave the Inbox when the page is opened again.';
  const fromLatestRun = awaiting.filter(({ isFromLatestRun }) => isFromLatestRun).length;
  return fromLatestRun === awaiting.length
    ? 'New matches wait here until you set a status.'
    : `${fromLatestRun} from the latest run, ${awaiting.length - fromLatestRun} from earlier days.`;
};
