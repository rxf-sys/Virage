import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { ErrorNotice } from '../components/ErrorNotice';
import { FilePicker } from '../components/FilePicker';
import { PageHeader } from '../components/PageHeader';
import { VehicleImage } from '../components/VehicleImage';
import { Vehicle3D } from '../components/garage3d/Vehicle3D';
import { ChangeLog } from '../components/vehicle/ChangeLog';
import { VehicleLogs } from '../components/vehicle/VehicleLogs';
import { DocumentList } from '../components/documents/DocumentList';
import { VehiclePerformance } from '../components/vehicle/VehiclePerformance';
import { VehicleFaults } from '../components/faults/VehicleFaults';
import { VehicleFuel } from '../components/vehicle/VehicleFuel';
import { VehicleMaintenance } from '../components/vehicle/VehicleMaintenance';
import { VehicleValue } from '../components/vehicle/VehicleValue';
import { VehicleWishlist } from '../components/vehicle/VehicleWishlist';
import { VehicleProjects } from '../components/vehicle/VehicleProjects';
import { VehicleVersions } from '../components/vehicle/VehicleVersions';
import { api } from '../lib/api';
import { queries } from '../lib/queries';
import { vehicleFacts } from '../lib/facts';
import { vehicleTitle } from '../lib/format';
import { DOCUMENT_CATEGORIES, DOCUMENT_CATEGORY_LABELS, type DocumentCategory } from '../lib/types';

const TABS = [
  ['overview', 'Übersicht'],
  ['build', 'Umbau'],
  ['service', 'Wartung'],
  ['fuel', 'Tanken'],
  ['logs', 'Messfahrten'],
  ['documents', 'Dokumente'],
] as const;
type Tab = (typeof TABS)[number][0];

