import { MatchCards } from '@/components/MatchCard/MatchCards';
import { useApplications } from '@/core/hooks/useApplications';
import type { Applications } from '@/core/schemas/applicationSchema';
import { awaitingReview, reviewNote, type ReviewCard } from '@/features/inbox/utils/reviewProgress';

interface ReviewSectionProps {
  cards: readonly ReviewCard[];
  applications: Applications;
}

/** The roles to review as one island, so the count follows each status set on the page. */
export const ReviewSection = ({ cards, applications }: ReviewSectionProps) => {
  const editor = useApplications(applications);
  return (
    <section className="card">
      <h2>
        To review<span className="count">{awaitingReview(cards, editor.applications).length}</span>
      </h2>
      <p className="section-note">{reviewNote(cards, editor.applications)}</p>
      <MatchCards cards={cards} editor={editor} />
    </section>
  );
};
