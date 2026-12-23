import { type AccessKey, accessKeyCreate, type CreatedAccessKey, type GarageState, idParams, type Webhook, webhookFields } from '@virage/shared';
import { asc, eq } from 'drizzle-orm';
import { createAccessKey, requireAccessKey, toKeyDto } from '../accessKeys.js';
import type { Orm } from '../db/client.js';
import { accessKeys, webhooks } from '../db/schema.js';
import { failedElsewhere, notFound } from '../errors.js';
import { garageState } from '../garageState.js';
import { newId } from '../ids.js';
import { todayIso } from '../maintenance.js';
import type { App } from '../validation.js';
import { callWebhook, createChangeFeed, type WebhookSender } from '../webhooks.js';

interface IntegrationRouteOptions {
  orm: Orm;
  sendWebhook: WebhookSender;
  version: string;
}

/** For other systems such as Home Assistant: a state to read with a key, and webhooks that are told about events. */
export async function integrationRoutes(app: App, { orm, sendWebhook, version }: IntegrationRouteOptions) {
  // With or without login: a key says who may read, and it opens nothing else.
  app.get('/api/integrations/state', { config: { public: true } }, async (request): Promise<GarageState> => {
    requireAccessKey(orm, request.headers.authorization);
    return { version, ...garageState(orm, todayIso()) };
  });

  app.get('/api/access-keys', async (): Promise<AccessKey[]> => orm.select().from(accessKeys).orderBy(asc(accessKeys.createdAt)).all().map(toKeyDto));

  app.post('/api/access-keys', { schema: { body: accessKeyCreate } }, async (request, reply): Promise<CreatedAccessKey> => {
    reply.code(201);
    return createAccessKey(orm, request.body.name);
  });

  app.delete('/api/access-keys/:id', { schema: { params: idParams } }, async (request, reply) => {
    const removed = orm.delete(accessKeys).where(eq(accessKeys.id, request.params.id)).returning().get();
    if (!removed) throw notFound('access key');
    return reply.code(204).send();
  });

  app.get('/api/webhooks', async (): Promise<Webhook[]> => orm.select().from(webhooks).orderBy(asc(webhooks.createdAt)).all());

  app.post('/api/webhooks', { schema: { body: webhookFields } }, async (request, reply): Promise<Webhook> => {
    reply.code(201);
    return orm
      .insert(webhooks)
      .values({ id: newId(), ...request.body })
      .returning()
      .get();
  });

  app.post('/api/webhooks/:id/test', { schema: { params: idParams } }, async (request, reply) => {
    const hook = orm.select().from(webhooks).where(eq(webhooks.id, request.params.id)).get();
    if (!hook) throw notFound('webhook');
    const problem = await callWebhook(orm, sendWebhook, hook, { event: 'test' });
    if (problem) throw failedElsewhere(`the address did not take the message: ${problem}`);
    return reply.code(204).send();
  });

  app.delete('/api/webhooks/:id', { schema: { params: idParams } }, async (request, reply) => {
    const removed = orm.delete(webhooks).where(eq(webhooks.id, request.params.id)).returning().get();
    if (!removed) throw notFound('webhook');
    return reply.code(204).send();
  });
}

/** Sends what a request added to the change log. The answer to the request does not wait for it. */
export function announceChanges(app: App, orm: Orm, sendWebhook: WebhookSender) {
  const feed = createChangeFeed(orm, sendWebhook);
  app.addHook('onResponse', async (request) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') feed.deliver();
  });
  app.addHook('onClose', () => feed.finished());
}
