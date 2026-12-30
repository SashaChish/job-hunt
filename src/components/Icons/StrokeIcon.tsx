import type { ReactNode } from 'react';

const VIEW_BOX = '0 0 14 14';

interface StrokeIconProps {
  size?: number;
  strokeWidth?: number;
  className?: string;
  children: ReactNode;
}

export const StrokeIcon = ({
  size = 14,
  strokeWidth = 1.5,
  className,
  children,
}: StrokeIconProps) => (
  <svg
    className={className}
    width={size}
    height={size}
    viewBox={VIEW_BOX}
    fill="none"
    stroke="currentColor"
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);
