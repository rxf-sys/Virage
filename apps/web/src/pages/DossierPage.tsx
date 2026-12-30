import { useQuery } from '@tanstack/react-query';
import { useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { DossierDocument, type DossierOptions } from '../components/dossier/DossierDocument';
import { DossierOptionsPanel } from '../components/dossier/DossierOptionsPanel';
import { ErrorNotice } from '../components/ErrorNotice';
import { PageHeader } from '../components/PageHeader';
import { hideInDossier } from '../lib/dossierPrivacy';
import { type Dossier, queries } from '../lib/queries';
import { useCompactLayout } from '../lib/useMediaQuery';

/** Vehicle record: master data, build, service history and documents. For paper, as PDF, or as a file to send. */
export function DossierPage() {
  const { id = '' } = useParams();
  const dossier = useQuery(queries.dossier(id));

  if (dossier.error && !dossier.data) {
    return (
      <div className="page">
        <ErrorNotice error={dossier.error} onRetry={dossier.refetch} />
        <Link to={`/vehicles/${id}`}>Zum Fahrzeug</Link>
      </div>
    );
  }
  if (!dossier.data) return <p className="muted">Lade Fahrzeugakte …</p>;
  return <DossierView key={id} dossier={dossier.data} />;
}

const PRINT_LABEL = 'Drucken oder als PDF sichern';

/** The title photo and as many others as make a file that can still be sent by mail. */
const DEFAULT_PHOTOS = 8;

function photosOf({ vehicle, files }: Dossier) {
  const photos = files.filter((file) => file.kind === 'photo');
  return [...photos.filter((file) => file.id === vehicle.coverFileId), ...photos.filter((file) => file.id !== vehicle.coverFileId)];
}

function DossierView({ dossier }: { dossier: Dossier }) {
  const photos = photosOf(dossier);
  const [options, setOptions] = useState<DossierOptions>({
    hidePlate: false,
    hideVin: false,
    photos: photos.slice(0, DEFAULT_PHOTOS).map((photo) => photo.id),
  });
  const shown = useMemo(() => hideInDossier(dossier, options), [dossier, options]);
  const article = useRef<HTMLElement>(null);
  const compact = useCompactLayout();

  return (
    <div className="page page--narrow">
      <PageHeader
        back={{ to: `/vehicles/${dossier.vehicle.id}`, label: 'Fahrzeug' }}
        title="Fahrzeugakte"
        actions={
          <button type="button" className="btn" aria-label={PRINT_LABEL} onClick={() => window.print()}>
            {compact ? 'Drucken' : PRINT_LABEL}
          </button>
        }
      />
      <DossierOptionsPanel vehicle={dossier.vehicle} photos={photos} options={options} onChange={setOptions} article={article} />
      <DossierDocument ref={article} dossier={shown} options={options} />
    </div>
  );
}
