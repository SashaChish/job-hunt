import { useState, type ReactNode } from 'react';
import { CloseIcon } from '@/components/Icons/CloseIcon';
import { StrokeIcon } from '@/components/Icons/StrokeIcon';
import type { SnackbarAction, SnackbarKind } from '@/core/schemas/snackbarSchema';
import type { SnackbarNotice } from '@/core/state/snackbarSlice';
import { SNACKBAR_DURATION_MS } from '@/core/constants/limits';
import { useAppStore } from '@/core/state';
import './snackbar.css';

const SIGN_STROKE_WIDTH = 1.8;
const CLOSE_ICON_SIZE = 16;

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
  <StrokeIcon strokeWidth={SIGN_STROKE_WIDTH}>{SIGNS[kind]}</StrokeIcon>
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

/** Hover and focus end with the card: a notice dismissed under the mouse sends no mouseleave or blur. */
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
        <CloseIcon size={CLOSE_ICON_SIZE} />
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

export const Snackbar = () => {
  const notice = useAppStore((state) => state.notice);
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
