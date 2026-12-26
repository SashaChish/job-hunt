import type { ReactNode } from 'react';
import './button.css';

interface ButtonProps {
  children: ReactNode;
  type: 'button' | 'submit' | 'reset';
  variant?: 'default' | 'quiet';
  isDisabled: boolean;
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
