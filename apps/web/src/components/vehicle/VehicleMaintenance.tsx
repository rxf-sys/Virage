import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { summarizeService } from '../../lib/maintenance';
import { submitEntry } from '../../lib/outbox';
import { queries } from '../../lib/queries';
import { describePace } from '../../lib/timeline';
import type { StoredFile, Vehicle } from '../../lib/types';
import { expiringOf, upcomingOf } from '../../lib/upcoming';
import { useAction } from '../../lib/useAction';
import { ReminderForm } from '../maintenance/ReminderForm';
import { ServiceEntryForm } from '../maintenance/ServiceEntryForm';
import { ServiceList } from '../maintenance/ServiceList';
import { UpcomingList } from '../maintenance/UpcomingList';
import { EmptyNote } from '../EmptyState';
import { Section } from '../Section';
import { SheetButton } from '../Sheet';

/** Service tab: what comes up next, reminders as well as documents that run out. */
export function VehicleUpcoming({ vehicle, documents }: { vehicle: Vehicle; documents: StoredFile[] }) {
  const reminders = useQuery(queries.vehicleReminders(vehicle.id));
  const timeline = useQuery(queries.vehicleTimeline(vehicle.id));
  const { busy, error, run } = useAction();
  const upcoming = reminders.data && upcomingOf(reminders.data, expiringOf(vehicle, documents));
  const pace = upcoming?.some(({ expectedDate }) => expectedDate !== null) && timeline.data && describePace(timeline.data.kmPerMonth);

  return (
    <Section
      title="Fällig"
      lead={pace && `Prognose mit ${pace}, gerechnet aus den Kilometerständen der letzten zwölf Monate.`}
      query={reminders}
      error={error}
      actions={
        <SheetButton label="Erinnerung anlegen">
          <ReminderForm onSubmit={(input) => api.createReminder(vehicle.id, input)} />
        </SheetButton>
      }
    >
      {upcoming?.length === 0 && <EmptyNote icon="reminder">Noch keine Erinnerungen, z. B. für HU, Ölwechsel oder DSG-Öl.</EmptyNote>}
      {upcoming && upcoming.length > 0 && (
        <UpcomingList items={upcoming} documents={documents} busy={busy} onDelete={(reminder) => void run(() => api.deleteReminder(reminder.id))} />
      )}
    </Section>
  );
}

/** Service tab: what was done, newest first. */
export function VehicleServiceBook({ vehicleId, documents }: { vehicleId: string; documents: StoredFile[] }) {
  const service = useQuery(queries.vehicleService(vehicleId));
  const { busy, error, run } = useAction();
  const entries = service.data ?? [];

  return (
    <Section
      title="Verlauf"
      lead={entries.length > 0 && summarizeService(entries)}
      query={service}
      error={error}
      actions={
        <SheetButton label="Wartung eintragen">
          <ServiceEntryForm documents={documents} onSubmit={(_, input) => submitEntry(vehicleId, { kind: 'service', input })} />
        </SheetButton>
      }
    >
      {service.data?.length === 0 && <EmptyNote icon="service">Noch keine Wartungen eingetragen.</EmptyNote>}
      {entries.length > 0 && <ServiceList entries={entries} busy={busy} onDelete={(entry) => void run(() => api.deleteService(entry.id))} />}
    </Section>
  );
}
