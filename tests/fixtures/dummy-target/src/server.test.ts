import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildServer } from './server.ts';

describe('dummy-target', () => {
  let app: FastifyInstance;

  beforeEach(() => {
    app = buildServer();
  });

  afterEach(async () => {
    await app.close();
  });

  const put = (key: string, payload: object) =>
    app.inject({ method: 'PUT', url: `/control/targets/${key}`, payload });
  const statusOf = async (key: string) => (await app.inject(`/targets/${key}`)).statusCode;

  it('GET /healthz answers 200', async () => {
    expect((await app.inject('/healthz')).statusCode).toBe(200);
  });

  it('switches one target from up to broken and back', async () => {
    expect((await put('a', { mode: 'up' })).statusCode).toBe(204);
    expect(await statusOf('a')).toBe(200);
    await put('a', { mode: 'broken' });
    expect(await statusOf('a')).toBe(500);
    await put('a', { mode: 'up' });
    expect(await statusOf('a')).toBe(200);
  });

  it('keeps targets with different keys apart', async () => {
    await put('a', { mode: 'up' });
    await put('b', { mode: 'broken' });

    expect(await statusOf('a')).toBe(200);
    expect(await statusOf('b')).toBe(500);
  });

  it('answers slowly without holding up another target', async () => {
    await put('slow', { mode: 'slow', delayMs: 200 });
    await put('fast', { mode: 'up' });
    const order: string[] = [];

    await Promise.all([
      statusOf('slow').then((status) => order.push(`slow ${status}`)),
      statusOf('fast').then((status) => order.push(`fast ${status}`)),
    ]);

    expect(order).toEqual(['fast 200', 'slow 200']);
  });

  it('answers 404 for a target that was never switched or was removed', async () => {
    expect(await statusOf('a')).toBe(404);
    await put('a', { mode: 'up' });
    await app.inject({ method: 'DELETE', url: '/control/targets/a' });
    expect(await statusOf('a')).toBe(404);
  });

  it.each([{}, { mode: 'off' }, { mode: 'slow', delayMs: 0 }])(
    'refuses to switch with %j',
    async (payload) => {
      expect((await put('a', payload)).statusCode).toBe(400);
      expect(await statusOf('a')).toBe(404);
    },
  );
});
