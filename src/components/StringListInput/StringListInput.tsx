import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { Button } from '@/components/Button/Button';
import './string-list-input.css';

interface ListRow {
  readonly id: string;
  readonly text: string;
}

interface StringListInputProps {
  label: string;
  values: readonly string[];
  isDisabled: boolean;
  onChange: (values: string[]) => void;
}

const toRows = (values: readonly string[]): ListRow[] => values.map((text) => ({ id: crypto.randomUUID(), text }));

/**
 * Edits a list of short entries, one input per entry. The rows are local state with an id of their own, so a key never
 * depends on the text being typed; the parent builds the input again, through key, to reset the rows.
 */
export const StringListInput = ({ label, values, isDisabled, onChange }: StringListInputProps) => {
  const labelId = useId();
  const listRef = useRef<HTMLUListElement>(null);
  const addInputRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<ListRow[]>(() => toRows(values));
  const [newText, setNewText] = useState('');

  const commit = (nextRows: ListRow[]): void => {
    setRows(nextRows);
    onChange(nextRows.map(({ text }) => text));
  };

  const handleRowChange = (id: string, text: string): void => {
    commit(rows.map((row) => (row.id === id ? { ...row, text } : row)));
  };

  // A removed row takes the focus with it, so hand it to the next entry first, or to the add box after the last one.
  const handleRemove = (id: string): void => {
    const inputs = listRef.current ? [...listRef.current.querySelectorAll('input')] : [];
    const index = rows.findIndex((row) => row.id === id);
    (inputs[index + 1] ?? addInputRef.current)?.focus();
    commit(rows.filter((row) => row.id !== id));
  };

  const handleAdd = (): void => {
    const text = newText.trim();
    if (text === '') return;
    commit([...rows, { id: crypto.randomUUID(), text }]);
    setNewText('');
  };

  // Enter adds the entry instead of sending the form.
  const handleAddKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    handleAdd();
  };

  return (
    <div className="field">
      <span className="field-label" id={labelId}>
        {label}
      </span>
      {rows.length > 0 && (
        <ul ref={listRef} className="string-list" aria-labelledby={labelId}>
          {rows.map((row) => (
            <li key={row.id} className="string-list-row">
              <input
                className="text-input"
                value={row.text}
                disabled={isDisabled}
                aria-label={`${label}: ${row.text === '' ? 'empty entry' : row.text}`}
                onChange={(event) => handleRowChange(row.id, event.target.value)}
              />
              <Button
                type="button"
                variant="quiet"
                isDisabled={isDisabled}
                ariaLabel={`Remove ${row.text === '' ? 'the empty entry' : row.text}`}
                onClick={() => handleRemove(row.id)}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="string-list-row">
        <input
          ref={addInputRef}
          className="text-input"
          value={newText}
          disabled={isDisabled}
          placeholder="Add an entry"
          aria-label={`${label}: new entry`}
          onChange={(event) => setNewText(event.target.value)}
          onKeyDown={handleAddKeyDown}
        />
        <Button type="button" variant="quiet" isDisabled={isDisabled || newText.trim() === ''} onClick={handleAdd}>
          Add
        </Button>
      </div>
    </div>
  );
};
