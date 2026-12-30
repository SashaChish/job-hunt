import type { ReactNode } from 'react';
import { isHttpUrl } from '@/core/utils/httpUrl';

interface ExternalLinkProps {
  href: string | null | undefined;
  className?: string;
  children: ReactNode;
}

export const ExternalLink = ({ href, className, children }: ExternalLinkProps) => {
  if (!isHttpUrl(href)) return children;
  return (
    <a className={className} href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <span className="new-tab" aria-hidden="true">
        ↗
      </span>
    </a>
  );
};
