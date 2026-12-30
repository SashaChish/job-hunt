import { StrokeIcon } from './StrokeIcon';

const CHEVRON_PATHS = {
  left: ['M8.5 3.5 5 7l3.5 3.5'],
  right: ['M5.5 3.5 9 7l-3.5 3.5'],
  down: ['M3.5 5.5 7 9l3.5-3.5'],
  'double-left': ['M7.5 3.5 4 7l3.5 3.5', 'M11.5 3.5 8 7l3.5 3.5'],
  'double-right': ['M6.5 3.5 10 7l-3.5 3.5', 'M2.5 3.5 6 7l-3.5 3.5'],
} as const;

export type ChevronDirection = keyof typeof CHEVRON_PATHS;

interface ChevronIconProps {
  direction: ChevronDirection;
  className?: string;
}

export const ChevronIcon = ({ direction, className }: ChevronIconProps) => (
  <StrokeIcon className={className}>
    {CHEVRON_PATHS[direction].map((line) => (
      <path key={line} d={line} />
    ))}
  </StrokeIcon>
);
