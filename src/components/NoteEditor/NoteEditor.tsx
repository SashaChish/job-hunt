import { useId, useRef, useState, type SubmitEvent } from 'react';
import { Button } from '@/components/Button/Button';
import { SaveMessage } from '@/components/SaveMessage/SaveMessage';
import { MAX_NOTE_LENGTH } from '@/core/constants/limits';
import './note-editor.css';

interface NoteEditorProps {
  label: string;
  value: string;
  isSaving: boolean;
  errorMessage: string;
  onSave: (note: string) => Promise<boolean>;
}

export const NoteEditor = ({ label, value, isSaving, errorMessage, onSave }: NoteEditorProps) => {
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
        className="note-editor"
        data-empty={isEmpty ? '' : undefined}
        aria-label={label}
        title={isEmpty ? undefined : value}
        onClick={open}
      >
        <span className="note-editor-text">{isEmpty ? 'Add note' : value}</span>
      </button>
      <dialog ref={dialogRef} className="note-editor-dialog" aria-labelledby={headingId}>
        <form className="note-editor-form" onSubmit={(event) => void handleSave(event)}>
          <h2 className="note-editor-heading" id={headingId}>
            {label}
          </h2>
          <textarea
            className="text-input note-editor-input"
            aria-label={label}
            rows={5}
            maxLength={MAX_NOTE_LENGTH}
            readOnly={isSaving}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <SaveMessage text={errorMessage} />
          <div className="note-editor-actions">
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
