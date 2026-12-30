import { createServer, type RequestListener, type Server } from 'node:http';
import { isIP, type AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runCheck } from './check.js';
import type { CheckJob } from './process-job.js';

// Names under .test never exist in DNS (RFC 2606): a check can only reach the
// local server by connecting to the address the injected resolver returned.
const host = 'target.test';

function job(overrides: Partial<CheckJob> = {}): CheckJob {
  return {
    jobId: 'job-1',
    monitorId: 'shop',
    url: `http://${host}/`,
    expectedStatus: 200,
    timeoutSeconds: 4,
    ...overrides,
  };
}

const toLoopback = async (name: string): Promise<string[]> => {
  const literal = name.replace(/^\[|\]$/g, '');
  return [isIP(literal) ? literal : '127.0.0.1'];
};

describe('runCheck without a connection', () => {
  it.each(['ftp://target.test/file', 'file:///etc/hosts', 'gopher://target.test/'])(
    'refuses the protocol of %s, even with private targets allowed',
    async (url) => {
      for (const allowPrivateTargets of [false, true]) {
        const resolve = vi.fn(toLoopback);
        const outcome = await runCheck(job({ url }), { allowPrivateTargets, resolve });

        expect(outcome).toMatchObject({ success: false, statusCode: null });
        expect(outcome.error).toMatch(/protocol/i);
        expect(resolve).not.toHaveBeenCalled();
      }
    },
  );

  it.each([
    'http://127.0.0.1/',
    'http://2130706433/',
    'http://10.0.0.1/',
    'http://169.254.169.254/latest/meta-data/',
    'http://[::1]/',
    'http://[::ffff:127.0.0.1]/',
    'http://localhost/',
    'http://target.test/',
    'https://target.test/',
  ])('refuses the private target %s', async (url) => {
    const outcome = await runCheck(job({ url }), {
      allowPrivateTargets: false,
      resolve: toLoopback,
    });

    expect(outcome).toMatchObject({ success: false, statusCode: null });
    expect(outcome.error).toMatch(/private/i);
  });

  it('reports a name that cannot be resolved', async () => {
    const outcome = await runCheck(job(), {
      allowPrivateTargets: true,
      resolve: async () => {
        throw new Error('getaddrinfo ENOTFOUND target.test');
      },
    });

    expect(outcome).toMatchObject({ success: false, statusCode: null });
    expect(outcome.error).toContain('ENOTFOUND');
  });

  it('applies the timeout to name resolution as well', async () => {
    const outcome = await runCheck(job({ timeoutSeconds: 0.05 }), {
      allowPrivateTargets: true,
      resolve: () => new Promise(() => {}),
    });

    expect(outcome).toMatchObject({ success: false, statusCode: null });
    expect(outcome.error).toMatch(/time(d )?.?out/i);
  });
});

describe('runCheck against a local server', () => {
  let server: Server | undefined;

  afterEach(async () => {
    await stop();
  });

  async function stop(): Promise<void> {
    const running = server;
    server = undefined;
    if (!running) return;
    running.closeAllConnections();
    await new Promise((resolve) => running.close(resolve));
  }

  async function listen(listener: RequestListener): Promise<string> {
    const started = createServer(listener);
    await new Promise<void>((resolve, reject) => {
      started.once('error', reject);
      started.listen(0, '127.0.0.1', resolve);
    });
    server = started;
    return `http://${host}:${(started.address() as AddressInfo).port}/`;
  }

  const allowed = { allowPrivateTargets: true, resolve: toLoopback };

  it.each([200, 404])('succeeds when the target answers the expected status %i', async (status) => {
    const url = await listen((_request, response) => response.writeHead(status).end());

    const outcome = await runCheck(job({ url, expectedStatus: status }), allowed);

    expect(outcome).toEqual({
      success: true,
      statusCode: status,
      durationMs: expect.any(Number),
      error: null,
    });
    expect(outcome.durationMs).toBeGreaterThanOrEqual(0);
  });

  it('fails with a reason when the target answers another status', async () => {
    const url = await listen((_request, response) => response.writeHead(500).end());

    const outcome = await runCheck(job({ url }), allowed);

    expect(outcome).toMatchObject({ success: false, statusCode: 500 });
    expect(outcome.error).toContain('500');
  });

  it.each([
    [200, false],
    [302, true],
  ])('does not follow a redirect (expected status %i)', async (expectedStatus, success) => {
    const paths: (string | undefined)[] = [];
    const url = await listen((request, response) => {
      paths.push(request.url);
      if (request.url === '/') response.writeHead(302, { location: '/elsewhere' });
      response.end();
    });

    const outcome = await runCheck(job({ url, expectedStatus }), allowed);

    expect(outcome).toMatchObject({ success, statusCode: 302 });
    expect(paths).toEqual(['/']);
  });

  it('connects to the resolved address, resolves once and keeps the host name', async () => {
    const hosts: (string | undefined)[] = [];
    const url = await listen((request, response) => {
      hosts.push(request.headers.host);
      response.end();
    });
    const resolve = vi.fn(toLoopback);

    const outcome = await runCheck(job({ url }), { allowPrivateTargets: true, resolve });

    expect(outcome.success).toBe(true);
    expect(resolve).toHaveBeenCalledExactlyOnceWith(host);
    expect(hosts).toEqual([new URL(url).host]);
  });

  it('opens no connection to a private target that is not allowed', async () => {
    let connections = 0;
    const url = await listen((_request, response) => response.end());
    server?.on('connection', () => (connections += 1));

    const outcome = await runCheck(job({ url }), { ...allowed, allowPrivateTargets: false });

    expect(outcome.success).toBe(false);
    expect(connections).toBe(0);
  });

  it('fails when the connection is refused', async () => {
    const url = await listen((_request, response) => response.end());
    await stop();

    const outcome = await runCheck(job({ url }), allowed);

    expect(outcome).toMatchObject({ success: false, statusCode: null });
    expect(outcome.error).toBeTruthy();
  });

  it('gives up after the time limit', async () => {
    const url = await listen(() => {});

    const outcome = await runCheck(job({ url, timeoutSeconds: 0.1 }), allowed);

    expect(outcome).toMatchObject({ success: false, statusCode: null });
    expect(outcome.error).toMatch(/time(d )?.?out/i);
    expect(outcome.durationMs).toBeGreaterThanOrEqual(90);
  });

  it('rejects instead of reporting a failure when it is aborted from outside', async () => {
    const controller = new AbortController();
    const url = await listen(() => controller.abort());

    await expect(
      runCheck(job({ url }), { ...allowed, signal: controller.signal }),
    ).rejects.toThrow();
  });
});
