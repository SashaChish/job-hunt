import './save-message.css';

interface SaveMessageProps {
  /** Why a save did not work. Empty while there is nothing to say. */
  text: string;
}

/** Why a save did not work, next to the buttons of a form. A save that worked is confirmed by a Snackbar instead. */
export const SaveMessage = ({ text }: SaveMessageProps) => {
  if (text === '') return null;
  return (
    <p className="save-message" role="alert">
      {text}
    </p>
  );
};
