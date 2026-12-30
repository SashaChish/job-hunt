import { ExternalLink } from '@/components/ExternalLink/ExternalLink';
import { isHttpUrl } from '@/core/utils/httpUrl';
import './job-link-list.css';

interface JobLinkListProps {
  links: readonly (readonly [string, string])[];
}

export const JobLinkList = ({ links }: JobLinkListProps) => (
  <ul className="job-link-list">
    {links
      .filter(([, url]) => isHttpUrl(url))
      .map(([board, url]) => (
        <li key={`${board}:${url}`}>
          <ExternalLink href={url}>{links.length > 1 ? board : 'Open'}</ExternalLink>
        </li>
      ))}
  </ul>
);
