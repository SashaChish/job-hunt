import { useRef, useState, type FocusEvent, type KeyboardEvent, type Ref } from 'react';

export interface PillEditResult {
  readonly text: string | null;
  /** True when Enter or Escape ended the edit. A blur has moved the focus on by itself, a key has not. */
  readonly isByKey: boolean;
}

interface PillProps {
  text: string;
  isEditing: boolean;
  isTabStop: boolean;
  isDisabled: boolean;
  maxLength?: number;
  ref?: Ref<HTMLButtonElement>;
  onEditStart: () => void;
  onEditEnd: (result: PillEditResult) => void;
  onRemove: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
  onFocus: () => void;
}

export const Pill = ({
  text,
  isEditing,
  isTabStop,
  isDisabled,
  maxLength,
  ref,
  onEditStart,
  onEditEnd,
  onRemove,
  onKeyDown,
  onFocus,
}: PillProps) => {
  const [draft, setDraft] = useState(text);
  const isEndedByKey = useRef(false);

  const handleEditStart = (): void => {
    isEndedByKey.current = false;
    setDraft(text);
    onEditStart();
  };

  const handleEditFocus = (event: FocusEvent<HTMLInputElement>): void => event.target.select();

  // A field that leaves the page can still report a blur, which must not undo an edit that a key has ended.
  const handleEditKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.nativeEvent.isComposing) return;
    if (event.key !== 'Enter' && event.key !== 'Escape') return;
    event.preventDefault();
    isEndedByKey.current = true;
    onEditEnd({ text: event.key === 'Enter' ? draft : null, isByKey: true });
  };

  const handleEditBlur = (): void => {
    if (isEndedByKey.current) return;
    onEditEnd({ text: draft, isByKey: false });
  };

  if (isEditing) {
    return (
      <input
        className="pill-edit"
        value={draft}
        maxLength={maxLength}
        disabled={isDisabled}
        autoFocus
        aria-label={`Edit ${text}`}
        onChange={(event) => setDraft(event.target.value)}
        onFocus={handleEditFocus}
        onBlur={handleEditBlur}
        onKeyDown={handleEditKeyDown}
      />
    );
  }

  return (
    <>
      <button
        type="button"
        ref={ref}
        className="pill-text"
        tabIndex={isTabStop ? 0 : -1}
        disabled={isDisabled}
        aria-label={`Edit ${text}`}
        onClick={handleEditStart}
        onKeyDown={onKeyDown}
        onFocus={onFocus}
      >
        {text}
      </button>
      <button
        type="button"
        className="pill-remove"
        tabIndex={-1}
        disabled={isDisabled}
        aria-label={`Remove ${text}`}
        onClick={onRemove}
      >
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
          <path
            d="M3.8 3.8l6.4 6.4M10.2 3.8l-6.4 6.4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      </button>
    </>
  );
};
