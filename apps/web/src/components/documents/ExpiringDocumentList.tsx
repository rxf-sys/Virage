import { Link } from 'react-router';
import { formatDate } from '../../lib/format';
import { DUE_LABELS, describeDue } from '../../lib/maintenance';
import { DOCUMENT_CATEGORY_LABELS, type ExpiringDocument } from '../../lib/types';
import { StatusPill } from '../StatusPill';

/** Expiring documents across vehicles, styled like the reminder list. */
export function ExpiringDocumentList({ documents }: { documents: ExpiringDocument[] }) {
  return (
    <ul className="reminder-list" aria-label="Ablaufende Dokumente">
      {documents.map((doc) => (
        <li key={doc.id} className={`reminder reminder--${doc.due.status}`}>
          <div className="reminder__main">
            <Link to={`/vehicles/${doc.vehicleId}?tab=documents`} className="reminder__vehicle">
              {doc.vehicleLabel}
            </Link>
            <span className="reminder__title">
              {doc.category ? DOCUMENT_CATEGORY_LABELS[doc.category] : 'Dokument'}: {doc.originalName}
            </span>
            <span className="reminder__meta">
              Gültig bis {formatDate(doc.expiresOn)} · {describeDue(doc.due)}
            </span>
          </div>
          <StatusPill status={`due-${doc.due.status}`} label={DUE_LABELS[doc.due.status]} />
        </li>
      ))}
    </ul>
  );
}
