import './pill-link.css';

interface PillLinkProps {
  href: string;
  label: string;
  count: number;
}

export const PillLink = ({ href, label, count }: PillLinkProps) => (
  <a className="pill-link" href={href}>
    {label}
    <span className="count">{count}</span>
  </a>
);
