import { useApplications } from '@/core/hooks/useApplications';
import type { Applications } from '@/core/schemas/applicationSchema';
import { MatchCards, type MatchCardItem } from './MatchCards';

interface MatchListProps {
  cards: readonly MatchCardItem[];
  applications: Applications;
}

/** A list of listed roles as one island, so a day of hundreds of roles hydrates once. */
export const MatchList = ({ cards, applications }: MatchListProps) => {
  const editor = useApplications(applications);
  return <MatchCards cards={cards} editor={editor} />;
};
