import { queryError } from '../lib/queryClient';
import { ErrorNotice } from './ErrorNotice';

/** What went wrong with a query, if it is worth telling. */
export function QueryError({ query }: { query: { data?: unknown; error: Error | null; refetch: () => unknown } }) {
  const error = queryError(query);
  return error && <ErrorNotice error={error} onRetry={() => void query.refetch()} />;
}
