import { useState } from 'react';
import { formatBytes, formatDate } from '../../lib/format';
import { DUE_LABELS, describeDue } from '../../lib/maintenance';
import { DOCUMENT_CATEGORY_LABELS, type DocumentUpdate, type StoredFile } from '../../lib/types';
import { List, ListRow, ListText } from '../List';
import { StatusPill } from '../StatusPill';

interface DocumentListProps {
  documents: StoredFile[];
  busy: boolean;
  onUpdate: (doc: StoredFile, input: DocumentUpdate) => Promise<boolean>;
  onDelete: (doc: StoredFile) => void;
}

/** Documents of a vehicle with their expiry date, editable inline. */
export function DocumentList({ documents, busy, onUpdate, onDelete }: DocumentListProps) {
  const [editing, setEditing] = useState<string | null>(null);
  const [date, setDate] = useState('');

  const startEdit = (doc: StoredFile) => {
    setEditing(doc.id);
    setDate(doc.expiresOn ?? '');
  };

  async function save(doc: StoredFile, expiresOn: string | null) {
    if (await onUpdate(doc, { expiresOn })) setEditing(null);
  }

  return (
    <List>
      {documents.map((doc) => (
        <ListRow
          key={doc.id}
          title={
            <a href={doc.url} target="_blank" rel="noreferrer">
              {doc.originalName}
            </a>
          }
          trailing={doc.due && <StatusPill status={`due-${doc.due.status}`} label={DUE_LABELS[doc.due.status]} />}
          wrapActions
          actions={
            <>
              {editing !== doc.id && (
                <button type="button" className="btn btn--small" aria-label={`${doc.expiresOn ? 'Ablaufdatum ändern' : 'Ablaufdatum'} für ${doc.originalName}`} onClick={() => startEdit(doc)}>
                  {doc.expiresOn ? 'Ablaufdatum ändern' : 'Ablaufdatum'}
                </button>
              )}
              <button type="button" className="btn btn--small" disabled={busy} aria-label={`${doc.originalName} löschen`} onClick={() => onDelete(doc)}>
                Löschen
              </button>
            </>
          }
        >
          <ListText>
            {doc.category ? DOCUMENT_CATEGORY_LABELS[doc.category] : 'Sonstiges'} · {formatBytes(doc.sizeBytes)} · {formatDate(doc.createdAt)}
          </ListText>
          {doc.due && doc.expiresOn && editing !== doc.id && (
            <ListText>
              Gültig bis {formatDate(doc.expiresOn)} · {describeDue(doc.due)}
            </ListText>
          )}
          {editing === doc.id && (
            <form
              className="doc__expiry-form"
              onSubmit={(event) => {
                event.preventDefault();
                void save(doc, date || null);
              }}
            >
              <label className="field__label" htmlFor={`expiry-${doc.id}`}>
                Gültig bis
              </label>
              <input id={`expiry-${doc.id}`} className="field__input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              <button type="submit" className="btn btn--small btn--primary" disabled={busy}>
                Speichern
              </button>
              {doc.expiresOn && (
                <button type="button" className="btn btn--small" disabled={busy} onClick={() => void save(doc, null)}>
                  Entfernen
                </button>
              )}
              <button type="button" className="btn btn--small" onClick={() => setEditing(null)}>
                Abbrechen
              </button>
            </form>
          )}
        </ListRow>
      ))}
    </List>
  );
}
