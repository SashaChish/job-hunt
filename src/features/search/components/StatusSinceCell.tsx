import { FollowUpBadge } from '@/components/FollowUpBadge/FollowUpBadge';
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
      {isWaitingTooLong(roleStatus) && <FollowUpBadge />}
    </>
  );
};
