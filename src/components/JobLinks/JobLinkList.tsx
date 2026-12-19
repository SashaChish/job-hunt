import './job-link-list.css';

interface JobLinkListProps {
  links: readonly (readonly [string, string])[];
}

/** One link per board the role was found on; each opens in a new tab. */
export const JobLinkList = ({ links }: JobLinkListProps) => (
  <ul className="job-link-list">
    {links.map(([board, url]) => (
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
