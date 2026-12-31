import { estimateFields, idParams, type VehicleValue } from '@virage/shared';
import { asc, eq } from 'drizzle-orm';
import type { Orm } from '../db/client.js';
import { parts, serviceEntries, valueEstimates } from '../db/schema.js';
import { notFound } from '../errors.js';
import { diffFields, recordChange } from '../history.js';
import { newId } from '../ids.js';
import type { App } from '../validation.js';
import { investedUntil, investmentSteps } from '../value.js';
import { requireVehicle } from './vehicles.js';

const LOGGED_FIELDS = Object.keys(estimateFields.shape);

const euro = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });

export async function valueRoutes(app: App, { orm }: { orm: Orm }) {
  /** Investment so far and every estimate with what had been invested by its date. */
  app.get('/api/vehicles/:id/value', { schema: { params: idParams } }, async (request): Promise<VehicleValue> => {
    const vehicle = requireVehicle(orm, request.params.id);
    const input = {
      purchasePriceCents: vehicle.purchasePriceCents,
      purchaseDate: vehicle.purchaseDate,
      parts: orm.select().from(parts).where(eq(parts.vehicleId, vehicle.id)).all(),
      service: orm.select().from(serviceEntries).where(eq(serviceEntries.vehicleId, vehicle.id)).all(),
    };
    const estimates = orm
      .select()
      .from(valueEstimates)
      .where(eq(valueEstimates.vehicleId, vehicle.id))
      .orderBy(asc(valueEstimates.date), asc(valueEstimates.createdAt))
      .all()
      .map((e) => ({ ...e, investedCents: investedUntil(input, e.date).totalCents }));
    return {
      purchasePriceCents: vehicle.purchasePriceCents,
      purchaseDate: vehicle.purchaseDate,
      invested: investedUntil(input),
      investedByDay: investmentSteps(input),
      estimates,
    };
  });

  app.post('/api/vehicles/:id/value-estimates', { schema: { params: idParams, body: estimateFields } }, async (request, reply) => {
    const vehicleId = request.params.id;
    requireVehicle(orm, vehicleId);
    const { date, valueCents, source = null, notes = null } = request.body;
    const row = orm.transaction((tx) => {
      const created = tx
        .insert(valueEstimates)
        .values({ id: newId(), vehicleId, date, valueCents, source: source?.trim() || null, notes: notes?.trim() || null })
        .returning()
        .get();
      recordChange(tx, {
        vehicleId,
        entity: 'value',
        entityId: created.id,
        action: 'create',
        label: euro.format(created.valueCents / 100),
        diff: diffFields(null, created, LOGGED_FIELDS),
      });
      return created;
    });
    return reply.code(201).send(row);
  });

  app.delete('/api/value-estimates/:id', { schema: { params: idParams } }, async (request, reply) => {
    const deleted = orm.transaction((tx) => {
      const row = tx.delete(valueEstimates).where(eq(valueEstimates.id, request.params.id)).returning().get();
      if (row) {
        recordChange(tx, {
          vehicleId: row.vehicleId,
          entity: 'value',
          entityId: row.id,
          action: 'delete',
          label: euro.format(row.valueCents / 100),
          diff: diffFields(row, null, LOGGED_FIELDS),
        });
      }
      return row;
    });
    if (!deleted) throw notFound('value estimate');
    return reply.code(204).send();
  });
}
