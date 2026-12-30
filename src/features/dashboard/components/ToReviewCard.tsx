import { useEffect, useRef } from 'react';
import { MatchCards } from '@/components/MatchCard/MatchCards';
import { ROUTES } from '@/core/constants/routes';
import { getStatusLabel, type Status } from '@/core/constants/statuses';
import { awaitingReview, reviewNote, type ReviewCard } from '@/core/domain/reviewQueue';
import { useRoleStatuses } from '@/core/hooks/useRoleStatuses';
import type { RoleStatuses } from '@/core/schemas/roleStatus';
import { useAppStore } from '@/core/state';
import { ROLES_SHOWN_TO_REVIEW } from '@/features/dashboard/constants';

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
  const focusIndexAfterLeave = useRef<number | null>(null);

  const awaiting = awaitingReview(cards, editor.roleStatuses);
  const shown = awaiting.slice(0, ROLES_SHOWN_TO_REVIEW);
  const hasJudgedAll = cards.length > 0 && awaiting.length === 0;

  useEffect(() => {
    const index = focusIndexAfterLeave.current;
    if (index === null) return;
    focusIndexAfterLeave.current = null;
    const selects = listRef.current?.querySelectorAll('select') ?? [];
    (selects[Math.min(index, selects.length - 1)] ?? headingRef.current)?.focus();
  });

  const undo = (key: string): void => {
    dismissNotice();
    void editor.changeStatus(key, null);
  };

  const changeStatus = async (key: string, status: Status | null): Promise<boolean> => {
    if (status !== null)
      focusIndexAfterLeave.current = shown.findIndex(({ roleKey }) => roleKey === key);
    const isSaved = await editor.changeStatus(key, status);
    const title = cards.find(({ roleKey }) => roleKey === key)?.match.title;
    if (isSaved && status !== null && title !== undefined)
      showNotice({
        kind: 'success',
        title: 'Status saved',
        text: `${title}: ${getStatusLabel(status)}.`,
        action: { label: 'Undo', onSelect: () => undo(key) },
      });
    return isSaved;
  };

  return (
    <section className="card to-review-card">
      <h2 ref={headingRef} tabIndex={-1}>
        To review<span className="count">{awaiting.length}</span>
      </h2>
      <p className="section-note">
        {hasJudgedAll ? 'Nothing left to review.' : reviewNote(cards, editor.roleStatuses)}
      </p>
      <div ref={listRef}>
        <MatchCards cards={shown} editor={{ ...editor, changeStatus }} />
      </div>
      {awaiting.length > ROLES_SHOWN_TO_REVIEW && (
        <p className="to-review-card-more">
          <a href={ROUTES.review}>See all {awaiting.length} on Review</a>
        </p>
      )}
    </section>
  );
};