export function VehiclePage() {
  const { id = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const tab: Tab = TABS.some(([key]) => key === requestedTab) ? (requestedTab as Tab) : 'overview';
  const selectTab = (next: Tab) => setSearchParams(next === 'overview' ? {} : { tab: next }, { replace: true });
  const navigate = useNavigate();
  const vehicle = useQuery(queries.vehicle(id));
  const files = useQuery(queries.vehicleFiles(id));

  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<Error>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [docCategory, setDocCategory] = useState<DocumentCategory>('registration');

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setActionError(undefined);
    try {
      await action();
      return true;
    } catch (error) {
      setActionError(error instanceof Error ? error : new Error(String(error)));
      return false;
    } finally {
      setBusy(false);
    }
  }

  const uploadAll = (list: File[], category?: DocumentCategory) =>
    run(async () => {
      for (const file of list) await api.uploadFile(id, file, category);
    });

  async function deleteVehicle() {
    setBusy(true);
    try {
      await api.deleteVehicle(id);
      navigate('/');
    } catch (error) {
      setActionError(error instanceof Error ? error : new Error(String(error)));
      setBusy(false);
    }
  }

  if (vehicle.error && !vehicle.data) {
    return (
      <div className="page">
        <ErrorNotice error={vehicle.error} onRetry={vehicle.refetch} />
        <Link to="/">Zur Garage</Link>
      </div>
    );
  }
  if (!vehicle.data) return <p className="muted">Lade Fahrzeug …</p>;

  const v = vehicle.data;
  const photos = files.data?.filter((f) => f.kind === 'photo') ?? [];
  const documents = files.data?.filter((f) => f.kind === 'document') ?? [];
  const models = files.data?.filter((f) => f.kind === 'model') ?? [];

  return (
    <div className="page">
      <PageHeader
        eyebrow="Fahrzeug"
        title={vehicleTitle(v)}
        description={[v.engineCode, v.gearbox, v.colorName, v.licensePlate].filter(Boolean).join(' · ') || undefined}
        actions={
          <div className="actions">
            <Link to={`/vehicles/${v.id}/dossier`} className="btn">
              Fahrzeugakte
            </Link>
            <Link to={`/vehicles/${v.id}/edit`} className="btn">
              Bearbeiten
            </Link>
            <button type="button" className="btn" onClick={() => setConfirmDelete(true)} disabled={busy}>
              Löschen
            </button>
          </div>
        }
      />

      <AnimatePresence>
        {confirmDelete && (
          <motion.div
            className="notice notice--danger"
            role="alertdialog"
            aria-label="Fahrzeug löschen"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
          >
            <span>Fahrzeug mit allen Fotos und Dokumenten endgültig löschen?</span>
            <div className="actions">
              <button type="button" className="btn" onClick={() => setConfirmDelete(false)}>
                Abbrechen
              </button>
              <button type="button" className="btn btn--danger" onClick={deleteVehicle} disabled={busy}>
                Endgültig löschen
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {actionError && <ErrorNotice error={actionError} />}

      <div className="segmented vehicle-tabs" role="tablist" aria-label="Bereiche">
        {TABS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            id={`tab-${key}`}
            aria-selected={tab === key}
            aria-controls="vehicle-panel"
            className="segmented__item"
            onClick={() => selectTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      <div id="vehicle-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="page">
        {tab === 'overview' && (
          <>
            <div className="vehicle-layout">
              <section className="card vehicle-hero" aria-label="Fahrzeugbild">
                <VehicleImage vehicle={v} alt={v.sideViewFileId ? `2D-Ansicht ${vehicleTitle(v)}` : `Titelbild ${vehicleTitle(v)}`} />
                <div className="vehicle-hero__actions">
                  <FilePicker
                    label={v.sideViewFileId ? '2D-Ansicht ersetzen' : '2D-Ansicht hochladen'}
                    accept="image/png,image/webp,image/jpeg"
                    small
                    disabled={busy}
                    onFiles={([file]) => run(() => api.uploadSideView(v.id, file!))}
                  />
                  {v.sideViewFileId && (
                    <button type="button" className="btn btn--small" disabled={busy} onClick={() => run(() => api.deleteFile(v.sideViewFileId!))}>
                      2D-Ansicht entfernen
                    </button>
                  )}
                </div>
              </section>
              <section className="card facts" aria-labelledby="facts-heading">
                <h2 id="facts-heading">Stammdaten</h2>
                <dl>
                  {vehicleFacts(v).map(([label, value]) => (
                    <div key={label} className="facts__row">
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
                {v.notes && <p className="facts__notes">{v.notes}</p>}
              </section>
            </div>

            <Vehicle3D vehicleId={v.id} models={models} />
            <section className="card section" aria-labelledby="photos-heading">
              <div className="section__header">
                <h2 id="photos-heading">Fotos</h2>
                <FilePicker label="Fotos hochladen" accept="image/jpeg,image/png,image/webp,image/heic" multiple disabled={busy} onFiles={(list) => uploadAll(list)} />
              </div>
              {files.error && <ErrorNotice error={files.error} onRetry={files.refetch} />}
              {photos.length === 0 ? (
                <p className="muted">Noch keine Fotos. Das erste Foto wird automatisch zum Titelbild.</p>
              ) : (
                <ul className="photo-grid">
                  {photos.map((photo) => (
                    <li key={photo.id} className="photo">
                      <img src={photo.url} alt={photo.originalName} loading="lazy" />
                      {photo.id === v.coverFileId && <span className="badge">Titelbild</span>}
                      <div className="photo__actions">
                        {photo.id !== v.coverFileId && (
                          <button type="button" className="btn btn--small" disabled={busy} onClick={() => run(() => api.setCover(v.id, photo.id))}>
                            Als Titelbild
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn--small"
                          disabled={busy}
                          aria-label={`${photo.originalName} löschen`}
                          onClick={() => run(() => api.deleteFile(photo.id))}
                        >
                          Löschen
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
        {tab === 'build' && (
          <>
            <VehicleProjects vehicleId={v.id} />
            <VehicleWishlist vehicleId={v.id} />
            <VehicleValue vehicleId={v.id} />
            <VehicleVersions vehicleId={v.id} />
            <ChangeLog vehicleId={v.id} />
          </>
        )}
        {tab === 'service' && (
          <>
            <VehicleMaintenance vehicleId={v.id} documents={documents} />
            <VehicleFaults vehicleId={v.id} />
          </>
        )}
        {tab === 'fuel' && <VehicleFuel vehicleId={v.id} />}
        {tab === 'logs' && (
          <>
            <VehicleLogs vehicleId={v.id} />
            <VehiclePerformance vehicleId={v.id} />
          </>
        )}
        {tab === 'documents' && (
          <>
            <section className="card section" aria-labelledby="docs-heading">
              <div className="section__header">
                <h2 id="docs-heading">Dokumente</h2>
                <div className="actions">
                  <label className="select">
                    <span className="visually-hidden">Kategorie</span>
                    <select value={docCategory} onChange={(e) => setDocCategory(e.target.value as DocumentCategory)}>
                      {DOCUMENT_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {DOCUMENT_CATEGORY_LABELS[c]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <FilePicker label="PDF hochladen" accept="application/pdf" multiple disabled={busy} onFiles={(list) => uploadAll(list, docCategory)} />
                </div>
              </div>
              {documents.length === 0 ? (
                <p className="muted">Noch keine Dokumente. Lege hier Fahrzeugschein, Gutachten, Versicherung, Rechnungen und Prüfberichte als PDF ab. Mit Ablaufdatum erscheinen sie rechtzeitig unter „Fällig“.</p>
              ) : (
                <DocumentList
                  documents={documents}
                  busy={busy}
                  onUpdate={(doc, input) => run(() => api.updateDocument(doc.id, input))}
                  onDelete={(doc) => run(() => api.deleteFile(doc.id))}
                />
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
