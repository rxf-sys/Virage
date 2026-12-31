import { type ReactNode, useId } from 'react';
import { Link } from 'react-router';
import { ErrorNotice } from './ErrorNotice';
import { QueryError } from './QueryError';

interface SectionProps {
  title: string;
  /** The page with more about it. */
  to?: string;
  /** What there is to know about it, in one or two sentences. */
  lead?: ReactNode;
  /** Buttons at the end of the heading: one to add something, then the "…" menu. */
  actions?: ReactNode;
  /** The query the section shows; a failed one can be repeated from here. */
  query?: { data?: unknown; error: Error | null; refetch: () => unknown };
  /** A request started from this section that failed. */
  error?: Error;
  /** Shows only the heading until it is pressed, on phones and for what is rarely needed. */
  folded?: boolean;
  onUnfold?: () => void;
  children: ReactNode;
}

/** A heading with what belongs to it. */
export function Section({ title, to, lead, actions, query, error, folded = false, onUnfold, children }: SectionProps) {
  const id = useId();
  const buttons = actions && <div className="section__actions">{actions}</div>;
  const body = (
    <>
      {error && <ErrorNotice error={error} />}
      {query && <QueryError query={query} />}
      {children}
    </>
  );
  if (folded) {
    return (
      <details className="fold" onToggle={(event) => event.currentTarget.open && onUnfold?.()}>
        <summary>
          <h2>{title}</h2>
        </summary>
        <div className="fold__content">
          {lead && <p className="section__lead">{lead}</p>}
          {buttons}
          {body}
        </div>
      </details>
    );
  }
  return (
    <section className="section" aria-labelledby={id}>
      <div className="section__header">
        <div className="section__heading">
          <h2 id={id}>{to ? <Link to={to}>{title}</Link> : title}</h2>
          {lead && <p className="section__lead">{lead}</p>}
        </div>
        {buttons}
      </div>
      {body}
    </section>
  );
}
