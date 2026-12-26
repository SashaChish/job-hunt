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
          <a href={url} target="_blank" rel="noopener noreferrer">
            {links.length > 1 ? board : 'Open'}
            <span className="new-tab" aria-hidden="true">
              ↗
            </span>
          </a>
        </li>
      ))}
  </ul>
);
