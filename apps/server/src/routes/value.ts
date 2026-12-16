import { asc, eq } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Orm } from '../db/client.js';
import { parts, serviceEntries, valueEstimates, vehicles } from '../db/schema.js';
import { diffFields, recordChange } from '../history.js';
import { newId } from '../ids.js';
import { investedUntil } from '../value.js';

const estimateProperties = {
  date: { type: 'string', format: 'date' },
  valueCents: { type: 'integer', minimum: 0, maximum: 100_000_000 },
  source: { anyOf: [{ type: 'string', maxLength: 120 }, { type: 'null' }] },
  notes: { anyOf: [{ type: 'string', maxLength: 5000 }, { type: 'null' }] },
} as const;

const LOGGED_FIELDS = Object.keys(estimateProperties);

interface EstimateInput {
  date: string;
  valueCents: number;
  source?: string | null;
  notes?: string | null;
}

const euro = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const notFound = (reply: FastifyReply, what: string) => reply.code(404).send({ error: 'Not Found', message: `${what} not found` });

export async function valueRoutes(app: FastifyInstance, { orm }: { orm: Orm }) {
  /** Investment so far and every estimate with what had been invested by its date. */
  app.get<{ Params: { id: string } }>('/api/vehicles/:id/value', async (request, reply) => {
    const vehicle = orm.select().from(vehicles).where(eq(vehicles.id, request.params.id)).get();
    if (!vehicle) return notFound(reply, 'vehicle');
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
      estimates,
    };
  });

  app.post<{ Params: { id: string }; Body: EstimateInput }>(
    '/api/vehicles/:id/value-estimates',
    {
      schema: {
        body: { type: 'object', required: ['date', 'valueCents'], additionalProperties: false, properties: estimateProperties },
      },
    },
    async (request, reply) => {
      const vehicleId = request.params.id;
      if (!orm.select({ id: vehicles.id }).from(vehicles).where(eq(vehicles.id, vehicleId)).get()) return notFound(reply, 'vehicle');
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
    },
  );

  app.delete<{ Params: { id: string } }>('/api/value-estimates/:id', async (request, reply) => {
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
    if (!deleted) return notFound(reply, 'value estimate');
    return reply.code(204).send();
  });
}
