import { type RefObject, useState } from 'react';
import { type DossierFile, createDossierFile } from '../../lib/dossierFile';
import { saveFile } from '../../lib/saveFile';
import { formatBytes, vehicleTitle } from '../../lib/format';
import { photoSources } from '../../lib/images';
import { isoToday } from '../../lib/maintenance';
import type { StoredFile, Vehicle } from '../../lib/types';
import { useAction } from '../../lib/useAction';
import { ErrorNotice } from '../ErrorNotice';
import type { DossierOptions } from './DossierDocument';

interface DossierOptionsPanelProps {
  vehicle: Vehicle;
  /** All photos to choose from. */
  photos: StoredFile[];
  options: DossierOptions;
  onChange: (options: DossierOptions) => void;
  /** The record on the page, which becomes the file. */
  article: RefObject<HTMLElement | null>;
}

/** "Volkswagen Golf VII" as "volkswagen-golf-vii-2026-12-23.html". */
const fileNameOf = (vehicle: Vehicle) =>
  `${
    vehicleTitle(vehicle)
      .normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'virage'
  }-${isoToday()}.html`;

/** Decides what the record shows and makes a file of it. */
export function DossierOptionsPanel({ vehicle, photos, options, onChange, article }: DossierOptionsPanelProps) {
  const { busy, error, run } = useAction();
  // Belongs to the options it was made with: after a change, there is none.
  const [created, setCreated] = useState<DossierFile & { options: DossierOptions }>();
  const current = created?.options === options ? created : undefined;

  const togglePhoto = (id: string) => {
    const chosen = options.photos.includes(id) ? options.photos.filter((other) => other !== id) : [...options.photos, id];
    onChange({ ...options, photos: photos.map((photo) => photo.id).filter((other) => chosen.includes(other)) });
  };
  const create = () => run(async () => setCreated({ ...(await createDossierFile(article.current!, `Fahrzeugakte ${vehicleTitle(vehicle)}`, fileNameOf(vehicle))), options }));

  return (
    <section className="card section dossier-options" aria-labelledby="dossier-options-title">
      <h2 id="dossier-options-title">Weitergeben</h2>
      <p className="muted">Eine Datei mit Fotos, die sich in jedem Browser öffnen lässt, zum Beispiel für einen Käufer. Dein Server bleibt privat.</p>
      {(vehicle.licensePlate || vehicle.vin) && (
        <div className="dossier-options__checks">
          {vehicle.licensePlate && (
            <label className="checkbox">
              <input type="checkbox" checked={options.hidePlate} onChange={(e) => onChange({ ...options, hidePlate: e.target.checked })} />
              Kennzeichen ausblenden
            </label>
          )}
          {vehicle.vin && (
            <label className="checkbox">
              <input type="checkbox" checked={options.hideVin} onChange={(e) => onChange({ ...options, hideVin: e.target.checked })} />
              FIN ausblenden
            </label>
          )}
        </div>
      )}
      {photos.length > 0 && (
        <>
          <div className="dossier-options__photos" role="group" aria-label="Fotos auswählen">
            {photos.map((photo, index) => (
              <button
                key={photo.id}
                type="button"
                className="dossier-options__photo"
                aria-label={`Foto ${index + 1}`}
                aria-pressed={options.photos.includes(photo.id)}
                onClick={() => togglePhoto(photo.id)}
              >
                <img {...photoSources(photo.id, '120px')} alt="" loading="lazy" />
              </button>
            ))}
          </div>
          <p className="muted">
            {options.photos.length} von {photos.length} Fotos dabei. Achte auf Kennzeichen im Bild, sie werden nicht unkenntlich gemacht.
          </p>
        </>
      )}
      {error && <ErrorNotice error={error} />}
      {current ? (
        <CreatedFile {...current} />
      ) : (
        <div>
          <button type="button" className="btn btn--primary" disabled={busy} onClick={() => void create()}>
            {busy ? 'Erstelle …' : 'Datei erstellen'}
          </button>
        </div>
      )}
    </section>
  );
}

/** Saving and sharing are a second step, because browsers only allow them right after a tap. */
function CreatedFile({ file, missingPhotos }: DossierFile) {
  const { busy, error, run } = useAction();
  const canShare = navigator.canShare?.({ files: [file] }) ?? false;

  const share = () =>
    run(() =>
      navigator.share({ files: [file] }).catch((cause: unknown) => {
        // Closing the share sheet is not an error.
        if (!(cause instanceof DOMException && cause.name === 'AbortError')) throw cause;
      }),
    );

  return (
    <>
      {error && <ErrorNotice error={error} />}
      <div className="actions" role="status">
        <button type="button" className="btn btn--primary" onClick={() => saveFile(file)}>
          Datei speichern
        </button>
        {canShare && (
          <button type="button" className="btn" disabled={busy} onClick={() => void share()}>
            Teilen
          </button>
        )}
        <span className="muted">{formatBytes(file.size)}</span>
      </div>
      {missingPhotos > 0 && <p className="muted">{missingPhotos === 1 ? 'Ein Foto fehlt' : `${missingPhotos} Fotos fehlen`} darin, weil der Server sie nicht umwandeln konnte.</p>}
    </>
  );
}
