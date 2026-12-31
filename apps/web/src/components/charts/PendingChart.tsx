import { QueryError } from '../QueryError';
import { Section } from '../Section';

interface PendingChartProps {
  title: string;
  query: Parameters<typeof QueryError>[0]['query'];
}

/** Keeps the place of a chart until its numbers are there. */
export function PendingChart({ title, query }: PendingChartProps) {
  return <Section title={title}>{query.error ? <QueryError query={query} /> : <div className="chart-placeholder" />}</Section>;
}
