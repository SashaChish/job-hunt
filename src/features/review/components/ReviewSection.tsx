import { Card } from '@/components/Card/Card';
import { MatchCards } from '@/components/MatchCard/MatchCards';
import { useRoleStatuses } from '@/core/hooks/useRoleStatuses';
import type { RoleStatuses } from '@/core/schemas/roleStatus';
import { awaitingReview, reviewNote, type ReviewCard } from '@/core/domain/reviewQueue';

interface ReviewSectionProps {
  cards: readonly ReviewCard[];
  roleStatuses: RoleStatuses;
}

export const ReviewSection = ({ cards, roleStatuses }: ReviewSectionProps) => {
  const editor = useRoleStatuses(roleStatuses);
  return (
    <Card
      title="To review"
      count={awaitingReview(cards, editor.roleStatuses).length}
      note={reviewNote(cards, editor.roleStatuses)}
    >
      <MatchCards cards={cards} editor={editor} />
    </Card>
  );
};
