import { useEffect, useRef, useState, type RefObject } from 'react';
import type { Status } from '@/core/constants/statuses';
import type { RoleStatusesEditor } from '@/core/hooks/useRoleStatuses';

const ROLE_KEY_ATTRIBUTE = 'data-role-key';

interface FollowedRole {
  key: string;
  neighbourKey: string | null;
}

const rowOf = (board: HTMLElement | null, key: string): HTMLElement | null =>
  board?.querySelector<HTMLElement>(`[${ROLE_KEY_ATTRIBUTE}="${CSS.escape(key)}"]`) ?? null;

const keyOf = (row: Element | null | undefined): string | null =>
  row?.getAttribute(ROLE_KEY_ATTRIBUTE) ?? null;

const isFocusLost = (): boolean =>
  document.activeElement === null || document.activeElement === document.body;

/**
 * The focus moves only when it was lost, so a change taken back after the owner moved on leaves the
 * focus where it is.
 */
export const useFollowedFocus = (
  editor: RoleStatusesEditor,
): { boardRef: RefObject<HTMLElement | null>; followingEditor: RoleStatusesEditor } => {
  const boardRef = useRef<HTMLElement>(null);
  const [followed, setFollowed] = useState<FollowedRole | null>(null);
  const followedStatus = followed === null ? undefined : editor.roleStatuses[followed.key]?.status;

  useEffect(() => {
    if (followed === null || !isFocusLost()) return;
    const row =
      rowOf(boardRef.current, followed.key) ?? rowOf(boardRef.current, followed.neighbourKey ?? '');
    row?.querySelector('select')?.focus();
  }, [followed, followedStatus]);

  const changeStatus = (key: string, status: Status | null): Promise<boolean> => {
    const row = rowOf(boardRef.current, key);
    setFollowed({
      key,
      neighbourKey: keyOf(row?.nextElementSibling ?? row?.previousElementSibling),
    });
    return editor.changeStatus(key, status);
  };

  return { boardRef, followingEditor: { ...editor, changeStatus } };
};
