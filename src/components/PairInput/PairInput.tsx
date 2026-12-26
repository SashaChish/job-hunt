import { useId, useState, type KeyboardEvent } from 'react';
import { Button } from '@/components/Button/Button';
import { checkNewPair, duplicateNote } from './pairEntries';
import './pair-input.css';

export interface NamedEntry {
  readonly key: string;
  readonly name: string;
}

interface EntryRow {
  readonly id: string;
  key: string;
  name: string;
}

interface PairInputProps {
  label: string;
  entries: readonly NamedEntry[];
  isDisabled: boolean;
  /** How a token is kept as it is typed, for example in lower case; by default as it comes. */
  formatKey?: (key: string) => string;
  /** The rows that have a token, in their order. A row without one stays on screen and is not saved. */
  onChange: (entries: NamedEntry[]) => void;
  /** Called when a token or a name typed in the add row, not yet an entry, appears or goes, so the form can count it as a change. */
  onPendingChange?: (hasPending: boolean) => void;
}

const asTyped = (key: string): string => key;

const toRow = ({ key, name }: NamedEntry): EntryRow => ({ id: crypto.randomUUID(), key, name });

const toEntries = (rows: readonly EntryRow[]): NamedEntry[] =>
  rows
    .filter(({ key }) => key.trim() !== '')
    .map(({ key, name }) => ({ key: key.trim(), name: name.trim() }));

/**
 * Edits a list of a token and a name, one row each, as the companies of a career page are kept. The rows are local
 * state with an id of their own, so a key never depends on the text being typed; the parent builds the input again,
 * through key, to reset the rows.
 */
export const PairInput = ({
  label,
  entries,
  isDisabled,
  formatKey = asTyped,
  onChange,
  onPendingChange,
}: PairInputProps) => {
  const labelId = useId();
  const [rows, setRows] = useState<EntryRow[]>(() => entries.map(toRow));
  const [newKey, setNewKey] = useState('');
  const [newName, setNewName] = useState('');
  const [note, setNote] = useState<string | null>(null);

  const commit = (nextRows: EntryRow[]): void => {
    setRows(nextRows);
    onChange(toEntries(nextRows));
  };

  const handleRowChange = (id: string, part: Partial<Pick<EntryRow, 'key' | 'name'>>): void => {
    const change = part.key === undefined ? part : { ...part, key: formatKey(part.key) };
    // Two rows with one token would be one entry, so a token stays unique.
    const key = change.key?.trim();
    if (
      key !== undefined &&
      key !== '' &&
      rows.some((row) => row.id !== id && row.key.trim() === key)
    ) {
      setNote(duplicateNote(key));
      return;
    }
    setNote(null);
    commit(rows.map((row) => (row.id === id ? { ...row, ...change } : row)));
  };

  const handleRemove = (id: string): void => {
    setNote(null);
    commit(rows.filter((row) => row.id !== id));
  };

  const changeNewPair = (typedKey: string, typedName: string): void => {
    setNewKey(typedKey);
    setNewName(typedName);
    onPendingChange?.(typedKey.trim() !== '' || typedName.trim() !== '');
  };

  const handleAdd = (): void => {
    const check = checkNewPair(
      rows.map(({ key }) => key),
      newKey,
      newName,
      formatKey,
    );
    if (check.kind === 'refused') {
      setNote(check.note);
      return;
    }
    commit([...rows, { id: crypto.randomUUID(), ...check.pair }]);
    changeNewPair('', '');
    setNote(null);
  };

  const handleAddKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.nativeEvent.isComposing) return;
    if (event.key !== 'Enter') return;
    event.preventDefault();
    handleAdd();
  };

  const hasRowWithoutToken = rows.some(({ key }) => key.trim() === '');
  const message = note ?? (hasRowWithoutToken ? 'A row without a token is not saved.' : null);

  return (
    <div className="field">
      <span className="field-label" id={labelId}>
        {label}
      </span>
      <ul className="pair-input-list" aria-labelledby={labelId}>
        {rows.map((row) => (
          <li key={row.id} className="pair-input-row">
            <input
              className="text-input"
              value={row.key}
              disabled={isDisabled}
              aria-label={`${label}: token`}
              onChange={(event) => handleRowChange(row.id, { key: event.target.value })}
            />
            <input
              className="text-input"
              value={row.name}
              disabled={isDisabled}
              aria-label={`${label}: company name`}
              onChange={(event) => handleRowChange(row.id, { name: event.target.value })}
            />
            <span className="pair-input-action">
              <Button
                type="button"
                variant="quiet"
                isDisabled={isDisabled}
                onClick={() => handleRemove(row.id)}
              >
                Remove
              </Button>
            </span>
          </li>
        ))}
        <li className="pair-input-row">
          <input
            className="text-input"
            value={newKey}
            disabled={isDisabled}
            placeholder="token"
            aria-label={`${label}: new token`}
            onChange={(event) => changeNewPair(event.target.value, newName)}
            onKeyDown={handleAddKeyDown}
          />
          <input
            className="text-input"
            value={newName}
            disabled={isDisabled}
            placeholder="Company name"
            aria-label={`${label}: new company name`}
            onChange={(event) => changeNewPair(newKey, event.target.value)}
            onKeyDown={handleAddKeyDown}
          />
          <span className="pair-input-action">
            <Button type="button" variant="quiet" isDisabled={isDisabled} onClick={handleAdd}>
              Add
            </Button>
          </span>
        </li>
      </ul>
      {message !== null && (
        <p className="pair-input-note" role="status">
          {message}
        </p>
      )}
    </div>
  );
};
