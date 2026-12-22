import { useState } from 'react';
import { formatBytes, formatDate } from '../../lib/format';
import { DUE_LABELS, describeDue } from '../../lib/maintenance';
import { DOCUMENT_CATEGORY_LABELS, type StoredFile } from '../../lib/types';
import { ActionMenu } from '../ActionMenu';
import { List, ListRow, ListText } from '../List';
import { Sheet } from '../Sheet';
import { StatusPill } from '../StatusPill';
import { ExpiryForm } from './ExpiryForm';

interface DocumentListProps {
  documents: StoredFile[];
  busy: boolean;
  onExpiryChange: (doc: StoredFile, expiresOn: string | null) => Promise<unknown>;
  onDelete: (doc: StoredFile) => void;
}

/** Documents of a vehicle with their expiry date. */
export function DocumentList({ documents, busy, onExpiryChange, onDelete }: DocumentListProps) {
  // The document stays while its sheet moves out.
  const [edited, setEdited] = useState<StoredFile>();
  const [open, setOpen] = useState(false);

  return (
    <>
      <List limit={8}>
        {documents.map((doc) => (
          <ListRow
            key={doc.id}
            title={
              <a href={doc.url} target="_blank" rel="noreferrer">
                {doc.originalName}
              </a>
            }
            trailing={doc.due && <StatusPill status={`due-${doc.due.status}`} label={DUE_LABELS[doc.due.status]} />}
            actions={
              <ActionMenu
                label={`Aktionen für ${doc.originalName}`}
                disabled={busy}
                items={[
                  {
                    label: doc.expiresOn ? 'Ablaufdatum ändern' : 'Ablaufdatum festlegen',
                    onAction: () => {
                      setEdited(doc);
                      setOpen(true);
                    },
                  },
                  {
                    label: 'Löschen',
                    onAction: () => onDelete(doc),
                    confirm: { title: 'Dokument löschen?', text: `„${doc.originalName}“ wird endgültig gelöscht.` },
                  },
                ]}
              />
            }
          >
            <ListText>
              {doc.category ? DOCUMENT_CATEGORY_LABELS[doc.category] : 'Sonstiges'} · {formatBytes(doc.sizeBytes)} · {formatDate(doc.createdAt)}
            </ListText>
            {doc.due && doc.expiresOn && (
              <ListText>
                Gültig bis {formatDate(doc.expiresOn)} · {describeDue(doc.due)}
              </ListText>
            )}
          </ListRow>
        ))}
      </List>
      {edited && (
        <Sheet title={edited.originalName} isOpen={open} onOpenChange={setOpen}>
          <ExpiryForm expiresOn={edited.expiresOn} onSubmit={(expiresOn) => onExpiryChange(edited, expiresOn)} />
        </Sheet>
      )}
    </>
  );
}
