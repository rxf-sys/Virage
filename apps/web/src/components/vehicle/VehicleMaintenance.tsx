import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { submitEntry } from '../../lib/outbox';
import { queries } from '../../lib/queries';
import type { StoredFile } from '../../lib/types';
import { useAction } from '../../lib/useAction';
import { ReminderForm } from '../maintenance/ReminderForm';
import { ReminderList } from '../maintenance/ReminderList';
import { ServiceEntryForm } from '../maintenance/ServiceEntryForm';
import { ServiceList } from '../maintenance/ServiceList';
import { EmptyNote } from '../EmptyState';
import { Section } from '../Section';
import { SheetButton } from '../Sheet';

/** Service tab: what is due next. */
export function VehicleReminders({ vehicleId }: { vehicleId: string }) {
  const reminders = useQuery(queries.vehicleReminders(vehicleId));
  const { busy, error, run } = useAction();
  return (
    <Section
      title="Erinnerungen"
      query={reminders}
      error={error}
      actions={
        <SheetButton label="Erinnerung anlegen">
          <ReminderForm onSubmit={(input) => api.createReminder(vehicleId, input)} />
        </SheetButton>
      }
    >
      {reminders.data?.length === 0 && <EmptyNote icon="reminder">Noch keine Erinnerungen, z. B. für HU, Ölwechsel oder DSG-Öl.</EmptyNote>}
      {reminders.data && reminders.data.length > 0 && (
        <ReminderList reminders={reminders.data} busy={busy} onDelete={(r) => void run(() => api.deleteReminder(r.id))} />
      )}
    </Section>
  );
}

/** Service tab: what was done, newest first. */
export function VehicleServiceBook({ vehicleId, documents }: { vehicleId: string; documents: StoredFile[] }) {
  const service = useQuery(queries.vehicleService(vehicleId));
  const { busy, error, run } = useAction();
  return (
    <Section
      title="Wartungsheft"
      query={service}
      error={error}
      actions={
        <SheetButton label="Wartung eintragen">
          <ServiceEntryForm documents={documents} onSubmit={(_, input) => submitEntry(vehicleId, { kind: 'service', input })} />
        </SheetButton>
      }
    >
      {service.data?.length === 0 && <EmptyNote icon="service">Noch keine Einträge im Wartungsheft.</EmptyNote>}
      {service.data && service.data.length > 0 && (
        <ServiceList entries={service.data} busy={busy} onDelete={(e) => void run(() => api.deleteService(e.id))} />
      )}
    </Section>
  );
}
