import { AnimatePresence, motion } from 'motion/react';
import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../lib/api';
import { type HotspotInput, PART_STATUS_LABELS, type StoredFile, type Vec3 } from '../../lib/types';
import { useAsync } from '../../lib/useAsync';
import { ErrorNotice } from '../ErrorNotice';
import { FilePicker } from '../FilePicker';
import { StatusPill } from '../StatusPill';
import { HotspotForm } from './HotspotForm';

// three.js is large; it only loads when a vehicle page is opened.
const VehicleScene = lazy(() => import('./VehicleScene'));

interface Vehicle3DProps {
  vehicleId: string;
  /** Uploaded .glb models of the vehicle, newest first. */
  models: StoredFile[];
  onModelsChanged: () => void;
}

type Mode = { kind: 'view' } | { kind: 'placing' } | { kind: 'create'; position: Vec3 } | { kind: 'edit'; id: string };

export function Vehicle3D({ vehicleId, models, onModelsChanged }: Vehicle3DProps) {
  const hotspots = useAsync(() => api.listHotspots(vehicleId), [vehicleId]);
  const parts = useAsync(() => api.listVehicleParts(vehicleId), [vehicleId]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>({ kind: 'view' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error>();
  const [modelError, setModelError] = useState<Error>();
  const [modelAttempt, setModelAttempt] = useState(0);

  const model = models[0] ?? null;
  const list = hotspots.data ?? [];
  const selected = list.find((h) => h.id === selectedId) ?? null;

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(undefined);
    try {
      await action();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err : new Error(String(err)));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function uploadModel([file]: File[]) {
    if (!file) return;
    setModelError(undefined);
    const ok = await run(async () => {
      await api.uploadFile(vehicleId, file);
      // The new model replaces the previous ones.
      for (const old of models) await api.deleteFile(old.id);
    });
    if (ok) onModelsChanged();
  }

  async function removeModel() {
    if (!model) return;
    setModelError(undefined);
    if (await run(() => api.deleteFile(model.id))) onModelsChanged();
  }

  async function create(input: HotspotInput) {
    if (mode.kind !== 'create') return false;
    const [x, y, z] = mode.position;
    let createdId: string | null = null;
    const ok = await run(async () => {
      createdId = (await api.createHotspot(vehicleId, { ...input, x, y, z })).id;
    });
    if (ok) {
      setMode({ kind: 'view' });
      setSelectedId(createdId);
      hotspots.reload();
    }
    return ok;
  }

  async function update(id: string, input: HotspotInput) {
    const ok = await run(() => api.updateHotspot(id, input));
    if (ok) {
      setMode({ kind: 'view' });
      hotspots.reload();
    }
    return ok;
  }

  async function remove(id: string) {
    if (await run(() => api.deleteHotspot(id))) {
      setSelectedId(null);
      hotspots.reload();
    }
  }

  const placing = mode.kind === 'placing';
  const draft = mode.kind === 'create' ? mode.position : null;

  return (
    <section className="card section garage3d" aria-labelledby="garage3d-heading">
      <div className="section__header">
        <h2 id="garage3d-heading">3D-Ansicht</h2>
        <div className="actions">
          {model && (
            <button type="button" className="btn" disabled={busy} onClick={removeModel}>
              Modell entfernen
            </button>
          )}
          <FilePicker label={model ? 'Modell ersetzen' : '3D-Modell hochladen'} accept=".glb,model/gltf-binary" disabled={busy} onFiles={uploadModel} />
        </div>
      </div>
      {error && <ErrorNotice error={error} />}
      {modelError && (
        <ErrorNotice
          error={new Error(`Das 3D-Modell konnte nicht geladen werden, es wird das Standardmodell gezeigt. (${modelError.message})`)}
          onRetry={() => {
            setModelError(undefined);
            setModelAttempt((n) => n + 1);
          }}
        />
      )}

      <div className="garage3d__layout">
        <div className={`garage3d__stage${placing ? ' garage3d__stage--placing' : ''}`}>
          <Suspense fallback={<p className="scene-fallback">Lade 3D-Ansicht …</p>}>
            <VehicleScene
              modelUrl={model?.url ?? null}
              modelAttempt={modelAttempt}
              hotspots={list}
              selectedId={selectedId}
              draft={draft}
              placing={placing}
              onSelect={setSelectedId}
              onPlace={(position) => setMode({ kind: 'create', position })}
              onModelError={setModelError}
            />
          </Suspense>
          <AnimatePresence>
            {placing && (
              <motion.p className="garage3d__hint" role="status" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}>
                Klicke auf das Fahrzeug, um die Markierung zu setzen.
              </motion.p>
            )}
          </AnimatePresence>
        </div>

        <div className="garage3d__panel">
          {mode.kind === 'create' ? (
            <HotspotForm parts={parts.data ?? []} busy={busy} submitLabel="Markierung speichern" onSubmit={create} onCancel={() => setMode({ kind: 'view' })} />
          ) : mode.kind === 'edit' && selected ? (
            <HotspotForm
              key={selected.id}
              initial={selected}
              parts={parts.data ?? []}
              busy={busy}
              submitLabel="Änderungen speichern"
              onSubmit={(input) => update(selected.id, input)}
              onCancel={() => setMode({ kind: 'view' })}
            />
          ) : (
            <button
              type="button"
              className={`btn${placing ? '' : ' btn--primary'}`}
              onClick={() => setMode(placing ? { kind: 'view' } : { kind: 'placing' })}
            >
              {placing ? 'Setzen abbrechen' : 'Markierung setzen'}
            </button>
          )}

          {selected && mode.kind === 'view' && (
            <div className="hotspot-detail" aria-label={`Markierung ${selected.label}`}>
              <h3>{selected.label}</h3>
              {selected.part ? (
                <p className="hotspot-detail__part">
                  <Link to={`/projects/${selected.part.projectId}`}>{selected.part.name}</Link>
                  <StatusPill status={selected.part.status} label={PART_STATUS_LABELS[selected.part.status]} />
                </p>
              ) : (
                <p className="muted">Kein Teil verknüpft</p>
              )}
              {selected.note && <p className="hotspot-detail__note">{selected.note}</p>}
              <div className="actions">
                <button type="button" className="btn btn--small" onClick={() => setMode({ kind: 'edit', id: selected.id })}>
                  Bearbeiten
                </button>
                <button type="button" className="btn btn--small" disabled={busy} onClick={() => remove(selected.id)}>
                  Löschen
                </button>
              </div>
            </div>
          )}

          {hotspots.error && <ErrorNotice error={hotspots.error} onRetry={hotspots.reload} />}
          {hotspots.data?.length === 0 && mode.kind === 'view' && (
            <p className="muted">Markiere verbaute Teile direkt am Fahrzeug, zum Beispiel Fahrwerk, Bremsen oder Abgasanlage.</p>
          )}
          {list.length > 0 && (
            <ul className="hotspot-list" aria-label="Markierungen">
              {list.map((h) => (
                <li key={h.id}>
                  <button
                    type="button"
                    className={`hotspot-list__item${h.id === selectedId ? ' hotspot-list__item--active' : ''}`}
                    aria-pressed={h.id === selectedId}
                    onClick={() => {
                      setMode({ kind: 'view' });
                      setSelectedId(h.id === selectedId ? null : h.id);
                    }}
                  >
                    <span className="hotspot-list__dot" aria-hidden="true" />
                    <span>{h.label}</span>
                    {h.part && <span className="hotspot-list__meta">{PART_STATUS_LABELS[h.part.status]}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
