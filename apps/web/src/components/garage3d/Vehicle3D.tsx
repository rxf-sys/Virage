import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../lib/api';
import { loadChunk } from '../../lib/chunks';
import { queries } from '../../lib/queries';
import { type Hotspot, PART_STATUS_LABELS, type StoredFile, type Vec3 } from '../../lib/types';
import { useAction } from '../../lib/useAction';
import { ActionMenu } from '../ActionMenu';
import { ErrorNotice } from '../ErrorNotice';
import { FilePicker } from '../FilePicker';
import { List, ListRow, ListText } from '../List';
import { Section } from '../Section';
import { Sheet } from '../Sheet';
import { StatusPill } from '../StatusPill';
import { HotspotForm, type HotspotValues } from './HotspotForm';

// three.js is as large as the rest of the app; it only loads when the scene is opened.
const VehicleScene = lazy(() => loadChunk(() => import('./VehicleScene')));

const MODEL_TYPES = '.glb,model/gltf-binary';

interface Vehicle3DProps {
  vehicleId: string;
  /** Uploaded .glb models of the vehicle, newest first. */
  models: StoredFile[];
  /** Colour of the default car. */
  paint?: string;
}

type Form = { kind: 'create'; position: Vec3 } | { kind: 'edit'; hotspot: Hotspot };

