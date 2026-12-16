import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { ErrorNotice } from '../components/ErrorNotice';
import { FilePicker } from '../components/FilePicker';
import { PageHeader } from '../components/PageHeader';
import { VehicleSilhouette } from '../components/VehicleSilhouette';
import { Vehicle3D } from '../components/garage3d/Vehicle3D';
import { ChangeLog } from '../components/vehicle/ChangeLog';
import { VehicleLogs } from '../components/vehicle/VehicleLogs';
import { VehicleFuel } from '../components/vehicle/VehicleFuel';
import { VehicleMaintenance } from '../components/vehicle/VehicleMaintenance';
import { VehicleProjects } from '../components/vehicle/VehicleProjects';
import { VehicleVersions } from '../components/vehicle/VehicleVersions';
import { api, fileUrl } from '../lib/api';
import { formatBytes, formatDate, formatNumber, kwToPs, vehicleTitle } from '../lib/format';
import { DOCUMENT_CATEGORIES, DOCUMENT_CATEGORY_LABELS, type DocumentCategory, type Vehicle } from '../lib/types';
import { useAsync } from '../lib/useAsync';

function facts(v: Vehicle): [string, string][] {
  return [
    ['Leistung', v.powerKw ? `${v.powerKw} kW · ${kwToPs(v.powerKw)} PS` : '–'],
    ['Kilometerstand', v.mileageKm !== null ? `${formatNumber(v.mileageKm)} km` : '–'],
    ['Erstzulassung', formatDate(v.firstRegistration)],
    ['Kennzeichen', v.licensePlate ?? '–'],
    ['FIN', v.vin ?? '–'],
    ['HSN / TSN', v.hsn || v.tsn ? `${v.hsn ?? '–'} / ${v.tsn ?? '–'}` : '–'],
    ['Motor', v.engineCode ?? '–'],
    ['Getriebe', v.gearbox ?? '–'],
    ['Farbe', [v.colorName, v.colorCode].filter(Boolean).join(' · ') || '–'],
    ['Leergewicht', v.weightKg !== null ? `${formatNumber(v.weightKg)} kg` : '–'],
  ];
}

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
  const vehicle = useAsync(() => api.getVehicle(id), [id]);
  const files = useAsync(() => api.listFiles(id), [id]);

  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<Error>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [docCategory, setDocCategory] = useState<DocumentCategory>('registration');
  const [historyKey, setHistoryKey] = useState(0);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setActionError(undefined);
    try {
      await action();
      vehicle.reload();
      files.reload();
    } catch (error) {
      setActionError(error instanceof Error ? error : new Error(String(error)));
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

  if (vehicle.error) {
    return (
      <div className="page">
        <ErrorNotice error={vehicle.error} onRetry={vehicle.reload} />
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
              <section className="card vehicle-hero" aria-label="Titelbild">
                {v.coverFileId ? <img src={fileUrl(v.coverFileId)} alt={`Titelbild ${vehicleTitle(v)}`} /> : <VehicleSilhouette />}
              </section>
              <section className="card facts" aria-labelledby="facts-heading">
                <h2 id="facts-heading">Stammdaten</h2>
                <dl>
                  {facts(v).map(([label, value]) => (
                    <div key={label} className="facts__row">
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
                {v.notes && <p className="facts__notes">{v.notes}</p>}
              </section>
            </div>

            <Vehicle3D vehicleId={v.id} models={models} onModelsChanged={files.reload} />
            <section className="card section" aria-labelledby="photos-heading">
              <div className="section__header">
                <h2 id="photos-heading">Fotos</h2>
                <FilePicker label="Fotos hochladen" accept="image/jpeg,image/png,image/webp,image/heic" multiple disabled={busy} onFiles={(list) => uploadAll(list)} />
              </div>
              {files.error && <ErrorNotice error={files.error} onRetry={files.reload} />}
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
            <VehicleVersions vehicleId={v.id} onChanged={() => setHistoryKey((k) => k + 1)} />
            <ChangeLog vehicleId={v.id} refreshKey={historyKey} />
          </>
        )}
        {tab === 'service' && (
          <VehicleMaintenance
            vehicleId={v.id}
            documents={documents}
            onChanged={() => {
              vehicle.reload();
              setHistoryKey((k) => k + 1);
            }}
          />
        )}
        {tab === 'fuel' && (
          <VehicleFuel
            vehicleId={v.id}
            onChanged={() => {
              vehicle.reload();
              setHistoryKey((k) => k + 1);
            }}
          />
        )}
        {tab === 'logs' && <VehicleLogs vehicleId={v.id} onChanged={() => setHistoryKey((k) => k + 1)} />}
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
                <p className="muted">Noch keine Dokumente. Lege hier Fahrzeugschein, Gutachten, Rechnungen und Prüfberichte als PDF ab.</p>
              ) : (
                <ul className="doc-list">
                  {documents.map((doc) => (
                    <li key={doc.id} className="doc">
                      <div className="doc__main">
                        <a href={doc.url} target="_blank" rel="noreferrer" className="doc__name">
                          {doc.originalName}
                        </a>
                        <span className="doc__meta">
                          {doc.category ? DOCUMENT_CATEGORY_LABELS[doc.category] : 'Sonstiges'} · {formatBytes(doc.sizeBytes)} · {formatDate(doc.createdAt)}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="btn btn--small"
                        disabled={busy}
                        aria-label={`${doc.originalName} löschen`}
                        onClick={() => run(() => api.deleteFile(doc.id))}
                      >
                        Löschen
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

          </>
        )}
      </div>
    </div>
  );
}
