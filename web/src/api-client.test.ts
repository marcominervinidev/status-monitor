import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApiClient, type MonitorInput } from './api-client';

const input: MonitorInput = {
  name: 'Shop',
  url: 'https://shop.example.test/',
  intervalSeconds: 60,
  expectedStatus: 200,
  timeoutSeconds: 5,
  active: true,
};
const monitor = { ...input, id: 'm1', state: 'up', lastCheckedAt: '2026-01-01T00:00:00.000Z' };

describe('api client', () => {
  let requests: Request[];
  let answer: Response;

  beforeEach(() => {
    requests = [];
    vi.stubGlobal('fetch', async (target: string | URL | Request, init?: RequestInit) => {
      requests.push(new Request(target, init));
      return answer;
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const client = createApiClient('http://api.test/api');

  it.each([
    ['listMonitors', () => client.listMonitors(), '/api/monitors'],
    ['listResults', () => client.listResults('m1'), '/api/monitors/m1/results'],
    ['listIncidents', () => client.listIncidents(), '/api/incidents'],
  ])('%s reads from the api', async (_name, call, path) => {
    answer = Response.json([{ id: 'any' }]);

    expect(await call()).toEqual([{ id: 'any' }]);
    expect(requests.map(({ method, url }) => [method, url])).toEqual([
      ['GET', `http://api.test${path}`],
    ]);
  });

  it.each([
    ['createMonitor', () => client.createMonitor(input), 'POST', '/api/monitors'],
    ['updateMonitor', () => client.updateMonitor('m1', input), 'PUT', '/api/monitors/m1'],
  ])('%s sends the monitor as JSON', async (_name, call, expectedMethod, path) => {
    answer = Response.json(monitor);

    expect(await call()).toEqual(monitor);
    expect(requests.map(({ method, url }) => [method, url])).toEqual([
      [expectedMethod, `http://api.test${path}`],
    ]);
    expect(requests[0]?.headers.get('content-type')).toContain('application/json');
    expect(await requests[0]?.json()).toEqual(input);
  });

  it('fails with the message of the api when it refuses the input', async () => {
    answer = Response.json({ message: 'body/url must use http or https' }, { status: 400 });

    await expect(client.createMonitor(input)).rejects.toThrow('body/url must use http or https');
  });

  it('fails with the status when the answer is no JSON', async () => {
    answer = new Response('<h1>Bad Gateway</h1>', { status: 502 });

    await expect(client.listMonitors()).rejects.toThrow('502');
  });
});
