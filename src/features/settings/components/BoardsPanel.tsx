import { ErrorNotice } from '@/components/ErrorNotice/ErrorNotice';
import type { BoardName } from '@/core/constants/boards';
import { ROUTES } from '@/core/constants/routes';
import {
  BOARDS,
  BOARD_SWITCH_SECTION,
  CAREER_BOARDS,
  COMPANY_BOARDS,
  SEARCH_BOARDS,
  boardOf,
  isBoardOn,
  type Board,
} from '@/core/schemas/boards';
import type { CareerCompany } from '@/core/schemas/careerCompanies';
import { useBoardSwitches } from '@/features/settings/hooks/useBoardSwitches';
import { useCareerCompanies } from '@/features/settings/hooks/useCareerCompanies';
import type { BoardGroup, BoardRow } from '@/features/settings/types';
import { boardSummary } from '@/features/settings/utils/boardSummary';
import '@/features/settings/styles/settings-split.css';
import { AskedBoardCard } from './AskedBoardCard';
import { BoardPlaceholder } from './BoardPlaceholder';
import { BoardsList } from './BoardsList';
import { CareerCompaniesCard } from './CareerCompaniesCard';

interface BoardsPanelProps {
  boardKey: string | null;
  disabledBoards: readonly string[];
  switchesProblem: string | null;
  careerCompanies: readonly CareerCompany[];
}

export const BoardsPanel = ({
  boardKey,
  disabledBoards,
  switchesProblem,
  careerCompanies,
}: BoardsPanelProps) => {
  const {
    disabledBoards: switchedOff,
    isSaving,
    errorMessage,
    switchBoard,
  } = useBoardSwitches(disabledBoards);
  const {
    companies,
    isSaving: isSavingCompany,
    errorMessage: companyErrorMessage,
    changeState,
    add,
  } = useCareerCompanies(careerCompanies);

  const rowOf = (board: Board): BoardRow => {
    const isOn = isBoardOn(board.name, switchedOff);
    return {
      key: board.key,
      name: board.name,
      isOn,
      summary: boardSummary(board, companies, isOn),
    };
  };
  const groups: BoardGroup[] = [
    {
      id: 'search',
      title: 'Search boards',
      note: 'Asked for the words of the Role section.',
      boards: SEARCH_BOARDS.map(rowOf),
    },
    {
      id: 'career',
      title: 'Career pages',
      note: 'Read company by company: every role of each company followed.',
      boards: CAREER_BOARDS.map(rowOf),
    },
    {
      id: 'company',
      title: 'Company pages',
      note: 'The career page of one company on a site of its own: asked for the words of the Role section, like a search board.',
      boards: COMPANY_BOARDS.map(rowOf),
    },
  ];
  const openBoard = boardOf(boardKey ?? BOARDS[0].key);
  const isOpenBoardOn = openBoard !== undefined && isBoardOn(openBoard.name, switchedOff);
  const isAskedBoard = openBoard?.kind === 'search' || openBoard?.kind === 'company';
  const areSwitchesDisabled = switchesProblem !== null || isSaving;

  const handleSwitch = (name: BoardName, isOn: boolean): void => {
    void switchBoard(name, isOn);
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
          groups={groups}
          openKey={openBoard?.key ?? null}
          isItemAddress={boardKey !== null}
          isDisabled={areSwitchesDisabled}
          onSwitch={handleSwitch}
        />
      </div>
      <div className="settings-split-detail">
        <a className="settings-back" href={ROUTES.settingsBoards}>
          <span aria-hidden="true">←</span> All boards
        </a>
        {isAskedBoard && !isOpenBoardOn && (
          <BoardPlaceholder
            title={`${openBoard.name} is switched off`}
            text="It is not read at the next run. What it is asked for is set on the General tab."
          />
        )}
        {isAskedBoard && isOpenBoardOn && <AskedBoardCard board={openBoard} />}
        {openBoard?.kind === 'career' && (
          <CareerCompaniesCard
            board={openBoard}
            isOn={isOpenBoardOn}
            companies={companies}
            isSaving={isSavingCompany}
            errorMessage={companyErrorMessage}
            onStateChange={(company, state) => void changeState(company, state)}
            onAdd={add}
          />
        )}
      </div>
    </div>
  );
};
