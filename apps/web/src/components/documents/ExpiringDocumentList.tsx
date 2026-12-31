import { Link } from 'react-router';
import { formatDate } from '../../lib/format';
import { DUE_LABELS, describeDue } from '../../lib/maintenance';
import { DOCUMENT_CATEGORY_LABELS, type ExpiringDocument } from '../../lib/types';
import { List, ListRow, ListText } from '../List';
import { StatusPill } from '../StatusPill';
import { VehicleLabel } from '../VehicleLabel';

/** Expiring documents, styled like the reminder list. */
export function ExpiringDocumentList({ documents, showVehicle = true }: { documents: ExpiringDocument[]; showVehicle?: boolean }) {
  return (
    <List label="Ablaufende Dokumente">
      {documents.map((doc) => (
        <ListRow
          key={doc.id}
          overline={showVehicle && <Link to={`/vehicles/${doc.vehicleId}?tab=data`}><VehicleLabel entry={doc} /></Link>}
          title={`${doc.category ? DOCUMENT_CATEGORY_LABELS[doc.category] : 'Dokument'}: ${doc.originalName}`}
          trailing={<StatusPill status={doc.due.status} label={DUE_LABELS[doc.due.status]} />}
        >
          <ListText>
            Gültig bis {formatDate(doc.expiresOn)} · {describeDue(doc.due)}
          </ListText>
        </ListRow>
      ))}
    </List>
  );
}
