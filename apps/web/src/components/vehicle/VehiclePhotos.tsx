import { api } from '../../lib/api';
import { photoSources } from '../../lib/images';
import type { StoredFile } from '../../lib/types';
import { useAction } from '../../lib/useAction';
import { ActionMenu } from '../ActionMenu';
import { EmptyNote } from '../EmptyState';
import { FilePicker } from '../FilePicker';
import { Section } from '../Section';

/** Width of a tile, see .photo-grid. */
const PHOTO_SIZES = '(max-width: 600px) 50vw, 260px';

interface VehiclePhotosProps {
  vehicleId: string;
  photos: StoredFile[];
  coverFileId: string | null;
  folded?: boolean;
}

export function VehiclePhotos({ vehicleId, photos, coverFileId, folded }: VehiclePhotosProps) {
  const { busy, error, run } = useAction();

  const upload = (files: File[]) =>
    void run(async () => {
      for (const file of files) await api.uploadFile(vehicleId, file);
    });

  return (
    <Section
      title="Fotos"
      folded={folded}
      error={error}
      // Without HEIC in the list, iPhones convert their photos to JPEG, which every browser can show.
      actions={<FilePicker label="Fotos hochladen" accept="image/jpeg,image/png,image/webp" multiple disabled={busy} onFiles={upload} />}
    >
      {photos.length === 0 ? (
        <EmptyNote icon="photo">Noch keine Fotos. Das erste wird zum Titelbild der Fahrzeugakte.</EmptyNote>
      ) : (
        <ul className="photo-grid">
          {photos.map((photo) => (
            <li key={photo.id} className="photo">
              <img {...photoSources(photo.id, PHOTO_SIZES)} alt={photo.originalName} loading="lazy" />
              {photo.id === coverFileId && <span className="badge">Titelbild</span>}
              <div className="photo__actions">
                <ActionMenu
                  label={`Aktionen für ${photo.originalName}`}
                  overlay
                  disabled={busy}
                  items={[
                    ...(photo.id === coverFileId ? [] : [{ label: 'Als Titelbild verwenden', onAction: () => void run(() => api.setCover(vehicleId, photo.id)) }]),
                    {
                      label: 'Löschen',
                      onAction: () => void run(() => api.deleteFile(photo.id)),
                      confirm: { title: 'Foto löschen?', text: `„${photo.originalName}“ wird endgültig gelöscht.` },
                    },
                  ]}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
