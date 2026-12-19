import type { ReactNode } from 'react';
import './button.css';

interface ButtonProps {
  children: ReactNode;
  type: 'button' | 'submit' | 'reset';
  variant?: 'default' | 'quiet';
  isDisabled: boolean;
  /** Only when the visible text does not name the action on its own. */
  ariaLabel?: string;
  onClick?: () => void;
}

export const Button = ({
  children,
  type,
  variant = 'default',
  isDisabled,
  ariaLabel,
  onClick,
}: ButtonProps) => (
  <button
    type={type}
    className={variant === 'quiet' ? 'button button-quiet' : 'button'}
    disabled={isDisabled}
    aria-label={ariaLabel}
    onClick={onClick}
  >
    {children}
  </button>
);
