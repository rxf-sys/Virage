import { type ReactNode, useId } from 'react';
import { ErrorNotice } from './ErrorNotice';
import { QueryError } from './QueryError';

interface SectionProps {
  title: string;
  /** Buttons at the end of the heading: one to add something, then the "…" menu. */
  actions?: ReactNode;
  /** The query the section shows; a failed one can be repeated from here. */
  query?: { data?: unknown; error: Error | null; refetch: () => unknown };
  /** A request started from this section that failed. */
  error?: Error;
  children: ReactNode;
}

/** The one surface for a group of content. Lists inside it reach its edges instead of being boxes of their own. */
export function Section({ title, actions, query, error, children }: SectionProps) {
  const id = useId();
  return (
    <section className="card section" aria-labelledby={id}>
      <div className="section__header">
        <h2 id={id}>{title}</h2>
        {actions && <div className="section__actions">{actions}</div>}
      </div>
      {error && <ErrorNotice error={error} />}
      {query && <QueryError query={query} />}
      {children}
    </section>
  );
}
