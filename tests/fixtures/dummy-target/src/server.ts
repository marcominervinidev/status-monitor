import { setTimeout as sleep } from 'node:timers/promises';
import Fastify, { LogController, type FastifyBaseLogger, type FastifyInstance } from 'fastify';

type Behaviour = { mode: 'up' } | { mode: 'broken' } | { mode: 'slow'; delayMs: number };

interface Switch {
  mode: Behaviour['mode'];
  delayMs?: number;
}

const DEFAULT_DELAY_MS = 3_000;

const params = {
  type: 'object',
  properties: { key: { type: 'string', pattern: '^[A-Za-z0-9-]{1,64}$' } },
};
const body = {
  type: 'object',
  required: ['mode'],
  properties: {
    mode: { enum: ['up', 'broken', 'slow'] },
    delayMs: { type: 'integer', minimum: 1, maximum: 60_000 },
  },
};

/** Every key is a target of its own, so tests that run at the same time do not meet. */
export function buildServer({ logger }: { logger?: FastifyBaseLogger } = {}): FastifyInstance {
  const targets = new Map<string, Behaviour>();
  const app = Fastify({
    ...(logger && { loggerInstance: logger }),
    logController: new LogController({ disableRequestLogging: true }),
    // A slow answer must not hold up the end of the process.
    forceCloseConnections: true,
  });

  app.get('/healthz', () => ({ status: 'ok' }));

  app.put<{ Params: { key: string }; Body: Switch }>(
    '/control/targets/:key',
    { schema: { params, body } },
    async (request, reply) => {
      const { key } = request.params;
      const { mode, delayMs = DEFAULT_DELAY_MS } = request.body;
      targets.set(key, mode === 'slow' ? { mode, delayMs } : { mode });
      request.log.info({ key, mode }, 'target switched');
      return reply.code(204).send();
    },
  );

  app.delete<{ Params: { key: string } }>(
    '/control/targets/:key',
    { schema: { params } },
    async (request, reply) => {
      targets.delete(request.params.key);
      return reply.code(204).send();
    },
  );

  app.get<{ Params: { key: string } }>('/targets/:key', async (request, reply) => {
    const target = targets.get(request.params.key);
    // Not 200: a target nobody switched must not pass for a reachable one.
    if (!target) return reply.code(404).send({ error: 'unknown target' });
    if (target.mode === 'slow') await sleep(target.delayMs);
    return reply.code(target.mode === 'broken' ? 500 : 200).send({ mode: target.mode });
  });

  return app;
}
