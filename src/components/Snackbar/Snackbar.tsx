import { useEffect, useState } from 'react';
import './snackbar.css';

const SNACKBAR_DURATION_MS = 4000;

/** What the snackbar says. A new object shows a new message, also when its text is the same as before. */
export interface SnackbarMessage {
  readonly text: string;
}

interface SnackbarProps {
  message: SnackbarMessage | null;
  onDismiss: () => void;
}

/** A confirmation that appears at the bottom of the window for a few seconds. It takes no focus, and it stays while it is hovered. */
export const Snackbar = ({ message, onDismiss }: SnackbarProps) => {
  const [hoveredMessage, setHoveredMessage] = useState<SnackbarMessage | null>(null);
  const isHovered = message !== null && message === hoveredMessage;

  useEffect(() => {
    if (message === null || isHovered) return undefined;
    const timer = setTimeout(onDismiss, SNACKBAR_DURATION_MS);
    return () => clearTimeout(timer);
  }, [message, isHovered, onDismiss]);

  return (
    <div className="snackbar-region" role="status">
      {message !== null && (
        <div className="snackbar" onMouseEnter={() => setHoveredMessage(message)} onMouseLeave={() => setHoveredMessage(null)}>
          {message.text}
        </div>
      )}
    </div>
  );
};
