import {
  idParams,
  type Part,
  partCreate,
  partFields,
  partUpdate,
  projectCreate,
  type ProjectDetail,
  projectFields,
  type ProjectSummary,
  projectUpdate,
  type ShoppingItem,
  type UpdatedProject,
} from '@virage/shared';
import { and, asc, desc, eq, ne, or, sql } from 'drizzle-orm';
import type { Db, Orm } from '../db/client.js';
import { parts, type PartRow, projects, type ProjectRow, vehicles } from '../db/schema.js';
import { notFound } from '../errors.js';
import { createVersion, diffFields, recordChange } from '../history.js';
import { newId } from '../ids.js';
import type { App } from '../validation.js';
import { requireVehicle, vehicleLabel } from './vehicles.js';

const now = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

const PROJECT_LOGGED_FIELDS = Object.keys(projectFields.shape);
export const PART_LOGGED_FIELDS = Object.keys(partFields.shape);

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

/** What is still missing: planned parts of open projects and everything that is on its way. */
export const listShopping = (orm: Orm): ShoppingItem[] =>
  orm
    .select({ part: parts, project: projects, vehicle: vehicles })
    .from(parts)
    .innerJoin(projects, eq(parts.projectId, projects.id))
    .innerJoin(vehicles, eq(parts.vehicleId, vehicles.id))
    .where(or(eq(parts.status, 'ordered'), and(eq(parts.status, 'planned'), ne(projects.status, 'done'))))
    .orderBy(asc(vehicles.createdAt), asc(projects.createdAt), asc(parts.createdAt), asc(parts.id))
    .all()
    .map(({ part, project, vehicle }) => ({ ...part, projectTitle: project.title, vehicleLabel: vehicleLabel(vehicle) }));

const today = () => new Date().toISOString().slice(0, 10);

export async function projectRoutes(app: App, { orm }: { orm: Orm }) {
  const partsOf = (db: Db, projectId: string) =>
    db.select().from(parts).where(eq(parts.projectId, projectId)).orderBy(asc(parts.createdAt), asc(parts.id)).all();

  const summary = (db: Db, project: ProjectRow) => {
    const vehicle = requireVehicle(db, project.vehicleId);
    return { ...project, vehicleLabel: vehicleLabel(vehicle), ...projectTotals(partsOf(db, project.id)) };
  };

  const detail = (db: Db, project: ProjectRow) => ({ ...summary(db, project), parts: partsOf(db, project.id) });

  app.get('/api/projects', async (): Promise<ProjectSummary[]> => {
    const rows = orm.select().from(projects).orderBy(desc(projects.updatedAt)).all();
    return rows.map((p) => summary(orm, p));
  });

  app.get('/api/shopping-list', async (): Promise<ShoppingItem[]> => listShopping(orm));

  app.get('/api/vehicles/:id/projects', { schema: { params: idParams } }, async (request): Promise<ProjectSummary[]> => {
    const vehicle = requireVehicle(orm, request.params.id);
    const rows = orm.select().from(projects).where(eq(projects.vehicleId, vehicle.id)).orderBy(desc(projects.updatedAt)).all();
    return rows.map((p) => summary(orm, p));
  });

  app.get('/api/vehicles/:id/parts', { schema: { params: idParams } }, async (request): Promise<Part[]> => {
    const vehicle = requireVehicle(orm, request.params.id);
    return orm.select().from(parts).where(eq(parts.vehicleId, vehicle.id)).orderBy(asc(parts.name)).all();
  });

  app.post(
    '/api/vehicles/:id/projects',
    { schema: { params: idParams, body: projectCreate } },
    async (request, reply): Promise<ProjectDetail> => {
      const input = request.body;
      const vehicleId = request.params.id;
      requireVehicle(orm, vehicleId);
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
      reply.code(201);
      return detail(orm, project);
    },
  );

  app.get('/api/projects/:id', { schema: { params: idParams } }, async (request): Promise<ProjectDetail> => {
    const project = orm.select().from(projects).where(eq(projects.id, request.params.id)).get();
    if (!project) throw notFound('project');
    return detail(orm, project);
  });

  app.patch('/api/projects/:id', { schema: { params: idParams, body: projectUpdate } }, async (request): Promise<UpdatedProject> => {
    const input = request.body;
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
      const version = completing ? createVersion(tx, after.vehicleId, { label: after.title, projectId: after.id }) : undefined;
      return { project: after, version };
    });
    if (!result) throw notFound('project');
    return { ...detail(orm, result.project), createdVersion: result.version ?? null };
  });

  app.delete('/api/projects/:id', { schema: { params: idParams } }, async (request, reply) => {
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
    if (!deleted) throw notFound('project');
    return reply.code(204).send();
  });

  app.post('/api/projects/:id/parts', { schema: { params: idParams, body: partCreate } }, async (request, reply): Promise<Part> => {
    const input = request.body;
    const project = orm.select().from(projects).where(eq(projects.id, request.params.id)).get();
    if (!project) throw notFound('project');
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
    reply.code(201);
    return part;
  });

  app.patch('/api/parts/:id', { schema: { params: idParams, body: partUpdate } }, async (request): Promise<Part> => {
    const input = request.body;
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
    if (!part) throw notFound('part');
    return part;
  });

  app.delete('/api/parts/:id', { schema: { params: idParams } }, async (request, reply) => {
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
    if (!deleted) throw notFound('part');
    return reply.code(204).send();
  });
}
