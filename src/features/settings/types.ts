import type { BoardName } from '@/core/constants/boards';

export interface BoardRow {
  readonly key: string;
  readonly name: BoardName;
  readonly isOn: boolean;
  readonly summary: string;
}

export interface BoardGroup {
  readonly id: string;
  readonly title: string;
  readonly note: string;
  readonly boards: readonly BoardRow[];
}
