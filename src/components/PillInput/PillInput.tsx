import { useEffect, useId, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import { wordKey } from '@/core/utils/wordKey';
import { duplicateNote, mergeEntries } from './pillEntries';
import { Pill, type PillEditResult } from './Pill';
import './pill-input.css';

interface PillRow {
  readonly id: string;
  readonly text: string;
}

export interface OfferedEntries {
  /** What the offered entries are, in a few words: "From the Role section". */
  readonly label: string;
  readonly entries: readonly string[];
}

interface PillInputProps {
  label: string;
  values: readonly string[];
  isDisabled: boolean;
  /** The most characters an entry may have. A longer one is refused with a note and stays in the add field. */
  maxLength?: number;
  /** Entries offered to pick, shown as chips under the field. A click adds one; those in the list already are not offered. */
  offered?: OfferedEntries;
  onChange: (values: string[]) => void;
}

const toRow = (text: string): PillRow => ({ id: crypto.randomUUID(), text });

const isSpelledLike = (first: string, second: string): boolean =>
  wordKey(first) === wordKey(second);

/**
 * Edits a list of short entries as pills: click one to edit it, its cross removes it, and the field at the end adds
 * one. An entry is known by its spelling, so front-end is not added beside frontend. The rows are local state with an
 * id of their own, so a key never depends on the text being typed; the parent builds the input again, through key, to
 * reset the rows.
 */
export const PillInput = ({
  label,
  values,
  isDisabled,
  maxLength,
  offered,
  onChange,
}: PillInputProps) => {
  const labelId = useId();
  const addInputRef = useRef<HTMLInputElement>(null);
  const labelButtons = useRef(new Map<string, HTMLButtonElement>());
  const focusAfterEdit = useRef<string | null>(null);
  const [rows, setRows] = useState<PillRow[]>(() => values.map(toRow));
  const [newText, setNewText] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  // A pill whose edit a key has ended is a button again now, and gets the focus back.
  useEffect(() => {
    if (editingId !== null || focusAfterEdit.current === null) return;
    const id = focusAfterEdit.current;
    focusAfterEdit.current = null;
    labelButtons.current.get(id)?.focus();
  }, [editingId]);

  const hasActiveRow = rows.some(({ id }) => id === activeId);
  const tabStopId = hasActiveRow ? activeId : (rows[0]?.id ?? null);

  const commit = (nextRows: PillRow[]): void => {
    setRows(nextRows);
    onChange(nextRows.map(({ text }) => text));
  };

  const registerLabelButton = (id: string, node: HTMLButtonElement | null): void => {
    if (node === null) labelButtons.current.delete(id);
    else labelButtons.current.set(id, node);
  };

  /** Puts the focus on the entry after one, or on the add field when it was the last. */
  const focusAfterRow = (id: string): void => {
    const index = rows.findIndex((row) => row.id === id);
    const next = rows[index + 1];
    if (next === undefined) addInputRef.current?.focus();
    else labelButtons.current.get(next.id)?.focus();
  };

  const handleRemove = (id: string): void => {
    // A removed pill takes the focus with it, so hand it on before the pill goes.
    focusAfterRow(id);
    setNote(null);
    commit(rows.filter((row) => row.id !== id));
  };

  const handleEditStart = (id: string): void => {
    setEditingId(id);
    setNote(null);
  };

  const handleEditEnd = (row: PillRow, { text, isByKey }: PillEditResult): void => {
    const trimmed = text?.trim() ?? '';
    const isEmpty = text !== null && trimmed === '';
    const existing =
      text !== null && trimmed !== ''
        ? rows.find((current) => current.id !== row.id && isSpelledLike(current.text, trimmed))
        : undefined;
    // The field makes room for the button again, or the whole pill goes, so the focus needs a place before that.
    if (isByKey && isEmpty) focusAfterRow(row.id);
    else if (isByKey) focusAfterEdit.current = row.id;
    setEditingId(null);
    if (text === null) return;
    if (existing !== undefined) {
      setNote(duplicateNote([{ typed: trimmed, existing: existing.text }]));
      return;
    }
    setNote(null);
    const nextRows = isEmpty
      ? rows.filter(({ id }) => id !== row.id)
      : rows.map((current) => (current.id === row.id ? { ...current, text: trimmed } : current));
    commit(nextRows);
  };

  const handlePillKeyDown = (event: KeyboardEvent<HTMLButtonElement>, row: PillRow): void => {
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      handleRemove(row.id);
      return;
    }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const index = rows.findIndex(({ id }) => id === row.id);
    const neighbour = rows[index + (event.key === 'ArrowRight' ? 1 : -1)];
    if (neighbour !== undefined) labelButtons.current.get(neighbour.id)?.focus();
  };

  const addFromText = (text: string): void => {
    const merged = mergeEntries(
      rows.map(({ text: entry }) => entry),
      text,
      maxLength,
    );
    if (merged.isTooLong) {
      setNote(`An entry has at most ${maxLength} characters.`);
      return;
    }
    setNote(merged.duplicates.length === 0 ? null : duplicateNote(merged.duplicates));
    setNewText('');
    if (merged.entries.length > 0) commit([...rows, ...merged.entries.map(toRow)]);
  };

  const handleNewTextChange = (text: string): void => {
    setNewText(text);
    setNote(null);
  };

  const handleAddKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.nativeEvent.isComposing) return;
    if (event.key !== 'Enter' && event.key !== ',') return;
    event.preventDefault();
    addFromText(newText);
  };

  // A pasted list is split into entries here; left alone, the field would take it as one text.
  const handleAddPaste = (event: ClipboardEvent<HTMLInputElement>): void => {
    event.preventDefault();
    const field = event.currentTarget;
    const start = field.selectionStart ?? newText.length;
    const end = field.selectionEnd ?? start;
    addFromText(
      `${newText.slice(0, start)}${event.clipboardData.getData('text')}${newText.slice(end)}`,
    );
  };

  const handleAddBlur = (): void => {
    if (newText.trim() !== '') addFromText(newText);
  };

  const notInList = (offered?.entries ?? []).filter(
    (entry) => !rows.some(({ text }) => isSpelledLike(text, entry)),
  );

  return (
    <div className="field">
      <span className="field-label" id={labelId}>
        {label}
      </span>
      <div className="pill-input-items">
        {rows.length > 0 && (
          <ul className="pill-input-list" aria-labelledby={labelId}>
            {rows.map((row) => (
              <li key={row.id} className="pill">
                <Pill
                  text={row.text}
                  isEditing={row.id === editingId}
                  isTabStop={row.id === tabStopId}
                  isDisabled={isDisabled}
                  maxLength={maxLength}
                  ref={(node) => registerLabelButton(row.id, node)}
                  onEditStart={() => handleEditStart(row.id)}
                  onEditEnd={(result) => handleEditEnd(row, result)}
                  onRemove={() => handleRemove(row.id)}
                  onKeyDown={(event) => handlePillKeyDown(event, row)}
                  onFocus={() => setActiveId(row.id)}
                />
              </li>
            ))}
          </ul>
        )}
        <input
          ref={addInputRef}
          className="pill-add"
          value={newText}
          disabled={isDisabled}
          placeholder="Add an entry"
          aria-label={`${label}: new entry`}
          onChange={(event) => handleNewTextChange(event.target.value)}
          onKeyDown={handleAddKeyDown}
          onPaste={handleAddPaste}
          onBlur={handleAddBlur}
        />
      </div>
      {offered !== undefined && notInList.length > 0 && (
        <div className="pill-input-offered">
          <span className="pill-input-offered-label">{offered.label}</span>
          <ul className="pill-input-offered-list">
            {notInList.map((entry) => (
              <li key={entry}>
                <button
                  type="button"
                  className="pill-offer"
                  disabled={isDisabled}
                  onClick={() => addFromText(entry)}
                >
                  {entry}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {note !== null && (
        <p className="pill-input-note" role="status">
          {note}
        </p>
      )}
    </div>
  );
};
