import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { queries } from '../../lib/queries';
import type { ExpiringDocument, StoredFile } from '../../lib/types';
import { ExpiringDocumentList } from '../documents/ExpiringDocumentList';
import { ReminderList } from '../maintenance/ReminderList';
import { Section } from '../Section';

const needsAttention = ({ due }: { due: { status: string } | null }) => due?.status === 'overdue' || due?.status === 'soon';

interface VehicleDueProps {
  vehicleId: string;
  vehicleLabel: string;
  documents: StoredFile[];
}

/** Overview: reminders and documents that need attention now. */
export function VehicleDue({ vehicleId, vehicleLabel, documents }: VehicleDueProps) {
  const reminders = useQuery(queries.vehicleReminders(vehicleId));
  const urgent = reminders.data?.filter(needsAttention) ?? [];
  const expiring = documents.flatMap((doc): ExpiringDocument[] =>
    doc.due && doc.expiresOn && needsAttention(doc) ? [{ ...doc, due: doc.due, expiresOn: doc.expiresOn, vehicleLabel }] : [],
  );
  return (
    <Section title="Fällig" query={reminders}>
      {urgent.length > 0 && <ReminderList reminders={urgent} />}
      {expiring.length > 0 && <ExpiringDocumentList documents={expiring} showVehicle={false} />}
      {reminders.data && urgent.length + expiring.length === 0 && (
        <p className="muted">
          {reminders.data.length > 0 ? (
            'Alles im Plan.'
          ) : (
            <>
              Noch keine Erinnerungen. Lege sie unter <Link to={`/vehicles/${vehicleId}?tab=service`}>Wartung</Link> an.
            </>
          )}
        </p>
      )}
    </Section>
  );
}
