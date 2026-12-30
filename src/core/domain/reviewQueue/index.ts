import type { TrackedRole } from '@/core/domain/roles';
import type { Match } from '@/core/schemas/daySchema';
import type { RoleStatuses } from '@/core/schemas/roleStatus';

export interface ReviewCard {
  readonly roleKey: string;
  readonly match: Match;
  readonly isFromLatestRun: boolean;
}

interface ReviewQueue {
  cards: ReviewCard[];
  roleStatuses: RoleStatuses;
}

interface ReviewQueueInput {
  toReview: readonly TrackedRole[];
  latestDate: string | undefined;
  roleStatuses: RoleStatuses;
}

export const toReviewQueue = ({
  toReview,
  latestDate,
  roleStatuses,
}: ReviewQueueInput): ReviewQueue => {
  const cards = toReview.map(({ key, match, foundOn }) => ({
    roleKey: key,
    match,
    isFromLatestRun: foundOn === latestDate,
  }));
  return {
    cards,
    roleStatuses: Object.fromEntries(
      cards.flatMap(({ roleKey }) => {
        const roleStatus = roleStatuses[roleKey];
        return roleStatus === undefined ? [] : [[roleKey, roleStatus]];
      }),
    ),
  };
};

export const awaitingReview = (
  cards: readonly ReviewCard[],
  roleStatuses: RoleStatuses,
): ReviewCard[] => cards.filter(({ roleKey }) => (roleStatuses[roleKey]?.status ?? null) === null);

export const reviewNote = (cards: readonly ReviewCard[], roleStatuses: RoleStatuses): string => {
  if (cards.length === 0) return 'Nothing to review. New matches of the next run will appear here.';
  const awaiting = awaitingReview(cards, roleStatuses);
  if (awaiting.length === 0)
    return 'Every role here has a status now. They leave Review when the page is opened again.';
  const fromLatestRun = awaiting.filter(({ isFromLatestRun }) => isFromLatestRun).length;
  return fromLatestRun === awaiting.length
    ? 'New matches wait here until you set a status.'
    : `${fromLatestRun} from the latest run, ${awaiting.length - fromLatestRun} from earlier days.`;
};
