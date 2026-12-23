import { Link } from 'react-router';
import { EmptyState } from '../components/EmptyState';

export function NotFoundPage() {
  return (
    <div className="page">
      <EmptyState
        icon="unknown"
        title="Diese Seite gibt es nicht"
        action={
          <Link to="/" className="btn btn--primary">
            Zur Garage
          </Link>
        }
      >
        Der Link ist veraltet oder falsch geschrieben.
      </EmptyState>
    </div>
  );
}
