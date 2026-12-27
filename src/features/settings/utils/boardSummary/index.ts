import type { Board } from '@/core/schemas/boards';
import { toStringRecord } from '@/core/utils/fieldValues';
import type { BoardValues } from '@/features/settings/types';

const companiesCount = (value: unknown): number => Object.keys(toStringRecord(value)).length;

/** The list of the Boards tab is narrow. */
export const boardSummary = (
  board: Board,
  { values, problem, startsBlank }: BoardValues,
  isOn: boolean,
): string => {
  const state = isOn ? '' : 'Off. ';
  const { companies } = board;
  if (companies === undefined) return state + board.search.summary;
  if (problem !== null) return `${state}Settings cannot be read`;
  if (startsBlank) return `${state}Not set up yet`;
  return `${state}${companies.label}: ${companiesCount(values[companies.id])}`;
};
