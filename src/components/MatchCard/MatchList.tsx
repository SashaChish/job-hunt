import { useRoleStatuses } from '@/core/hooks/useRoleStatuses';
import type { RoleStatuses } from '@/core/schemas/roleStatus';
import type { RoleCard } from '@/core/domain/roles';
import { MatchCards } from './MatchCards';

interface MatchListProps {
  cards: readonly RoleCard[];
  roleStatuses: RoleStatuses;
}

export const MatchList = ({ cards, roleStatuses }: MatchListProps) => {
  const editor = useRoleStatuses(roleStatuses);
  return <MatchCards cards={cards} editor={editor} />;
};
