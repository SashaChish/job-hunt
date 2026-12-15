import type { Status } from '@/core/constants/applicationStatuses';

interface StatusSummaryLink {
  status: Status;
  label: string;
  count: number;
  anchor: string;
}

interface StatusSummaryProps {
  links: readonly StatusSummaryLink[];
}

/** One link per status that has roles; each jumps to its group on the page. */
export const StatusSummary = ({ links }: StatusSummaryProps) => (
  <ul className="status-summary">
    {links.map((link) => (
      <li key={link.status}>
        <a href={link.anchor}>
          {link.label}
          <span className="count">{link.count}</span>
        </a>
      </li>
    ))}
  </ul>
);
