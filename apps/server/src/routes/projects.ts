import { asc, desc, eq, sql } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Db, Orm } from '../db/client.js';
import {
  PART_CATEGORIES,
  PART_STATUSES,
  PROJECT_STATUSES,
  parts,
  type PartRow,
  projects,
  type ProjectRow,
  vehicles,
} from '../db/schema.js';
import { createVersion, diffFields, recordChange } from '../history.js';
import { newId } from '../ids.js';
import { vehicleLabel } from './vehicles.js';

const now = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

const nullableString = (maxLength: number) => ({
  anyOf: [{ type: 'string', maxLength }, { type: 'null' }],
});
const nullableInt = (minimum: number, maximum: number) => ({
  anyOf: [{ type: 'integer', minimum, maximum }, { type: 'null' }],
});

const projectProperties = {
  title: { type: 'string', minLength: 1, maxLength: 120 },
  description: nullableString(5000),
  status: { type: 'string', enum: PROJECT_STATUSES },
  budgetCents: nullableInt(0, 100_000_000),
} as const;

const partProperties = {
  name: { type: 'string', minLength: 1, maxLength: 120 },
  brand: nullableString(60),
  partNumber: nullableString(60),
  category: { type: 'string', enum: PART_CATEGORIES },
  status: { type: 'string', enum: PART_STATUSES },
  priceCents: nullableInt(0, 100_000_000),
  quantity: { type: 'integer', minimum: 1, maximum: 999 },
  needsApproval: { type: 'boolean' },
  installedAt: { anyOf: [{ type: 'string', format: 'date' }, { type: 'null' }] },
  installedMileageKm: nullableInt(0, 3_000_000),
  notes: nullableString(5000),
} as const;

const PROJECT_LOGGED_FIELDS = ['title', 'description', 'status', 'budgetCents'];
export const PART_LOGGED_FIELDS = Object.keys(partProperties);

type ProjectInput = Partial<Pick<ProjectRow, 'title' | 'description' | 'status' | 'budgetCents'>>;
type PartInput = Partial<Omit<PartRow, 'id' | 'projectId' | 'vehicleId' | 'createdAt' | 'updatedAt'>>;

/** Trims strings and turns blank optional strings into null. */
function clean<T extends Record<string, unknown>>(input: T): T {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    out[key] = typeof value === 'string' ? value.trim() || null : value;
  }
  return out as T;
}

export interface ProjectTotals {
  partCount: number;
  /** Sum of all parts that are not removed. */
  totalCents: number;
  /** Sum of ordered and installed parts. */
  spentCents: number;
}

export function projectTotals(rows: Pick<PartRow, 'status' | 'priceCents' | 'quantity'>[]): ProjectTotals {
  let totalCents = 0;
  let spentCents = 0;
  let partCount = 0;
  for (const part of rows) {
    if (part.status === 'removed') continue;
    const cost = (part.priceCents ?? 0) * part.quantity;
    partCount += 1;
    totalCents += cost;
    if (part.status === 'ordered' || part.status === 'installed') spentCents += cost;
  }
  return { partCount, totalCents, spentCents };
}

const notFound = (reply: FastifyReply, what: string) => reply.code(404).send({ error: 'Not Found', message: `${what} not found` });

const today = () => new Date().toISOString().slice(0, 10);

