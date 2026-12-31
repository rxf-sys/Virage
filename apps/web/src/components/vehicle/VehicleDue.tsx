import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { vehicleTitle } from '../../lib/format';
import { needsAttention } from '../../lib/maintenance';
import { queries } from '../../lib/queries';
import type { ExpiringDocument, StoredFile, Vehicle } from '../../lib/types';
import { ExpiringDocumentList } from '../documents/ExpiringDocumentList';
import { ReminderList } from '../maintenance/ReminderList';
import { EmptyNote } from '../EmptyState';
import { Section } from '../Section';

interface VehicleDueProps {
  vehicle: Vehicle;
  documents: StoredFile[];
}

/** Overview: reminders and documents that need attention now. */
export function VehicleDue({ vehicle, documents }: VehicleDueProps) {
  const reminders = useQuery(queries.vehicleReminders(vehicle.id));
  const tag = { vehicleLabel: vehicleTitle(vehicle), vehiclePlate: vehicle.licensePlate };
  const urgent = reminders.data?.filter(needsAttention) ?? [];
  const expiring = documents.flatMap((doc): ExpiringDocument[] =>
    doc.due && doc.expiresOn && needsAttention(doc) ? [{ ...doc, ...tag, due: doc.due, expiresOn: doc.expiresOn }] : [],
  );
  return (
    <Section title="Fällig" query={reminders}>
      {urgent.length > 0 && <ReminderList reminders={urgent} />}
      {expiring.length > 0 && <ExpiringDocumentList documents={expiring} showVehicle={false} />}
      {reminders.data && urgent.length + expiring.length === 0 && (
        <EmptyNote icon="reminder">
          {reminders.data.length > 0 ? (
            'Alles im Plan.'
          ) : (
            <>
              Noch keine Erinnerungen. Lege sie unter <Link to={`/vehicles/${vehicle.id}?tab=service`}>Wartung</Link> an.
            </>
          )}
        </EmptyNote>
      )}
    </Section>
  );
}
