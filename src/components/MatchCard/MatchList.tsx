import { useRoleStatuses } from '@/core/hooks/useRoleStatuses';
import type { RoleStatuses } from '@/core/schemas/roleStatus';
import { MatchCards, type MatchCardItem } from './MatchCards';

interface MatchListProps {
  cards: readonly MatchCardItem[];
  roleStatuses: RoleStatuses;
}

export const MatchList = ({ cards, roleStatuses }: MatchListProps) => {
  const editor = useRoleStatuses(roleStatuses);
  return <MatchCards cards={cards} editor={editor} />;
};
