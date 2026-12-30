import type { RoleStatusesEditor } from '@/core/hooks/useRoleStatuses';
import type { RoleCard } from '@/core/domain/roles';
import { MatchCard } from './MatchCard';

interface MatchCardsProps {
  cards: readonly RoleCard[];
  editor: RoleStatusesEditor;
}

export const MatchCards = ({ cards, editor }: MatchCardsProps) => {
  const { roleStatuses, savingKeys, errors, changeStatus, changeNote } = editor;
  return cards.map(({ roleKey, match }, index) => (
    <MatchCard
      key={`${index}:${roleKey}`}
      match={match}
      roleStatus={roleStatuses[roleKey]}
      isSaving={savingKeys.has(roleKey)}
      errorMessage={errors[roleKey] ?? ''}
      onStatusChange={(status) => void changeStatus(roleKey, status)}
      onNoteSave={(note) => changeNote(roleKey, note)}
    />
  ));
};
