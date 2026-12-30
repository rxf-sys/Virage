import { Link } from 'react-router';
import { PageHeader } from '../components/PageHeader';

export function NotFoundPage() {
  return (
    <div className="page">
      <PageHeader title="Diese Seite gibt es nicht" />
      <section className="empty">
        <p>Der Link ist veraltet oder falsch geschrieben.</p>
        <Link to="/" className="btn btn--primary">
          Zur Garage
        </Link>
      </section>
    </div>
  );
}
