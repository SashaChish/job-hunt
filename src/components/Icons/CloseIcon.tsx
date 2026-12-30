import { StrokeIcon } from './StrokeIcon';

interface CloseIconProps {
  size?: number;
}

export const CloseIcon = ({ size }: CloseIconProps) => (
  <StrokeIcon size={size}>
    <path d="M3.8 3.8l6.4 6.4M10.2 3.8l-6.4 6.4" />
  </StrokeIcon>
);
