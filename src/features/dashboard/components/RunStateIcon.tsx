import type { ReactNode } from 'react';
import type { RunOutcome, RunState } from '@/core/schemas/runSchema';

interface IconFrameProps {
  state: RunOutcome;
  children: ReactNode;
}

const IconFrame = ({ state, children }: IconFrameProps) => (
  <svg
    className="run-state-icon"
    data-state={state}
    width="14"
    height="14"
    viewBox="0 0 14 14"
    aria-hidden="true"
  >
    <circle cx="7" cy="7" r="6" fill="none" stroke="currentColor" strokeWidth="1.5" />
    {children}
  </svg>
);

interface RunStateIconProps {
  state: RunState;
}

export const RunStateIcon = ({ state }: RunStateIconProps) => {
  switch (state) {
    case 'none':
      return null;
    case 'running':
      return (
        <IconFrame state="running">
          <path
            d="M7 3.8V7l2.2 1.6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </IconFrame>
      );
    case 'ok':
      return (
        <IconFrame state="ok">
          <path
            d="M4.2 7.2l1.9 1.9 3.7-4.2"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </IconFrame>
      );
    case 'failed':
      return (
        <IconFrame state="failed">
          <path
            d="M7 3.5v4M7 9.6v1"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </IconFrame>
      );
    case 'interrupted':
      return (
        <IconFrame state="interrupted">
          <path
            d="M4.5 7h5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </IconFrame>
      );
    default: {
      const unhandled: never = state;
      throw new Error(`Unknown run state: ${unhandled}`);
    }
  }
};
