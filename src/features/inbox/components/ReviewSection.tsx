import { MatchCards } from '@/components/MatchCard/MatchCards';
import { useRoleStatuses } from '@/core/hooks/useRoleStatuses';
import type { RoleStatuses } from '@/core/schemas/roleStatus';
import { awaitingReview, reviewNote, type ReviewCard } from '@/features/inbox/utils/reviewProgress';

interface ReviewSectionProps {
  cards: readonly ReviewCard[];
  roleStatuses: RoleStatuses;
}

export const ReviewSection = ({ cards, roleStatuses }: ReviewSectionProps) => {
  const editor = useRoleStatuses(roleStatuses);
  return (
    <section className="card">
      <h2>
        To review<span className="count">{awaitingReview(cards, editor.roleStatuses).length}</span>
      </h2>
      <p className="section-note">{reviewNote(cards, editor.roleStatuses)}</p>
      <MatchCards cards={cards} editor={editor} />
    </section>
  );
};
