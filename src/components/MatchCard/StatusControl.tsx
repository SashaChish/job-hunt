import { useState } from 'react';
import type { Status } from '@/core/constants/applicationStatuses';
import { MAX_NOTE_LENGTH } from '@/core/constants/limits';
import { useApplications } from '@/core/hooks/useApplications';
import type { Application } from '@/core/schemas/applicationSchema';
import { StatusSelect } from '@/components/StatusSelect/StatusSelect';
import './status-control.css';

interface StatusControlProps {
  roleKey: string;
  application: Application | null;
}

export const StatusControl = ({ roleKey, application }: StatusControlProps) => {
  const { applications, savingKey, errorMessage, changeStatus, changeNote } = useApplications(
    application ? { [roleKey]: application } : {},
  );
  const [noteDraft, setNoteDraft] = useState(application?.note ?? '');

  const handleStatusChange = (status: Status | null): void => {
    void changeStatus(roleKey, status);
  };

  const handleNoteBlur = async (): Promise<void> => {
    const isSaved = await changeNote(roleKey, noteDraft);
    if (!isSaved) setNoteDraft(applications[roleKey]?.note ?? '');
  };

  return (
    <div className="status-control">
      <div>
        <span className="status-control-label">Status</span>
        <StatusSelect
          label="Status"
          status={applications[roleKey]?.status ?? null}
          isDisabled={savingKey === roleKey}
          onStatusChange={handleStatusChange}
        />
      </div>
      <input
        className="text-input"
        aria-label="Note"
        placeholder="Note"
        value={noteDraft}
        maxLength={MAX_NOTE_LENGTH}
        onChange={(event) => setNoteDraft(event.target.value)}
        onBlur={() => void handleNoteBlur()}
      />
      {errorMessage !== '' && (
        <span className="status-control-message" role="status">
          {errorMessage}
        </span>
      )}
    </div>
  );
};