export function Vehicle3D({ vehicleId, models, paint }: Vehicle3DProps) {
  const hotspots = useQuery(queries.vehicleHotspots(vehicleId));
  const parts = useQuery(queries.vehicleParts(vehicleId));
  const [opened, setOpened] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);
  // The form stays while its sheet moves out.
  const [form, setForm] = useState<Form>();
  const [formOpen, setFormOpen] = useState(false);
  const { busy, error, run } = useAction();
  const [modelError, setModelError] = useState<Error>();
  const [modelAttempt, setModelAttempt] = useState(0);

  const model = models[0] ?? null;
  const list = hotspots.data ?? [];
  const selected = list.find((h) => h.id === selectedId) ?? null;

  async function uploadModel([file]: File[]) {
    if (!file) return;
    setModelError(undefined);
    await run(async () => {
      await api.uploadFile(vehicleId, file);
      setOpened(true);
      // The new model replaces the previous ones.
      for (const old of models) await api.deleteFile(old.id);
    });
  }

  async function removeModel() {
    if (!model) return;
    setModelError(undefined);
    await run(() => api.deleteFile(model.id));
  }

  function openForm(next: Form) {
    setPlacing(false);
    setForm(next);
    setFormOpen(true);
  }

  async function create([x, y, z]: Vec3, input: HotspotValues) {
    const created = await api.createHotspot(vehicleId, { ...input, x, y, z });
    setSelectedId(created.id);
  }

  async function remove(id: string) {
    if (await run(() => api.deleteHotspot(id))) setSelectedId(null);
  }

  const draft = formOpen && form?.kind === 'create' ? form.position : null;

  return (
    <Section
      title="3D-Ansicht"
      query={hotspots}
      error={error}
      actions={
        model ? (
          <ActionMenu
            label="Aktionen für das 3D-Modell"
            disabled={busy}
            items={[
              { label: 'Modell ersetzen', upload: { accept: MODEL_TYPES, onFiles: (files) => void uploadModel(files) } },
              {
                label: 'Modell entfernen',
                onAction: () => void removeModel(),
                confirm: { title: 'Modell entfernen?', text: 'Die Datei wird endgültig gelöscht. Danach erscheint das Standardmodell; die Markierungen bleiben.', confirmLabel: 'Entfernen' },
              },
            ]}
          />
        ) : (
          <FilePicker label="3D-Modell hochladen" accept={MODEL_TYPES} disabled={busy} onFiles={uploadModel} />
        )
      }
    >
      <Sheet title={form?.kind === 'edit' ? 'Markierung bearbeiten' : 'Markierung setzen'} isOpen={formOpen} onOpenChange={setFormOpen}>
        {form && (
          <HotspotForm
            initial={form.kind === 'edit' ? form.hotspot : undefined}
            parts={parts.data ?? []}
            onSubmit={(input) => (form.kind === 'edit' ? api.updateHotspot(form.hotspot.id, input) : create(form.position, input))}
          />
        )}
      </Sheet>
      {modelError && (
        <ErrorNotice
          error={new Error(`Das 3D-Modell konnte nicht geladen werden, es wird das Standardmodell gezeigt. (${modelError.message})`)}
          onRetry={() => {
            setModelError(undefined);
            setModelAttempt((n) => n + 1);
          }}
        />
      )}

      <div className={opened ? 'garage3d__layout' : undefined}>
        {opened && (
          <div className={`garage3d__stage${placing ? ' garage3d__stage--placing' : ''}`}>
            <Suspense fallback={<p className="scene-fallback">Lade 3D-Ansicht …</p>}>
              <VehicleScene
                modelUrl={model?.url ?? null}
                modelAttempt={modelAttempt}
                paint={paint}
                hotspots={list}
                selectedId={selectedId}
                draft={draft}
                placing={placing}
                onSelect={setSelectedId}
                onPlace={(position) => openForm({ kind: 'create', position })}
                onModelError={setModelError}
              />
              <AnimatePresence>
                {placing && (
                  <motion.p className="garage3d__hint" role="status" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}>
                    Klicke auf das Fahrzeug, um die Markierung zu setzen.
                  </motion.p>
                )}
              </AnimatePresence>
            </Suspense>
          </div>
        )}

        <div className="garage3d__panel">
          {/* One button for both, so that the focus stays when the scene opens. */}
          <button type="button" className={`btn${placing ? '' : ' btn--primary'}`} onClick={() => (opened ? setPlacing(!placing) : setOpened(true))}>
            {!opened ? '3D-Ansicht öffnen' : placing ? 'Setzen abbrechen' : 'Markierung setzen'}
          </button>

          {hotspots.data?.length === 0 && (
            <p className="muted">Markiere verbaute Teile direkt am Fahrzeug, zum Beispiel Fahrwerk, Bremsen oder Abgasanlage.</p>
          )}
          {list.length > 0 && (
            <List label="Markierungen">
              {list.map((h) => (
                <ListRow
                  key={h.id}
                  leading={<span className={`hotspot-dot${h.id === selectedId ? ' hotspot-dot--active' : ''}`} aria-hidden="true" />}
                  title={h.label}
                  trailing={h.part && <ListText>{PART_STATUS_LABELS[h.part.status]}</ListText>}
                  pressed={h.id === selectedId}
                  onPress={() => {
                    setPlacing(false);
                    setSelectedId(h.id === selectedId ? null : h.id);
                  }}
                />
              ))}
            </List>
          )}

          {selected && (
            <div className="hotspot-detail" aria-label={`Markierung ${selected.label}`} role="group">
              <div className="hotspot-detail__header">
                <h3>{selected.label}</h3>
                <ActionMenu
                  label={`Aktionen für ${selected.label}`}
                  disabled={busy}
                  items={[
                    { label: 'Bearbeiten', onAction: () => openForm({ kind: 'edit', hotspot: selected }) },
                    {
                      label: 'Löschen',
                      onAction: () => void remove(selected.id),
                      confirm: { title: 'Markierung löschen?', text: `„${selected.label}“ wird endgültig gelöscht. Das Teil bleibt erhalten.` },
                    },
                  ]}
                />
              </div>
              {selected.part ? (
                <p className="hotspot-detail__part">
                  <Link to={`/projects/${selected.part.projectId}`}>{selected.part.name}</Link>
                  <StatusPill status={selected.part.status} label={PART_STATUS_LABELS[selected.part.status]} />
                </p>
              ) : (
                <p className="muted">Kein Teil verknüpft</p>
              )}
              {selected.note && <p className="hotspot-detail__note">{selected.note}</p>}
            </div>
          )}
        </div>
      </div>
    </Section>
  );
}
