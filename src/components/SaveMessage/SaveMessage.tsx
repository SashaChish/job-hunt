import './save-message.css';

export interface MessageState {
  readonly text: string;
  readonly isError: boolean;
}

interface SaveMessageProps {
  state: MessageState | null;
}

/** How a save went: a quiet line when it worked, an alert when it did not. */
export const SaveMessage = ({ state }: SaveMessageProps) => {
  if (state === null) return null;
  return (
    <p className={state.isError ? 'save-message save-message-error' : 'save-message'} role={state.isError ? 'alert' : 'status'}>
      {state.text}
    </p>
  );
};
