import type { DueInfo } from '@virage/shared';
import { and, eq, isNotNull } from 'drizzle-orm';
import type { Orm } from './db/client.js';
import { files, reminders, vehicles } from './db/schema.js';
import { compareDue, computeDue, expiryDue } from './maintenance.js';
import { vehicleLabel } from './routes/vehicles.js';

/** Something with a due point: a reminder, or a document that expires. */
export interface DueItem {
  id: string;
  kind: 'reminder' | 'document';
  title: string;
  vehicleId: string;
  vehicleLabel: string;
  due: DueInfo;
  /** Page of the app that shows it. */
  path: string;
  updatedAt: string;
}

/** Everything with a due point across all vehicles, most urgent first. */
export function listDueItems(orm: Orm, today: string): DueItem[] {
  const reminderItems = orm
    .select({ reminder: reminders, vehicle: vehicles })
    .from(reminders)
    .innerJoin(vehicles, eq(reminders.vehicleId, vehicles.id))
    .all()
    .map(
      ({ reminder, vehicle }): DueItem => ({
        id: reminder.id,
        kind: 'reminder',
        title: reminder.title,
        vehicleId: vehicle.id,
        vehicleLabel: vehicleLabel(vehicle),
        due: computeDue(reminder, vehicle.mileageKm, today),
        path: `/vehicles/${vehicle.id}?tab=service`,
        updatedAt: reminder.updatedAt,
      }),
    );
  const documentItems = orm
    .select({ file: files, vehicle: vehicles })
    .from(files)
    .innerJoin(vehicles, eq(files.vehicleId, vehicles.id))
    .where(and(eq(files.kind, 'document'), isNotNull(files.expiresOn)))
    .all()
    .map(
      ({ file, vehicle }): DueItem => ({
        id: file.id,
        kind: 'document',
        title: file.originalName,
        vehicleId: vehicle.id,
        vehicleLabel: vehicleLabel(vehicle),
        due: expiryDue(file.expiresOn!, today),
        path: `/vehicles/${vehicle.id}?tab=data`,
        updatedAt: file.createdAt,
      }),
    );
  return [...reminderItems, ...documentItems].filter(({ due }) => due.nextDate !== null || due.nextKm !== null).sort((a, b) => compareDue(a.due, b.due));
}
