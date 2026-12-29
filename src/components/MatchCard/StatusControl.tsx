import type { Status } from '@/core/constants/statuses';
import type { RoleStatus } from '@/core/schemas/roleStatus';
import { NoteField } from '@/components/NoteField/NoteField';
import { StatusSelect } from '@/components/StatusSelect/StatusSelect';
import './status-control.css';

interface StatusControlProps {
  roleTitle: string;
  roleStatus: RoleStatus | undefined;
  isSaving: boolean;
  errorMessage: string;
  onStatusChange: (status: Status | null) => void;
  onNoteSave: (note: string) => Promise<boolean>;
}

export const StatusControl = ({
  roleTitle,
  roleStatus,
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
        status={roleStatus?.status ?? null}
        isSaving={isSaving}
        onStatusChange={onStatusChange}
      />
    </div>
    <NoteField label={`Note on ${roleTitle}`} value={roleStatus?.note ?? ''} onSave={onNoteSave} />
    <span className="status-control-message" role="status">
      {errorMessage}
    </span>
  </div>
);
