import type { CareerBoardKey } from '@/core/constants/boards';
import type { Board } from '@/core/schemas/boards';
import type { CareerCompany } from '@/core/schemas/careerCompanies';
import { careerCompanyGroups } from '@/features/settings/utils/careerCompanyGroups';

const companiesSummary = (board: CareerBoardKey, companies: readonly CareerCompany[]): string => {
  const { followed, proposed } = careerCompanyGroups(companies, board);
  const gone = followed.filter(({ goneAt }) => goneAt !== null).length;
  return [
    `${followed.length} followed`,
    proposed.length > 0 ? `${proposed.length} proposed` : null,
    gone > 0 ? `${gone} gone` : null,
  ]
    .filter((part) => part !== null)
    .join(' · ');
};

export const boardSummary = (
  board: Board,
  companies: readonly CareerCompany[],
  isOn: boolean,
): string => {
  const state = isOn ? '' : 'Off. ';
  return board.kind === 'search'
    ? state + board.search.summary
    : state + companiesSummary(board.key, companies);
};
