import { WarningIcon } from '@/components/WarningIcon/WarningIcon';
import './error-notice.css';

interface ErrorNoticeProps {
  text: string;
}

export const ErrorNotice = ({ text }: ErrorNoticeProps) => (
  <p className="notice error-notice" role="alert">
    <WarningIcon />
    <span>{text}</span>
  </p>
);
