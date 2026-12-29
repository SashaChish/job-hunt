import { useId, useRef, useState, type SubmitEvent } from 'react';
import { Button } from '@/components/Button/Button';
import { SaveMessage } from '@/components/SaveMessage/SaveMessage';
import { MAX_NOTE_LENGTH } from '@/core/constants/limits';
import './note-cell.css';

interface NoteCellProps {
  label: string;
  value: string;
  isSaving: boolean;
  errorMessage: string;
  onSave: (note: string) => Promise<boolean>;
}

export const NoteCell = ({ label, value, isSaving, errorMessage, onSave }: NoteCellProps) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const [draft, setDraft] = useState(value);
  const isEmpty = value === '';

  const open = (): void => {
    setDraft(value);
    dialogRef.current?.showModal();
  };
  const close = (): void => dialogRef.current?.close();
  const handleSave = async (event: SubmitEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (await onSave(draft.trim())) close();
  };

  return (
    <>
      <button
        type="button"
        className="note-cell"
        data-empty={isEmpty ? '' : undefined}
        aria-label={label}
        title={isEmpty ? undefined : value}
        onClick={open}
      >
        <span className="note-cell-text">{isEmpty ? 'Add note' : value}</span>
      </button>
      <dialog ref={dialogRef} className="note-cell-dialog" aria-labelledby={headingId}>
        <form className="note-cell-form" onSubmit={(event) => void handleSave(event)}>
          <h2 className="note-cell-heading" id={headingId}>
            {label}
          </h2>
          <textarea
            className="text-input note-cell-input"
            aria-label={label}
            rows={5}
            maxLength={MAX_NOTE_LENGTH}
            readOnly={isSaving}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <SaveMessage text={errorMessage} />
          <div className="note-cell-actions">
            <Button type="button" variant="quiet" isDisabled={false} onClick={close}>
              Cancel
            </Button>
            <Button type="submit" isDisabled={isSaving || draft.trim() === value}>
              Save
            </Button>
          </div>
        </form>
      </dialog>
    </>
  );
};
