import { useState } from 'react';
import type { BoardName } from '@/core/constants/boards';
import { saveRuleSection } from '@/core/requests/saveRuleSection';
import { BOARD_SWITCH_SECTION } from '@/core/schemas/boards';
import { describeError } from '@/core/utils/errors';
import { useAppStore } from '@/core/state';
import { toStringList } from '@/core/utils/fieldValues';

export interface BoardSwitches {
  /** The boards that are switched off, as the list shows them. A change is shown before the server answers. */
  disabledBoards: readonly string[];
  /** True while a change is being saved. Every switch is off then, so that two changes cannot cross. */
  isSaving: boolean;
  errorMessage: string;
  switchBoard: (name: BoardName, isOn: boolean) => Promise<void>;
}

/** The switches of the board list. Each change is saved at once, shown before the server answers and taken back when it fails. */
export const useBoardSwitches = (initialDisabledBoards: readonly string[]): BoardSwitches => {
  const [disabledBoards, setDisabledBoards] = useState<readonly string[]>(initialDisabledBoards);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const dismissNotice = useAppStore((state) => state.dismissNotice);

  const switchBoard = async (name: BoardName, isOn: boolean): Promise<void> => {
    const next = isOn
      ? disabledBoards.filter((board) => board !== name)
      : [...disabledBoards, name];
    setDisabledBoards(next);
    setIsSaving(true);
    setErrorMessage('');
    dismissNotice();
    try {
      const stored = await saveRuleSection({
        section: BOARD_SWITCH_SECTION.id,
        values: { disabled_boards: next },
        expected: { disabled_boards: disabledBoards },
      });
      setDisabledBoards(toStringList(stored['disabled_boards']));
    } catch (error) {
      setDisabledBoards(disabledBoards);
      setErrorMessage(describeError(error));
    } finally {
      setIsSaving(false);
    }
  };

  return { disabledBoards, isSaving, errorMessage, switchBoard };
};
