import type { ApplicationsEditor } from '@/core/hooks/useApplications';
import type { Match } from '@/core/schemas/daySchema';
import { MatchCard } from './MatchCard';

export interface MatchCardItem {
  readonly roleKey: string;
  readonly match: Match;
}

interface MatchCardsProps {
  cards: readonly MatchCardItem[];
  /** The statuses of the whole list, kept by the one island that holds it. */
  editor: ApplicationsEditor;
}

export const MatchCards = ({ cards, editor }: MatchCardsProps) => {
  const { applications, savingKeys, errors, changeStatus, changeNote } = editor;
  return cards.map(({ roleKey, match }, index) => (
    <MatchCard
      key={`${index}:${roleKey}`}
      match={match}
      application={applications[roleKey]}
      isSaving={savingKeys.has(roleKey)}
      errorMessage={errors[roleKey] ?? ''}
      onStatusChange={(status) => void changeStatus(roleKey, status)}
      onNoteSave={(note) => changeNote(roleKey, note)}
    />
  ));
};
