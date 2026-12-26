import { useState } from 'react';
import { MAX_NOTE_LENGTH } from '@/core/constants/limits';

interface NoteFieldProps {
  label: string;
  value: string;
  onSave: (note: string) => Promise<boolean>;
}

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
