import { STATUS_CODES } from 'node:http';
import type { FastifyError, FastifyInstance } from 'fastify';

/** An answer other than success. Routes throw it; the message goes to the client. */
export class HttpError extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'HttpError';
  }
}

export const notFound = (what: string) => new HttpError(404, `${what} not found`);
export const badRequest = (message: string) => new HttpError(400, message);
/** Another system failed. Not 502: from this server, the app takes that as a server that cannot be reached. */
export const failedElsewhere = (message: string) => new HttpError(424, message);
export const conflict = (message: string) => new HttpError(409, message);

/** Gives every failed request the same JSON shape. Details of unexpected errors only go to the log. */
export function registerErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler<FastifyError>((error, request, reply) => {
    const status = error.statusCode ?? 500;
    if (status < 500) {
      request.log.info({ err: error }, 'request refused');
      return reply.code(status).send({ error: STATUS_CODES[status], message: error.message });
    }
    request.log.error({ err: error }, 'request failed');
    return reply.code(status).send({ error: STATUS_CODES[status], message: 'the server could not process the request, see its log' });
  });
}
