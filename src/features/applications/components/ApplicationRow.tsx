import type { Status } from '@/core/constants/applicationStatuses';
import { ROUTES } from '@/core/constants/routes';
import { formatTimeInStatus, isWaitingTooLong, type StatusEntry } from '@/core/domain/followUp';
import type { ApplicationsEditor } from '@/core/hooks/useApplications';
import { formatDayDate } from '@/core/utils/formatDate';
import type { ApplicationItem } from '@/features/applications/types';
import { JobLinkList } from '@/components/JobLinks/JobLinkList';
import { NoteField } from '@/components/NoteField/NoteField';
import { StatusSelect } from '@/components/StatusSelect/StatusSelect';

interface ApplicationRowProps {
  item: ApplicationItem;
  application: StatusEntry;
  editor: ApplicationsEditor;
}

export const ApplicationRow = ({ item, application, editor }: ApplicationRowProps) => {
  const shouldFollowUp = isWaitingTooLong(application);
  const errorMessage = editor.errors[item.key] ?? '';

  const handleStatusChange = (status: Status | null): void => {
    void editor.changeStatus(item.key, status);
  };

  return (
    <tr data-role-key={item.key}>
      <td className="wrap">
        <span className="cell-title">{item.title}</span>
        <br />
        <span className="cell-secondary">{item.company}</span>
        <JobLinkList links={item.links} />
      </td>
      <td className="nowrap">
        <a href={ROUTES.day(item.foundOn)}>{formatDayDate(item.foundOn)}</a>
      </td>
      <td className="nowrap">
        <div className="cell-secondary">{formatTimeInStatus(application)}</div>
        {shouldFollowUp && (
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
      </td>
      <td>
        <StatusSelect
          label={`Status of ${item.title}`}
          status={application.status}
          isSaving={editor.savingKeys.has(item.key)}
          onStatusChange={handleStatusChange}
        />
        <span className="applications-row-message" role="status">
          {errorMessage}
        </span>
      </td>
      <td className="applications-note-cell">
        <NoteField
          label={`Note on ${item.title}`}
          value={application.note}
          onSave={(note) => editor.changeNote(item.key, note)}
        />
      </td>
    </tr>
  );
};
