import { useEffect, useState, type RefObject } from 'react';
import type { Status } from '@/core/constants/statuses';
import type { RoleStatusesEditor } from '@/core/hooks/useRoleStatuses';

const ROLE_KEY_ATTRIBUTE = 'data-role-key';

interface FollowedRole {
  key: string;
  index: number;
}

interface FollowedFocusRefs {
  boardRef: RefObject<HTMLElement | null>;
  fallbackRef?: RefObject<HTMLElement | null>;
}

const rowsOf = (board: HTMLElement | null): HTMLElement[] => [
  ...(board?.querySelectorAll<HTMLElement>(`[${ROLE_KEY_ATTRIBUTE}]`) ?? []),
];

const isRowOf = (row: HTMLElement, key: string): boolean =>
  row.getAttribute(ROLE_KEY_ATTRIBUTE) === key;

const isFocusLost = (): boolean =>
  document.activeElement === null || document.activeElement === document.body;

/**
 * The focus moves only when it was lost, so a change taken back after the owner moved on leaves the
 * focus where it is.
 */
export const useFollowedFocus = (
  editor: RoleStatusesEditor,
  { boardRef, fallbackRef }: FollowedFocusRefs,
): RoleStatusesEditor => {
  const [followed, setFollowed] = useState<FollowedRole | null>(null);
  const followedStatus = followed === null ? undefined : editor.roleStatuses[followed.key]?.status;

  useEffect(() => {
    if (followed === null || !isFocusLost()) return;
    const rows = rowsOf(boardRef.current);
    const row =
      rows.find((candidate) => isRowOf(candidate, followed.key)) ??
      rows[Math.min(followed.index, rows.length - 1)];
    (row?.querySelector('select') ?? fallbackRef?.current)?.focus();
  }, [followed, followedStatus, boardRef, fallbackRef]);

  const changeStatus = (key: string, status: Status | null): Promise<boolean> => {
    const index = rowsOf(boardRef.current).findIndex((row) => isRowOf(row, key));
    setFollowed({ key, index: Math.max(index, 0) });
    return editor.changeStatus(key, status);
  };

  return { ...editor, changeStatus };
};
