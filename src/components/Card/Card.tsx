import type { ReactNode, Ref } from 'react';

interface CardProps {
  title: string;
  count?: number;
  note?: ReactNode;
  className?: string;
  headingRef?: Ref<HTMLHeadingElement>;
  children?: ReactNode;
}

export const Card = ({ title, count, note, className, headingRef, children }: CardProps) => (
  <section className={className === undefined ? 'card' : `card ${className}`}>
    <h2 ref={headingRef} tabIndex={headingRef === undefined ? undefined : -1}>
      {title}
      {count !== undefined && <span className="count">{count}</span>}
    </h2>
    {note !== undefined && <p className="section-note">{note}</p>}
    {children}
  </section>
);
