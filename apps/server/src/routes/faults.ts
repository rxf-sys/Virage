import { desc, eq } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Orm } from '../db/client.js';
import { faultScans, vehicles } from '../db/schema.js';
import { recordChange } from '../history.js';
import { newId } from '../ids.js';

const codeList = { type: 'array', maxItems: 200, uniqueItems: true, items: { type: 'string', pattern: '^[PCBU][0-3][0-9A-F]{3}$' } } as const;

interface ScanInput {
  action: 'read' | 'clear';
  milOn?: boolean | null;
  stored?: string[];
  pending?: string[];
  source?: string | null;
}

const notFound = (reply: FastifyReply, what: string) => reply.code(404).send({ error: 'Not Found', message: `${what} not found` });

/** History label, e.g. "P0171, P0301" or "keine Fehler". */
function scanLabel(scan: { action: string; stored: string[]; pending: string[] }) {
  if (scan.action === 'clear') return 'Fehlerspeicher gelöscht';
  const codes = [...scan.stored, ...scan.pending];
  return codes.length === 0 ? 'keine Fehler' : codes.join(', ');
}

export async function faultRoutes(app: FastifyInstance, { orm }: { orm: Orm }) {
  const vehicleExists = (id: string) => orm.select({ id: vehicles.id }).from(vehicles).where(eq(vehicles.id, id)).get() !== undefined;

  app.get<{ Params: { id: string } }>('/api/vehicles/:id/fault-scans', async (request, reply) => {
    if (!vehicleExists(request.params.id)) return notFound(reply, 'vehicle');
    return orm
      .select()
      .from(faultScans)
      .where(eq(faultScans.vehicleId, request.params.id))
      .orderBy(desc(faultScans.createdAt))
      .all();
  });

  app.post<{ Params: { id: string }; Body: ScanInput }>(
    '/api/vehicles/:id/fault-scans',
    {
      schema: {
        body: {
          type: 'object',
          required: ['action'],
          additionalProperties: false,
          properties: {
            action: { type: 'string', enum: ['read', 'clear'] },
            milOn: { anyOf: [{ type: 'boolean' }, { type: 'null' }] },
            stored: codeList,
            pending: codeList,
            source: { anyOf: [{ type: 'string', maxLength: 120 }, { type: 'null' }] },
          },
        },
      },
    },
    async (request, reply) => {
      const vehicleId = request.params.id;
      if (!vehicleExists(vehicleId)) return notFound(reply, 'vehicle');
      const { action, milOn = null, stored = [], pending = [], source = null } = request.body;
      const row = orm.transaction((tx) => {
        const created = tx
          .insert(faultScans)
          .values({ id: newId(), vehicleId, action, milOn, stored, pending, source: source?.trim() || null })
          .returning()
          .get();
        recordChange(tx, {
          vehicleId,
          entity: 'fault',
          entityId: created.id,
          action: 'create',
          label: scanLabel(created),
          diff: {},
        });
        return created;
      });
      return reply.code(201).send(row);
    },
  );

  app.delete<{ Params: { id: string } }>('/api/fault-scans/:id', async (request, reply) => {
    const row = orm.delete(faultScans).where(eq(faultScans.id, request.params.id)).returning().get();
    if (!row) return notFound(reply, 'fault scan');
    return reply.code(204).send();
  });
}
