import { useState, type ReactNode } from 'react';
import type { SnackbarAction, SnackbarKind } from '@/core/schemas/snackbarSchema';
import type { SnackbarNotice } from '@/core/state/snackbarSlice';
import { SNACKBAR_DURATION_MS } from '@/core/constants/limits';
import { useAppStore } from '@/core/state';
import './snackbar.css';

/* Every kind has a sign of its own: a notice never rests on colour alone. */
const SIGNS: Record<SnackbarKind, ReactNode> = {
  info: (
    <>
      <circle cx="7" cy="3.9" r="0.9" fill="currentColor" stroke="none" />
      <path d="M7 6.6v3.8" />
    </>
  ),
  success: <path d="M3.5 7.4l2.3 2.3 4.7-5.2" />,
  warning: (
    <>
      <path d="M7 3.4v4.2" />
      <circle cx="7" cy="10.4" r="0.9" fill="currentColor" stroke="none" />
    </>
  ),
  danger: <path d="M4.6 4.6l4.8 4.8M9.4 4.6l-4.8 4.8" />,
};

interface SnackbarSignProps {
  kind: SnackbarKind;
}

const SnackbarSign = ({ kind }: SnackbarSignProps) => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 14 14"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {SIGNS[kind]}
  </svg>
);

interface SnackbarActionLinkProps {
  action: SnackbarAction;
}

const SnackbarActionLink = ({ action }: SnackbarActionLinkProps) =>
  'href' in action ? (
    <a href={action.href}>{action.label}</a>
  ) : (
    <button type="button" onClick={() => void action.onSelect()}>
      {action.label}
    </button>
  );

interface SnackbarCardProps {
  notice: SnackbarNotice;
  barOffsetMs: number;
}

/**
 * Holds its own hover and focus, so they end with the notice: a notice dismissed under the mouse sends no
 * mouseleave or blur, and the next one must not start out as hovered.
 */
const SnackbarCard = ({ notice, barOffsetMs }: SnackbarCardProps) => {
  const { message } = notice;
  const { action } = message;
  const dismissNotice = useAppStore((state) => state.dismissNotice);
  const holdNotice = useAppStore((state) => state.holdNotice);
  const resumeNotice = useAppStore((state) => state.resumeNotice);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);

  const handleMouseEnter = (): void => {
    setIsHovered(true);
    holdNotice();
  };

  const handleMouseLeave = (): void => {
    setIsHovered(false);
    if (!isFocused) resumeNotice();
  };

  const handleFocus = (): void => {
    setIsFocused(true);
    holdNotice();
  };

  const handleBlur = (): void => {
    setIsFocused(false);
    if (!isHovered) resumeNotice();
  };

  return (
    <div
      className="snackbar"
      data-kind={message.kind}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onFocus={handleFocus}
      onBlur={handleBlur}
    >
      <span className="snackbar-icon">
        <SnackbarSign kind={message.kind} />
      </span>
      <p className="snackbar-title">{message.title}</p>
      <button type="button" className="snackbar-close" aria-label="Dismiss" onClick={dismissNotice}>
        <svg
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" />
        </svg>
      </button>
      <p className="snackbar-text">{message.text}</p>
      {action !== undefined && (
        <p className="snackbar-action">
          <SnackbarActionLink action={action} />
        </p>
      )}
      <span
        className="snackbar-progress"
        style={{
          animationDuration: `${SNACKBAR_DURATION_MS}ms`,
          animationDelay: `${-barOffsetMs}ms`,
          animationPlayState: notice.isHeld ? 'paused' : 'running',
        }}
      />
    </div>
  );
};

/** The one snackbar of the dashboard, placed by the layout. It shows what the store holds: a notice counts down in the store, also on the page that follows, and takes no focus when it appears. */
export const Snackbar = () => {
  const notice = useAppStore((state) => state.notice);
  // The bar of a notice that comes from the page before starts where its time left puts it. A notice shown here starts full.
  const [carriedOver] = useState(() => {
    const first = useAppStore.getState().notice;
    return first !== null && !first.isHeld
      ? {
          message: first.message,
          barOffsetMs: Math.max(0, SNACKBAR_DURATION_MS - (first.expiresAt - Date.now())),
        }
      : null;
  });
  const barOffsetMs =
    notice !== null && carriedOver !== null && notice.message === carriedOver.message
      ? carriedOver.barOffsetMs
      : 0;

  return (
    <div className="snackbar-region" role="status">
      {notice !== null && <SnackbarCard notice={notice} barOffsetMs={barOffsetMs} />}
    </div>
  );
};
