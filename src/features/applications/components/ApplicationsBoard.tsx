import { WarningIcon } from '@/components/WarningIcon/WarningIcon';
import { FOLLOW_UP_AFTER_DAYS } from '@/core/constants/followUp';
import { isWaitingTooLong } from '@/core/domain/followUp';
import { useApplications } from '@/core/hooks/useApplications';
import type { Applications } from '@/core/schemas/applicationSchema';
import { useFollowedFocus } from '@/features/applications/hooks/useFollowedFocus';
import type { ApplicationItem, StatusGroup } from '@/features/applications/types';
import { ClosedStatusGroups } from './ClosedStatusGroups';
import { OpenStatusGroups } from './OpenStatusGroups';
import { splitByState, statusGroupId } from '@/features/applications/utils/statusGroups';
import { StatusSummary } from './StatusSummary';
import '@/features/applications/styles/applications-board.css';

const toSummaryLink = ({ status, label, items }: StatusGroup) => ({
  status,
  label,
  count: items.length,
  anchor: `#${statusGroupId(status)}`,
});

interface ApplicationsBoardProps {
  items: ApplicationItem[];
  initialApplications: Applications;
}

export const ApplicationsBoard = ({ items, initialApplications }: ApplicationsBoardProps) => {
  const savingEditor = useApplications(initialApplications);
  const { boardRef, followingEditor: editor } = useFollowedFocus(savingEditor);
  const { applications } = editor;
  const { open, closed } = splitByState(items, applications);
  const groups = [...open, ...closed];
  const waitingCount = Object.values(applications).filter((application) =>
    isWaitingTooLong(application),
  ).length;

  return (
    <div className="applications-board" ref={boardRef}>
      {waitingCount > 0 && (
        <p className="notice" role="status">
          <WarningIcon />
          <span>
            {waitingCount} {waitingCount === 1 ? 'role has' : 'roles have'} been waiting{' '}
            {FOLLOW_UP_AFTER_DAYS} days or more.
          </span>
        </p>
      )}
      {groups.length === 0 && (
        <p className="section-note">No role has a status yet. Set one on the Inbox page.</p>
      )}
      {groups.length > 1 && <StatusSummary links={groups.map(toSummaryLink)} />}
      <OpenStatusGroups groups={open} editor={editor} />
      <ClosedStatusGroups groups={closed} editor={editor} />
    </div>
  );
};
