import { useRef } from 'react';
import { Card } from '@/components/Card/Card';
import { MatchCards } from '@/components/MatchCard/MatchCards';
import { ROUTES } from '@/core/constants/routes';
import type { Status } from '@/core/constants/statuses';
import { awaitingReview, reviewNote, type ReviewCard } from '@/core/domain/reviewQueue';
import { useFollowedFocus } from '@/core/hooks/useFollowedFocus';
import { useRoleStatuses } from '@/core/hooks/useRoleStatuses';
import type { RoleStatuses } from '@/core/schemas/roleStatus';
import { useAppStore } from '@/core/state';
import { ROLES_SHOWN_TO_REVIEW } from '@/features/dashboard/constants';
import { statusSavedNotice } from '@/features/dashboard/utils/statusSavedNotice';

interface ToReviewCardProps {
  cards: readonly ReviewCard[];
  roleStatuses: RoleStatuses;
}

export const ToReviewCard = ({ cards, roleStatuses }: ToReviewCardProps) => {
  const editor = useRoleStatuses(roleStatuses);
  const showNotice = useAppStore((state) => state.showNotice);
  const dismissNotice = useAppStore((state) => state.dismissNotice);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const followingEditor = useFollowedFocus(editor, { boardRef: listRef, fallbackRef: headingRef });

  const awaiting = awaitingReview(cards, editor.roleStatuses);
  const shown = awaiting.slice(0, ROLES_SHOWN_TO_REVIEW);
  const hasJudgedAll = cards.length > 0 && awaiting.length === 0;

  const undo = (key: string): void => {
    dismissNotice();
    void editor.changeStatus(key, null);
  };

  const changeStatus = async (key: string, status: Status | null): Promise<boolean> => {
    const isSaved = await followingEditor.changeStatus(key, status);
    const title = cards.find(({ roleKey }) => roleKey === key)?.match.title;
    if (isSaved && status !== null && title !== undefined)
      showNotice(statusSavedNotice(title, status, () => undo(key)));
    return isSaved;
  };

  return (
    <Card
      title="To review"
      count={awaiting.length}
      note={hasJudgedAll ? 'Nothing left to review.' : reviewNote(cards, editor.roleStatuses)}
      className="to-review-card"
      headingRef={headingRef}
    >
      <div ref={listRef}>
        <MatchCards cards={shown} editor={{ ...followingEditor, changeStatus }} />
      </div>
      {awaiting.length > ROLES_SHOWN_TO_REVIEW && (
        <p className="to-review-card-more">
          <a href={ROUTES.review}>See all {awaiting.length} on Review</a>
        </p>
      )}
    </Card>
  );
};
