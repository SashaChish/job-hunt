import {
  CAREER_BOARDS,
  COMPANY_BOARDS,
  SEARCH_BOARDS,
  isBoardOn,
  type Board,
} from '@/core/schemas/boards';
import type { CareerCompany } from '@/core/schemas/careerCompanies';
import type { BoardGroup, BoardRow } from '@/features/settings/types';
import { boardSummary } from '@/features/settings/utils/boardSummary';

export const boardGroups = (
  disabledBoards: readonly string[],
  companies: readonly CareerCompany[],
): BoardGroup[] => {
  const rowOf = (board: Board): BoardRow => {
    const isOn = isBoardOn(board.name, disabledBoards);
    return {
      key: board.key,
      name: board.name,
      isOn,
      summary: boardSummary(board, companies, isOn),
    };
  };
  return [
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
};
