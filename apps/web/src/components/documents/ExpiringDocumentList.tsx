import { Link } from 'react-router';
import { formatDate } from '../../lib/format';
import { DUE_LABELS, describeDue } from '../../lib/maintenance';
import { DOCUMENT_CATEGORY_LABELS, type ExpiringDocument } from '../../lib/types';
import { List, ListRow, ListText } from '../List';
import { StatusPill } from '../StatusPill';

/** Expiring documents across vehicles, styled like the reminder list. */
export function ExpiringDocumentList({ documents }: { documents: ExpiringDocument[] }) {
  return (
    <List label="Ablaufende Dokumente">
      {documents.map((doc) => (
        <ListRow
          key={doc.id}
          overline={<Link to={`/vehicles/${doc.vehicleId}?tab=documents`}>{doc.vehicleLabel}</Link>}
          title={`${doc.category ? DOCUMENT_CATEGORY_LABELS[doc.category] : 'Dokument'}: ${doc.originalName}`}
          trailing={<StatusPill status={`due-${doc.due.status}`} label={DUE_LABELS[doc.due.status]} />}
        >
          <ListText>
            Gültig bis {formatDate(doc.expiresOn)} · {describeDue(doc.due)}
          </ListText>
        </ListRow>
      ))}
    </List>
  );
}
