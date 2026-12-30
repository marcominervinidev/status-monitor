import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildServer,
  type CheckResult,
  type Incident,
  type Monitor,
  type MonitorInput,
  type MonitorStore,
} from './server.js';

class InMemoryStore implements MonitorStore {
  readonly monitors = new Map<string, Monitor>();
  readonly results = new Map<string, CheckResult[]>();
  incidents: Incident[] = [];

  async list() {
    return [...this.monitors.values()];
  }
  async get(id: string) {
    return this.monitors.get(id) ?? null;
  }
  async create(input: MonitorInput) {
    const monitor: Monitor = { ...input, id: randomUUID(), state: 'unknown', lastCheckedAt: null };
    this.monitors.set(monitor.id, monitor);
    return monitor;
  }
  async update(id: string, input: MonitorInput) {
    const existing = this.monitors.get(id);
    if (!existing) return null;
    const monitor = { ...existing, ...input };
    this.monitors.set(id, monitor);
    return monitor;
  }
  async remove(id: string) {
    return this.monitors.delete(id);
  }
  async listResults(id: string) {
    return this.monitors.has(id) ? (this.results.get(id) ?? []) : null;
  }
  async listIncidents() {
    return this.incidents;
  }
}

const valid: MonitorInput = {
  name: 'Shop',
  url: 'https://shop.example.test/health',
  intervalSeconds: 60,
  expectedStatus: 204,
  timeoutSeconds: 10,
  active: false,
};
const unknownId = '00000000-0000-4000-8000-000000000000';

const invalid: [string, Record<string, unknown>, string][] = [
  ['name is missing', { name: undefined }, 'name'],
  ['name is blank', { name: '   ' }, 'name'],
  ['url is missing', { url: undefined }, 'url'],
  ['url is not an address', { url: 'shop' }, 'url'],
  ['url uses ftp', { url: 'ftp://shop.example.test/' }, 'url'],
  ['url uses file', { url: 'file:///etc/hosts' }, 'url'],
  ['interval is missing', { intervalSeconds: undefined }, 'intervalSeconds'],
  ['interval is below 5 s', { intervalSeconds: 4, timeoutSeconds: 1 }, 'intervalSeconds'],
  ['interval is above one day', { intervalSeconds: 86_401 }, 'intervalSeconds'],
  ['timeout is below 1 s', { timeoutSeconds: 0 }, 'timeoutSeconds'],
  ['timeout is above 30 s', { timeoutSeconds: 31 }, 'timeoutSeconds'],
  ['timeout exceeds the interval', { intervalSeconds: 9 }, 'timeoutSeconds'],
  ['expected status is no HTTP status', { expectedStatus: 99 }, 'expectedStatus'],
];

describe('monitors', () => {
  let store: InMemoryStore;
  let app: ReturnType<typeof buildServer>;

  beforeEach(() => {
    store = new InMemoryStore();
    app = buildServer({ version: 'test', checks: {}, metrics: async () => '', store });
  });

  const send = (method: 'POST' | 'PUT', url: string, payload: Record<string, unknown>) =>
    app.inject({ method, url, payload });

  it('creates a monitor and lists it', async () => {
    const created = await send('POST', '/monitors', { ...valid });

    expect(created.statusCode).toBe(201);
    expect(created.json()).toEqual({
      ...valid,
      id: expect.any(String),
      state: 'unknown',
      lastCheckedAt: null,
    });

    const list = await app.inject('/monitors');
    expect(list.statusCode).toBe(200);
    expect(list.json()).toEqual([created.json()]);

    const single = await app.inject(`/monitors/${created.json().id}`);
    expect(single.statusCode).toBe(200);
    expect(single.json()).toEqual(created.json());
  });

  it('fills in status 200, a timeout of 5 s and active when they are left out', async () => {
    const { name, url } = valid;
    const response = await send('POST', '/monitors', { name, url, intervalSeconds: 5 });

    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({ expectedStatus: 200, timeoutSeconds: 5, active: true });
  });

  it.each([
    ['smallest', { intervalSeconds: 5, timeoutSeconds: 1 }],
    ['largest', { intervalSeconds: 86_400, timeoutSeconds: 30 }],
  ])('accepts the %s interval and timeout', async (_case, limits) => {
    expect((await send('POST', '/monitors', { ...valid, ...limits })).statusCode).toBe(201);
  });

  it.each(invalid)('refuses to create when %s', async (_case, change, field) => {
    const response = await send('POST', '/monitors', { ...valid, ...change });

    expect(response.statusCode).toBe(400);
    expect(response.json().message).toContain(field);
    expect(store.monitors.size).toBe(0);
  });

  it('changes a monitor', async () => {
    const { id } = await store.create(valid);
    const changed = { ...valid, name: 'Shop EU', intervalSeconds: 120, active: true };

    const response = await send('PUT', `/monitors/${id}`, changed);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ id, ...changed });
    expect(store.monitors.get(id)).toMatchObject(changed);
  });

  it.each(invalid)('refuses to change when %s', async (_case, change, field) => {
    const before = await store.create(valid);

    const response = await send('PUT', `/monitors/${before.id}`, { ...valid, ...change });

    expect(response.statusCode).toBe(400);
    expect(response.json().message).toContain(field);
    expect(store.monitors.get(before.id)).toEqual(before);
  });

  it('deletes a monitor', async () => {
    const { id } = await store.create(valid);

    expect((await app.inject({ method: 'DELETE', url: `/monitors/${id}` })).statusCode).toBe(204);
    expect(store.monitors.size).toBe(0);
  });

  it('lists the results of a monitor', async () => {
    const { id } = await store.create(valid);
    const failed: CheckResult = {
      id: 'r2',
      checkedAt: '2026-01-01T00:01:00.000Z',
      success: false,
      statusCode: null,
      durationMs: 5000,
      error: 'timeout',
    };
    const succeeded: CheckResult = {
      id: 'r1',
      checkedAt: '2026-01-01T00:00:00.000Z',
      success: true,
      statusCode: 204,
      durationMs: 12,
      error: null,
    };
    store.results.set(id, [failed, succeeded]);

    const response = await app.inject(`/monitors/${id}/results`);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([failed, succeeded]);
  });

  it('lists incidents, both ongoing and ended', async () => {
    const ongoing: Incident = {
      id: 'i2',
      monitorId: 'm1',
      monitorName: 'Shop',
      startedAt: '2026-01-02T00:00:00.000Z',
      endedAt: null,
    };
    store.incidents = [ongoing, { ...ongoing, id: 'i1', endedAt: '2026-01-02T00:05:00.000Z' }];

    const response = await app.inject('/incidents');

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(store.incidents);
  });

  // A bare 404 would also come from a missing route, so the message must name the monitor.
  it.each([
    ['GET', `/monitors/${unknownId}`],
    ['PUT', `/monitors/${unknownId}`],
    ['DELETE', `/monitors/${unknownId}`],
    ['GET', `/monitors/${unknownId}/results`],
  ] as const)('%s %s answers 404 for an unknown monitor', async (method, url) => {
    const response =
      method === 'PUT' ? await send(method, url, { ...valid }) : await app.inject({ method, url });

    expect(response.statusCode).toBe(404);
    expect(response.json().message).toBe('Monitor not found');
  });
});
