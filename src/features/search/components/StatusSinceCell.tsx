import { formatTimeInStatus, hasStatus, isWaitingTooLong } from '@/core/domain/followUp';
import type { RoleStatus } from '@/core/schemas/roleStatus';

interface StatusSinceCellProps {
  roleStatus: RoleStatus | undefined;
}

export const StatusSinceCell = ({ roleStatus }: StatusSinceCellProps) => {
  if (!hasStatus(roleStatus)) return null;
  return (
    <>
      <div className="cell-secondary">{formatTimeInStatus(roleStatus)}</div>
      {isWaitingTooLong(roleStatus) && (
        <span className="state">
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
            <path
              d="M7 1.5a5.5 5.5 0 1 0 5.5 5.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <path
              d="M7 4v3.2l2 1.4"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
          Follow up
        </span>
      )}
    </>
  );
};
