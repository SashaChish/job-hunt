import { noteFieldLabel, statusFieldLabel, type Status } from '@/core/constants/statuses';
import type { RoleStatus } from '@/core/schemas/roleStatus';
import { NoteEditor } from '@/components/NoteEditor/NoteEditor';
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
    <span className="status-control-status">
      <span className="status-control-label" aria-hidden="true">
        Status
      </span>
      <StatusSelect
        label={statusFieldLabel(roleTitle)}
        status={roleStatus?.status ?? null}
        isSaving={isSaving}
        onStatusChange={onStatusChange}
      />
    </span>
    <div className="status-control-note">
      <NoteEditor
        label={noteFieldLabel(roleTitle)}
        value={roleStatus?.note ?? ''}
        isSaving={isSaving}
        errorMessage={errorMessage}
        onSave={onNoteSave}
      />
    </div>
    <span className="status-control-message" role="status">
      {errorMessage}
    </span>
  </div>
);
