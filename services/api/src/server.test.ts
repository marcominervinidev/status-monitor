import { describe, expect, it } from 'vitest';
import { buildServer, type MonitorStore } from './server.js';

const ok = async (): Promise<void> => {};
const broken = async (): Promise<void> => {
  throw new Error('connect ECONNREFUSED postgres://monitor:s3cret@db:5432');
};
const hanging = (): Promise<void> => new Promise(() => {});

const unusedStore: MonitorStore = {
  list: async () => [],
  get: async () => null,
  create: async () => {
    throw new Error('not used');
  },
  update: async () => null,
  remove: async () => false,
  listResults: async () => null,
  listIncidents: async () => [],
};

function server(overrides: Partial<Parameters<typeof buildServer>[0]> = {}) {
  return buildServer({
    version: '1.2.3',
    checks: { postgres: ok },
    metrics: async () => '# TYPE demo_total counter\ndemo_total 1\n',
    store: unusedStore,
    ...overrides,
  });
}

describe('operational endpoints', () => {
  it.each([
    ['everything is reachable', { postgres: ok }],
    ['every dependency is down', { postgres: broken }],
  ])('GET /healthz answers 200 when %s', async (_case, checks) => {
    const response = await server({ checks }).inject('/healthz');

    expect(response.statusCode).toBe(200);
  });

  it('GET /readyz answers 200 when every dependency is reachable', async () => {
    const response = await server().inject('/readyz');

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      status: 'ok',
      checks: { postgres: 'ok' },
    });
  });

  it.each([
    ['postgres is down', { postgres: broken }, { postgres: 'failed' }],
    ['postgres hangs', { postgres: hanging }, { postgres: 'failed' }],
  ])('GET /readyz answers 503 and names the dependency when %s', async (_case, checks, expected) => {
    const response = await server({ checks, readyTimeoutMs: 50 }).inject('/readyz');

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({ status: 'unavailable', checks: expected });
  });

  it('GET /readyz recovers once the dependency is back', async () => {
    let reachable = false;
    const app = server({ checks: { postgres: () => (reachable ? ok() : broken()) } });

    expect((await app.inject('/readyz')).statusCode).toBe(503);
    reachable = true;
    expect((await app.inject('/readyz')).statusCode).toBe(200);
  });

  it('GET /metrics answers in the Prometheus text format', async () => {
    const response = await server().inject('/metrics');

    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toMatch(/^text\/plain/);
    expect(response.body).toContain('demo_total 1');
  });

  it('GET /version answers with the configured version', async () => {
    const response = await server().inject('/version');

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ version: '1.2.3' });
  });
});
