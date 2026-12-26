import type { BoardName } from '@/core/constants/boards';
import type { SectionValues } from '@/core/schemas/ruleSections';

export interface BoardRow {
  readonly key: string;
  readonly name: BoardName;
  readonly isOn: boolean;
  readonly summary: string;
}

export interface BoardValues {
  readonly values: SectionValues;
  readonly problem: string | null;
  readonly startsBlank: boolean;
}
