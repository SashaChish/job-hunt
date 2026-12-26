import type { Status } from '@/core/constants/applicationStatuses';
import type { Application } from '@/core/schemas/applicationSchema';
import { NoteField } from '@/components/NoteField/NoteField';
import { StatusSelect } from '@/components/StatusSelect/StatusSelect';
import './status-control.css';

interface StatusControlProps {
  roleTitle: string;
  application: Application | undefined;
  isSaving: boolean;
  errorMessage: string;
  onStatusChange: (status: Status | null) => void;
  onNoteSave: (note: string) => Promise<boolean>;
}

export const StatusControl = ({
  roleTitle,
  application,
  isSaving,
  errorMessage,
  onStatusChange,
  onNoteSave,
}: StatusControlProps) => (
  <div className="status-control">
    <div>
      <span className="status-control-label" aria-hidden="true">
        Status
      </span>
      <StatusSelect
        label={`Status of ${roleTitle}`}
        status={application?.status ?? null}
        isSaving={isSaving}
        onStatusChange={onStatusChange}
      />
    </div>
    <NoteField label={`Note on ${roleTitle}`} value={application?.note ?? ''} onSave={onNoteSave} />
    <span className="status-control-message" role="status">
      {errorMessage}
    </span>
  </div>
);
