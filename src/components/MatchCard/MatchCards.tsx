import type { RoleStatusesEditor } from '@/core/hooks/useRoleStatuses';
import type { Match } from '@/core/schemas/daySchema';
import { MatchCard } from './MatchCard';

export interface MatchCardItem {
  readonly roleKey: string;
  readonly match: Match;
}

interface MatchCardsProps {
  cards: readonly MatchCardItem[];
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
