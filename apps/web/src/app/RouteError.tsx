import { useEffect, useState } from 'react';
import { useRouteError } from 'react-router';
import { ErrorNotice } from '../components/ErrorNotice';
import { PageHeader } from '../components/PageHeader';
import { ChunkLoadError, mayReload } from '../lib/chunks';

/** Shown in place of a page that crashed or could not be loaded. */
export function RouteError() {
  const error = useRouteError();
  const [reloading] = useState(() => error instanceof ChunkLoadError && mayReload());

  useEffect(() => {
    // The page belongs to an older build than the server: the new one has all its files.
    if (reloading) window.location.reload();
  }, [reloading]);

  if (reloading) return <p className="muted">Lade die neue Version …</p>;
  return (
    <div className="page">
      <PageHeader title="Hier ist etwas schiefgegangen" />
      <ErrorNotice error={error instanceof Error ? error : new Error('Unbekannter Fehler')} onRetry={() => window.location.reload()} />
    </div>
  );
}
