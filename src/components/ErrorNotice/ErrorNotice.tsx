import { WarningIcon } from '@/components/WarningIcon/WarningIcon';
import './error-notice.css';

interface ErrorNoticeProps {
  text: string;
}

/** Something that keeps a part of the page from working, or went wrong, with the icon the notices of the dashboard use. */
export const ErrorNotice = ({ text }: ErrorNoticeProps) => (
  <p className="notice error-notice" role="alert">
    <WarningIcon />
    <span>{text}</span>
  </p>
);
