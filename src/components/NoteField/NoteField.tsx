import { useState } from 'react';
import { MAX_NOTE_LENGTH } from '@/core/constants/limits';

interface NoteFieldProps {
  /** The accessible name of the input. */
  label: string;
  /** The note as it is saved. */
  value: string;
  /** Saves the note; resolves to false when it was not saved, and the field then shows the saved note again. */
  onSave: (note: string) => Promise<boolean>;
}

/** A one-line note that is saved when the field is left. */
export const NoteField = ({ label, value, onSave }: NoteFieldProps) => {
  const [draft, setDraft] = useState(value);

  const handleBlur = async (): Promise<void> => {
    if (!(await onSave(draft))) setDraft(value);
  };

  return (
    <input
      className="text-input"
      aria-label={label}
      placeholder="Note"
      value={draft}
      maxLength={MAX_NOTE_LENGTH}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => void handleBlur()}
    />
  );
};
