import { useState } from 'react';
import type { Status } from '@/core/constants/applicationStatuses';
import { MAX_NOTE_LENGTH } from '@/core/constants/limits';
import { ROUTES } from '@/core/constants/routes';
import { formatTimeInStatus, isWaitingTooLong } from '@/core/domain/followUp';
import type { ApplicationsEditor } from '@/core/hooks/useApplications';
import type { Application } from '@/core/schemas/applicationSchema';
import { formatDayDate } from '@/core/utils/formatDate';
import type { ApplicationItem } from '@/features/applications/types';
import { JobLinkList } from '@/components/JobLinks/JobLinkList';
import { StatusSelect } from '@/components/StatusSelect/StatusSelect';

interface ApplicationRowProps {
  item: ApplicationItem;
  application: Application;
  editor: ApplicationsEditor;
}

export const ApplicationRow = ({ item, application, editor }: ApplicationRowProps) => {
  const [noteDraft, setNoteDraft] = useState(application.note);
  const shouldFollowUp = isWaitingTooLong(application);

  const handleStatusChange = (status: Status | null): void => {
    void editor.changeStatus(item.key, status);
  };

  const handleNoteBlur = async (): Promise<void> => {
    const isSaved = await editor.changeNote(item.key, noteDraft);
    if (!isSaved) setNoteDraft(editor.applications[item.key]?.note ?? '');
  };

  return (
    <tr>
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
          label="Status"
          status={application.status}
          isDisabled={editor.savingKey === item.key}
          onStatusChange={handleStatusChange}
        />
      </td>
      <td className="applications-note-cell">
        <input
          className="text-input"
          aria-label={`Note on ${item.title}`}
          placeholder="Note"
          value={noteDraft}
          maxLength={MAX_NOTE_LENGTH}
          onChange={(event) => setNoteDraft(event.target.value)}
          onBlur={() => void handleNoteBlur()}
        />
      </td>
    </tr>
  );
};
