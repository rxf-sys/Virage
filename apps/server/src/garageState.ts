import type { GarageState, GarageStateDue } from '@virage/shared';
import { asc, eq } from 'drizzle-orm';
import { readVehicleCosts } from './costs.js';
import type { Orm } from './db/client.js';
import { fuelEntries, stockItems, vehicles } from './db/schema.js';
import { type DueItem, listDueItems } from './due.js';
import { computeFuelStats } from './fuel.js';
import { listShopping } from './routes/projects.js';
import { vehicleLabel } from './routes/vehicles.js';

const toDue = ({ title, due }: DueItem): GarageStateDue => ({ title, status: due.status, date: due.nextDate, daysLeft: due.daysLeft, kmLeft: due.kmLeft });
const countDue = (items: DueItem[], status: GarageStateDue['status']) => items.filter(({ due }) => due.status === status).length;

/** The numbers worth a sensor. Nothing that identifies the owner, such as plates or VINs. */
export function garageState(orm: Orm, today: string): Omit<GarageState, 'version'> {
  const dueItems = listDueItems(orm, today);
  const shopping = listShopping(orm);
  const year = Number(today.slice(0, 4));

  const states = orm
    .select()
    .from(vehicles)
    .orderBy(asc(vehicles.createdAt), asc(vehicles.id))
    .all()
    .map((vehicle) => {
      const fuel = orm.select().from(fuelEntries).where(eq(fuelEntries.vehicleId, vehicle.id)).all();
      const costs = readVehicleCosts(orm, today, vehicle.id).byYear.find((entry) => entry.year === year);
      const due = dueItems.filter((item) => item.vehicleId === vehicle.id);
      return {
        id: vehicle.id,
        name: vehicleLabel(vehicle),
        mileageKm: vehicle.mileageKm,
        litresPer100Km: computeFuelStats(fuel).avgLitresPer100Km,
        costsThisYear: (costs?.totalCents ?? 0) / 100,
        overdue: countDue(due, 'overdue'),
        dueSoon: countDue(due, 'soon'),
        next: due[0] ? toDue(due[0]) : null,
        due: due.map(toDue),
      };
    });

  return {
    vehicles: states,
    overdue: countDue(dueItems, 'overdue'),
    dueSoon: countDue(dueItems, 'soon'),
    partsToBuy: shopping.filter((part) => part.status === 'planned').length,
    partsOrdered: shopping.filter((part) => part.status === 'ordered').length,
    lowStock: orm.select().from(stockItems).all().filter((item) => item.minAmountMilli !== null && item.amountMilli < item.minAmountMilli).length,
  };
}
