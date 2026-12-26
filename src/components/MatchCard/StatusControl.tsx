import type { Status } from '@/core/constants/applicationStatuses';
import { useApplications } from '@/core/hooks/useApplications';
import type { Application } from '@/core/schemas/applicationSchema';
import { NoteField } from '@/components/NoteField/NoteField';
import { StatusSelect } from '@/components/StatusSelect/StatusSelect';
import './status-control.css';

interface StatusControlProps {
  roleKey: string;
  /** The title of the role, which names its controls for a screen reader. */
  roleTitle: string;
  application: Application | null;
}

export const StatusControl = ({ roleKey, roleTitle, application }: StatusControlProps) => {
  const { applications, savingKeys, errors, changeStatus, changeNote } = useApplications(
    application ? { [roleKey]: application } : {},
  );
  const errorMessage = errors[roleKey] ?? '';

  const handleStatusChange = (status: Status | null): void => {
    void changeStatus(roleKey, status);
  };

  return (
    <div className="status-control">
      <div>
        <span className="status-control-label" aria-hidden="true">
          Status
        </span>
        <StatusSelect
          label={`Status of ${roleTitle}`}
          status={applications[roleKey]?.status ?? null}
          isSaving={savingKeys.has(roleKey)}
          onStatusChange={handleStatusChange}
        />
      </div>
      <NoteField
        label={`Note on ${roleTitle}`}
        value={applications[roleKey]?.note ?? ''}
        onSave={(note) => changeNote(roleKey, note)}
      />
      <span className="status-control-message" role="status">
        {errorMessage}
      </span>
    </div>
  );
};
