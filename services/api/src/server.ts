import Fastify, {
  LogController,
  type FastifyBaseLogger,
  type FastifyError,
  type FastifyInstance,
} from 'fastify';
import { monitorInputSchema, problemWith } from './monitor-input.js';
import { registerOperations, type OperationsOptions } from './operations.js';

export interface MonitorInput {
  name: string;
  url: string;
  intervalSeconds: number;
  expectedStatus: number;
  timeoutSeconds: number;
  active: boolean;
}

export interface Monitor extends MonitorInput {
  id: string;
  /** Outcome of the latest check, 'unknown' before the first one. */
  state: 'up' | 'down' | 'unknown';
  lastCheckedAt: string | null;
}

export interface CheckResult {
  id: string;
  checkedAt: string;
  success: boolean;
  statusCode: number | null;
  durationMs: number;
  error: string | null;
}

export interface Incident {
  id: string;
  monitorId: string;
  monitorName: string;
  startedAt: string;
  endedAt: string | null;
}

/** Answers null or false when there is no monitor with the given id. */
export interface MonitorStore {
  list(): Promise<Monitor[]>;
  get(id: string): Promise<Monitor | null>;
  create(input: MonitorInput): Promise<Monitor>;
  update(id: string, input: MonitorInput): Promise<Monitor | null>;
  remove(id: string): Promise<boolean>;
  /** Latest first. */
  listResults(id: string): Promise<CheckResult[] | null>;
  /** Ongoing first, then latest first. */
  listIncidents(): Promise<Incident[]>;
}

export interface ServerOptions extends OperationsOptions {
  store: MonitorStore;
  logger?: FastifyBaseLogger;
}

interface ById {
  Params: { id: string };
}
interface WithInput {
  Body: MonitorInput;
}

const PROBES = ['/healthz', '/readyz', '/metrics', '/version'];

export function buildServer({ store, logger, ...operations }: ServerOptions): FastifyInstance {
  const app = Fastify({
    ...(logger && { loggerInstance: logger }),
    logController: new LogController({
      disableRequestLogging: (request) => PROBES.includes(request.url),
    }),
    // Refuse a value of the wrong type instead of converting it.
    ajv: { customOptions: { coerceTypes: false } },
  });

  app.setErrorHandler<FastifyError>((error, request, reply) => {
    if (error.statusCode && error.statusCode < 500) return reply.send(error);
    // Details of a failure, such as addresses of the database, stay in the log.
    request.log.error({ err: error }, 'request failed');
    return reply.code(500).send({
      statusCode: 500,
      error: 'Internal Server Error',
      message: 'Internal server error',
    });
  });

  registerOperations(app, operations);

  app.get('/monitors', () => store.list());

  app.post<WithInput>(
    '/monitors',
    { schema: { body: monitorInputSchema }, preHandler: checkInput },
    async (request, reply) => reply.code(201).send(await store.create(request.body)),
  );

  app.get<ById>('/monitors/:id', async (request) => found(await store.get(request.params.id)));

  app.put<ById & WithInput>(
    '/monitors/:id',
    { schema: { body: monitorInputSchema }, preHandler: checkInput },
    async (request) => found(await store.update(request.params.id, request.body)),
  );

  app.delete<ById>('/monitors/:id', async (request, reply) => {
    if (!(await store.remove(request.params.id))) throw notFound();
    return reply.code(204).send();
  });

  app.get<ById>('/monitors/:id/results', async (request) =>
    found(await store.listResults(request.params.id)),
  );

  app.get('/incidents', () => store.listIncidents());

  return app;
}

/** Rules a JSON schema cannot express. */
async function checkInput(request: { body: unknown }): Promise<void> {
  const problem = problemWith(request.body as MonitorInput);
  if (problem) throw httpError(400, problem);
}

function found<T>(value: T | null): T {
  if (value === null) throw notFound();
  return value;
}

const notFound = (): Error => httpError(404, 'Monitor not found');

function httpError(statusCode: number, message: string): Error {
  return Object.assign(new Error(message), { statusCode });
}
