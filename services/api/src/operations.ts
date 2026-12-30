import type { FastifyInstance } from 'fastify';
import { errorCode } from './errors.js';

export interface OperationsOptions {
  version: string;
  /** One entry per dependency; it resolves when the dependency is usable. */
  checks: Record<string, () => Promise<void>>;
  /** Renders the metrics in the Prometheus text format. */
  metrics: () => Promise<string>;
  /** A dependency that has not answered by then counts as failed. */
  readyTimeoutMs?: number;
}

/** Adds the endpoints for probes, metrics and version. */
export function registerOperations(app: FastifyInstance, options: OperationsOptions): void {
  const { version, checks, metrics, readyTimeoutMs = 2_000 } = options;

  app.get('/healthz', () => ({ status: 'ok' }));

  app.get('/readyz', async (request, reply) => {
    const entries = await Promise.all(
      Object.entries(checks).map(async ([name, check]) => {
        try {
          await within(readyTimeoutMs, check());
          return [name, 'ok'] as const;
        } catch (error) {
          // The message may contain an address with credentials, the code does not.
          request.log.warn({ dependency: name, code: errorCode(error) }, 'dependency not ready');
          return [name, 'failed'] as const;
        }
      }),
    );
    const ready = entries.every(([, state]) => state === 'ok');
    return reply
      .code(ready ? 200 : 503)
      .send({ status: ready ? 'ok' : 'unavailable', checks: Object.fromEntries(entries) });
  });

  app.get('/metrics', async (_request, reply) =>
    reply.type('text/plain; version=0.0.4; charset=utf-8').send(await metrics()),
  );

  app.get('/version', () => ({ version }));
}

async function within(timeoutMs: number, work: Promise<void>): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error('timed out')), timeoutMs);
  });
  try {
    await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
