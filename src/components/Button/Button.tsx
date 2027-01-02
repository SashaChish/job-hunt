import type { ReactNode } from 'react';
import './button.css';

type ButtonVariant = 'default' | 'quiet';

interface ButtonActionProps {
  children: ReactNode;
  type: 'button' | 'submit' | 'reset';
  variant?: ButtonVariant;
  isDisabled: boolean;
  ariaLabel?: string;
  onClick?: () => void;
}

interface ButtonLinkProps {
  children: ReactNode;
  href: string;
  variant?: ButtonVariant;
  ariaLabel?: string;
}

type ButtonProps = ButtonActionProps | ButtonLinkProps;

export const Button = (props: ButtonProps) => {
  const { children, variant = 'default', ariaLabel } = props;
  const className = variant === 'quiet' ? 'button button-quiet' : 'button';

  if ('href' in props) {
    return (
      <a className={className} href={props.href} aria-label={ariaLabel}>
        {children}
      </a>
    );
  }

  return (
    <button
      type={props.type}
      className={className}
      disabled={props.isDisabled}
      aria-label={ariaLabel}
      onClick={props.onClick}
    >
      {children}
    </button>
  );
};