export async function projectRoutes(app: FastifyInstance, { orm }: { orm: Orm }) {
  const partsOf = (db: Db, projectId: string) =>
    db.select().from(parts).where(eq(parts.projectId, projectId)).orderBy(asc(parts.createdAt), asc(parts.id)).all();

  const summary = (db: Db, project: ProjectRow) => {
    const vehicle = db.select().from(vehicles).where(eq(vehicles.id, project.vehicleId)).get();
    return { ...project, vehicleLabel: vehicle ? vehicleLabel(vehicle) : '', ...projectTotals(partsOf(db, project.id)) };
  };

  const detail = (db: Db, project: ProjectRow) => ({ ...summary(db, project), parts: partsOf(db, project.id) });

  app.get('/api/projects', async () => {
    const rows = orm.select().from(projects).orderBy(desc(projects.updatedAt)).all();
    return rows.map((p) => summary(orm, p));
  });

  app.get<{ Params: { id: string } }>('/api/vehicles/:id/projects', async (request, reply) => {
    const vehicle = orm.select().from(vehicles).where(eq(vehicles.id, request.params.id)).get();
    if (!vehicle) return notFound(reply, 'vehicle');
    const rows = orm
      .select()
      .from(projects)
      .where(eq(projects.vehicleId, vehicle.id))
      .orderBy(desc(projects.updatedAt))
      .all();
    return rows.map((p) => summary(orm, p));
  });

  app.get<{ Params: { id: string } }>('/api/vehicles/:id/parts', async (request, reply) => {
    const vehicle = orm.select({ id: vehicles.id }).from(vehicles).where(eq(vehicles.id, request.params.id)).get();
    if (!vehicle) return notFound(reply, 'vehicle');
    return orm.select().from(parts).where(eq(parts.vehicleId, vehicle.id)).orderBy(asc(parts.name)).all();
  });

  app.post<{ Params: { id: string }; Body: ProjectInput }>(
    '/api/vehicles/:id/projects',
    {
      schema: {
        body: { type: 'object', required: ['title'], additionalProperties: false, properties: projectProperties },
      },
    },
    async (request, reply) => {
      const input = clean(request.body);
      if (!input.title) return reply.code(400).send({ error: 'Bad Request', message: 'title must not be blank' });
      const vehicleId = request.params.id;
      if (!orm.select().from(vehicles).where(eq(vehicles.id, vehicleId)).get()) return notFound(reply, 'vehicle');
      const project = orm.transaction((tx) => {
        const row = tx
          .insert(projects)
          .values({ ...input, title: input.title!, id: newId(), vehicleId, completedAt: input.status === 'done' ? now : null })
          .returning()
          .get();
        recordChange(tx, {
          vehicleId,
          entity: 'project',
          entityId: row.id,
          action: 'create',
          label: row.title,
          diff: diffFields(null, row, PROJECT_LOGGED_FIELDS),
        });
        return row;
      });
      return reply.code(201).send(detail(orm, project));
    },
  );

  app.get<{ Params: { id: string } }>('/api/projects/:id', async (request, reply) => {
    const project = orm.select().from(projects).where(eq(projects.id, request.params.id)).get();
    if (!project) return notFound(reply, 'project');
    return detail(orm, project);
  });

  app.patch<{ Params: { id: string }; Body: ProjectInput }>(
    '/api/projects/:id',
    {
      schema: {
        body: { type: 'object', minProperties: 1, additionalProperties: false, properties: projectProperties },
      },
    },
    async (request, reply) => {
      const input = clean(request.body);
      if (input.title === null) return reply.code(400).send({ error: 'Bad Request', message: 'title must not be blank' });
      const result = orm.transaction((tx) => {
        const before = tx.select().from(projects).where(eq(projects.id, request.params.id)).get();
        if (!before) return undefined;
        const completing = input.status === 'done' && before.status !== 'done';
        const reopening = input.status !== undefined && input.status !== 'done' && before.status === 'done';
        const after = tx
          .update(projects)
          .set({
            ...input,
            updatedAt: now,
            ...(completing ? { completedAt: now } : {}),
            ...(reopening ? { completedAt: null } : {}),
          })
          .where(eq(projects.id, before.id))
          .returning()
          .get();
        recordChange(tx, {
          vehicleId: after.vehicleId,
          entity: 'project',
          entityId: after.id,
          action: 'update',
          label: after.title,
          diff: diffFields(before, after, PROJECT_LOGGED_FIELDS),
        });
        // Completing a project freezes the resulting build as a new version.
        const version = completing
          ? createVersion(tx, after.vehicleId, { label: after.title, projectId: after.id })
          : undefined;
        return { project: after, version };
      });
      if (!result) return notFound(reply, 'project');
      return { ...detail(orm, result.project), createdVersion: result.version ?? null };
    },
  );

  app.delete<{ Params: { id: string } }>('/api/projects/:id', async (request, reply) => {
    const deleted = orm.transaction((tx) => {
      const row = tx.delete(projects).where(eq(projects.id, request.params.id)).returning().get();
      if (row) {
        recordChange(tx, {
          vehicleId: row.vehicleId,
          entity: 'project',
          entityId: row.id,
          action: 'delete',
          label: row.title,
          diff: diffFields(row, null, PROJECT_LOGGED_FIELDS),
        });
      }
      return row;
    });
    if (!deleted) return notFound(reply, 'project');
    return reply.code(204).send();
  });

  app.post<{ Params: { id: string }; Body: PartInput }>(
    '/api/projects/:id/parts',
    {
      schema: {
        body: { type: 'object', required: ['name'], additionalProperties: false, properties: partProperties },
      },
    },
    async (request, reply) => {
      const input = clean(request.body);
      if (!input.name) return reply.code(400).send({ error: 'Bad Request', message: 'name must not be blank' });
      const project = orm.select().from(projects).where(eq(projects.id, request.params.id)).get();
      if (!project) return notFound(reply, 'project');
      const part = orm.transaction((tx) => {
        const row = tx
          .insert(parts)
          .values({
            ...input,
            name: input.name!,
            installedAt: input.installedAt ?? (input.status === 'installed' ? today() : null),
            id: newId(),
            projectId: project.id,
            vehicleId: project.vehicleId,
          })
          .returning()
          .get();
        tx.update(projects).set({ updatedAt: now }).where(eq(projects.id, project.id)).run();
        recordChange(tx, {
          vehicleId: row.vehicleId,
          entity: 'part',
          entityId: row.id,
          action: 'create',
          label: row.name,
          diff: diffFields(null, row, PART_LOGGED_FIELDS),
        });
        return row;
      });
      return reply.code(201).send(part);
    },
  );

  app.patch<{ Params: { id: string }; Body: PartInput }>(
    '/api/parts/:id',
    {
      schema: {
        body: { type: 'object', minProperties: 1, additionalProperties: false, properties: partProperties },
      },
    },
    async (request, reply) => {
      const input = clean(request.body);
      if (input.name === null) return reply.code(400).send({ error: 'Bad Request', message: 'name must not be blank' });
      const part = orm.transaction((tx) => {
        const before = tx.select().from(parts).where(eq(parts.id, request.params.id)).get();
        if (!before) return undefined;
        // Installing without a date uses today, so the timeline stays complete.
        const installedAt =
          input.status === 'installed' && before.status !== 'installed' && input.installedAt === undefined && !before.installedAt
            ? { installedAt: today() }
            : {};
        const after = tx
          .update(parts)
          .set({ ...input, ...installedAt, updatedAt: now })
          .where(eq(parts.id, before.id))
          .returning()
          .get();
        tx.update(projects).set({ updatedAt: now }).where(eq(projects.id, after.projectId)).run();
        recordChange(tx, {
          vehicleId: after.vehicleId,
          entity: 'part',
          entityId: after.id,
          action: 'update',
          label: after.name,
          diff: diffFields(before, after, PART_LOGGED_FIELDS),
        });
        return after;
      });
      if (!part) return notFound(reply, 'part');
      return part;
    },
  );

  app.delete<{ Params: { id: string } }>('/api/parts/:id', async (request, reply) => {
    const deleted = orm.transaction((tx) => {
      const row = tx.delete(parts).where(eq(parts.id, request.params.id)).returning().get();
      if (row) {
        tx.update(projects).set({ updatedAt: now }).where(eq(projects.id, row.projectId)).run();
        recordChange(tx, {
          vehicleId: row.vehicleId,
          entity: 'part',
          entityId: row.id,
          action: 'delete',
          label: row.name,
          diff: diffFields(row, null, PART_LOGGED_FIELDS),
        });
      }
      return row;
    });
    if (!deleted) return notFound(reply, 'part');
    return reply.code(204).send();
  });
}
