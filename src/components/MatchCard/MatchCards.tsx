import type { RoleStatusesEditor } from '@/core/hooks/useRoleStatuses';
import type { RoleCard } from '@/core/domain/roles';
import { roleEditorView } from '@/core/domain/roleStatusEntry';
import { MatchCard } from './MatchCard';

interface MatchCardsProps {
  cards: readonly RoleCard[];
  editor: RoleStatusesEditor;
}

export const MatchCards = ({ cards, editor }: MatchCardsProps) =>
  cards.map(({ roleKey, match }, index) => (
    <MatchCard
      key={`${index}:${roleKey}`}
      roleKey={roleKey}
      match={match}
      {...roleEditorView(editor, roleKey)}
      onStatusChange={(status) => void editor.changeStatus(roleKey, status)}
      onNoteSave={(note) => editor.changeNote(roleKey, note)}
    />
  ));
