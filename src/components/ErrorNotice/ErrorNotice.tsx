import './error-notice.css';

interface ErrorNoticeProps {
  text: string;
}

/** Something that keeps a part of the page from working, or went wrong, with the icon the notices of the dashboard use. */
export const ErrorNotice = ({ text }: ErrorNoticeProps) => (
  <p className="notice error-notice" role="alert">
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <circle cx="7" cy="7" r="6" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M7 3.5v4M7 9.6v1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
    <span>{text}</span>
  </p>
);
