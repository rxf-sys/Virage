import { api } from '../../lib/api';
import type { DocumentCategory, StoredFile } from '../../lib/types';
import { useAction } from '../../lib/useAction';
import { DocumentForm } from '../documents/DocumentForm';
import { DocumentList } from '../documents/DocumentList';
import { EmptyNote } from '../EmptyState';
import { Section } from '../Section';
import { SheetButton } from '../Sheet';

/** Data tab: PDFs around the car, with a category and an optional expiry date. */
export function VehicleDocuments({ vehicleId, documents }: { vehicleId: string; documents: StoredFile[] }) {
  const { busy, error, run } = useAction();

  async function upload(files: File[], category: DocumentCategory) {
    for (const file of files) await api.uploadFile(vehicleId, file, category);
  }

  return (
    <Section
      title="Dokumente"
      error={error}
      actions={
        <SheetButton label="Dokument hochladen">
          <DocumentForm onSubmit={upload} />
        </SheetButton>
      }
    >
      {documents.length === 0 ? (
        <EmptyNote icon="document">
          Noch keine Dokumente. Lege hier Fahrzeugschein, Gutachten, Versicherung, Rechnungen und Prüfberichte als PDF ab. Mit Ablaufdatum
          erscheinen sie rechtzeitig unter „Fällig“.
        </EmptyNote>
      ) : (
        <DocumentList
          documents={documents}
          busy={busy}
          onExpiryChange={(doc, expiresOn) => api.updateDocument(doc.id, { expiresOn })}
          onDelete={(doc) => void run(() => api.deleteFile(doc.id))}
        />
      )}
    </Section>
  );
}
