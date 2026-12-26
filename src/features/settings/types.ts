import type { BoardName } from '@/core/constants/boards';
import type { SectionValues } from '@/core/schemas/ruleSections';

/** A board as the list of the Boards tab shows it. */
export interface BoardRow {
  readonly key: string;
  readonly name: BoardName;
  readonly isOn: boolean;
  /** One line on what the board is asked for. */
  readonly summary: string;
}

/** The settings of one board as they are stored. */
export interface BoardValues {
  readonly values: SectionValues;
  /** Null unless the values are not in the expected shape. */
  readonly problem: string | null;
  /** True when nothing of the board is stored yet and its form starts blank. */
  readonly startsBlank: boolean;
}
