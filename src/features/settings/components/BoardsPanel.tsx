import { useState } from 'react';
import { ErrorNotice } from '@/components/ErrorNotice/ErrorNotice';
import type { BoardName } from '@/core/constants/boards';
import { ROUTES } from '@/core/constants/routes';
import { BOARDS, BOARD_SWITCH_SECTION, boardOf, isBoardOn } from '@/core/schemas/boards';
import type { SectionValues } from '@/core/schemas/ruleSections';
import { useBoardSwitches } from '@/features/settings/hooks/useBoardSwitches';
import type { BoardRow, BoardValues } from '@/features/settings/types';
import { boardSummary } from '@/features/settings/utils/boardSummary';
import '@/features/settings/styles/settings-split.css';
import { BoardFacts } from './BoardFacts';
import { BoardPlaceholder } from './BoardPlaceholder';
import { BoardsList } from './BoardsList';
import { RuleSectionCard } from './RuleSectionCard';

interface BoardsPanelProps {
  boardKey: string | null;
  disabledBoards: readonly string[];
  switchesProblem: string | null;
  settingsByBoard: Readonly<Record<string, BoardValues>>;
}

/** Both are one tree, so a switch reaches the card and a save reaches the row. */
export const BoardsPanel = ({
  boardKey,
  disabledBoards,
  switchesProblem,
  settingsByBoard,
}: BoardsPanelProps) => {
  const {
    disabledBoards: switchedOff,
    isSaving,
    errorMessage,
    switchBoard,
  } = useBoardSwitches(disabledBoards);
  const [settings, setSettings] = useState(settingsByBoard);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const rows = BOARDS.map((board): BoardRow => {
    const isOn = isBoardOn(board.name, switchedOff);
    return {
      key: board.key,
      name: board.name,
      isOn,
      summary: boardSummary(board, settings[board.key], isOn),
    };
  });
  const openBoard = boardOf(boardKey ?? BOARDS[0].key);
  const open =
    openBoard === undefined
      ? null
      : {
          board: openBoard,
          isOn: isBoardOn(openBoard.name, switchedOff),
          ...settings[openBoard.key],
        };
  const areSwitchesDisabled = switchesProblem !== null || isSaving;

  const handleSwitch = (name: BoardName, isOn: boolean): void => {
    void switchBoard(name, isOn);
  };

  const handleSaved = (values: SectionValues): void => {
    if (openBoard === undefined) return;
    setSettings((current) => ({
      ...current,
      [openBoard.key]: { values, problem: null, startsBlank: false },
    }));
  };

  return (
    <div className="settings-split" data-view={boardKey === null ? 'list' : 'detail'}>
      <div className="settings-split-list">
        <p className="section-note">{BOARD_SWITCH_SECTION.note}</p>
        {switchesProblem !== null && (
          <ErrorNotice
            text={`The boards cannot be switched: ${switchesProblem} Set them by hand in the database, then reload this page.`}
          />
        )}
        {errorMessage !== '' && <ErrorNotice text={errorMessage} />}
        <BoardsList
          boards={rows}
          openKey={open?.board.key ?? null}
          isItemAddress={boardKey !== null}
          isDisabled={areSwitchesDisabled}
          unsavedKey={hasUnsavedChanges ? (open?.board.key ?? null) : null}
          onSwitch={handleSwitch}
        />
      </div>
      <div className="settings-split-detail">
        <a className="settings-back" href={ROUTES.settingsBoards}>
          <span aria-hidden="true">←</span> All boards
        </a>
        {open !== null && !open.isOn && (
          <BoardPlaceholder
            title={`${open.board.name} is switched off`}
            text={
              open.board.fields.length > 0
                ? 'It is not read at the next run, so these settings are not used. Switch it on in the list to change what it is asked for.'
                : 'It is not read at the next run. What it is asked for is set on the General tab.'
            }
          />
        )}
        {open !== null && open.isOn && (
          <RuleSectionCard
            sectionId={open.board.key}
            initialValues={open.values}
            problem={open.problem}
            startsBlank={open.startsBlank}
            footer={<BoardFacts board={open.board} />}
            onSaved={handleSaved}
            onUnsavedChange={setHasUnsavedChanges}
          />
        )}
      </div>
    </div>
  );
};
