import { useState } from 'react';
import type { BoardName } from '@/core/constants/boards';
import { saveRuleSection } from '@/core/requests/saveRuleSection';
import { BOARD_SWITCH_SECTION } from '@/core/schemas/boards';
import { toStringList } from '@/core/utils/fieldValues';
import { useSaveRequest } from '@/features/settings/hooks/useSaveRequest';

export interface BoardSwitches {
  disabledBoards: readonly string[];
  /** Every switch is off then, so that two changes cannot cross. */
  isSaving: boolean;
  errorMessage: string;
  switchBoard: (name: BoardName, isOn: boolean) => Promise<void>;
}

export const useBoardSwitches = (initialDisabledBoards: readonly string[]): BoardSwitches => {
  const [disabledBoards, setDisabledBoards] = useState<readonly string[]>(initialDisabledBoards);
  const { isSaving, errorMessage, save } = useSaveRequest();

  const switchBoard = async (name: BoardName, isOn: boolean): Promise<void> => {
    const next = isOn
      ? disabledBoards.filter((board) => board !== name)
      : [...disabledBoards, name];
    setDisabledBoards(next);
    const outcome = await save(() =>
      saveRuleSection({
        section: BOARD_SWITCH_SECTION.id,
        values: { disabled_boards: next },
        expected: { disabled_boards: disabledBoards },
      }),
    );
    setDisabledBoards(
      outcome.isSaved ? toStringList(outcome.value.values['disabled_boards']) : disabledBoards,
    );
  };

  return { disabledBoards, isSaving, errorMessage, switchBoard };
};
