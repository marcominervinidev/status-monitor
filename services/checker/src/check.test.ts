import { createServer, type RequestListener, type Server } from 'node:http';
import {
  createServer as createTcpServer,
  isIP,
  Socket,
  type AddressInfo,
  type Server as TcpServer,
} from 'node:net';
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

describe('runCheck with a private IPv4 address inside an IPv6 address', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    'http://[::127.0.0.1]/',
    'http://[64:ff9b::7f00:1]/',
    'http://[64:ff9b::a9fe:a9fe]/',
    'http://[2002:7f00:1::]/',
  ])('refuses %s without opening a connection', async (url) => {
    // Counts attempts and keeps every one of them off the network.
    const connect = vi.spyOn(Socket.prototype, 'connect').mockImplementation(function (
      this: Socket,
    ) {
      return this.destroy(new Error('connection attempted'));
    });

    const outcome = await runCheck(job({ url }), {
      allowPrivateTargets: false,
      resolve: toLoopback,
    });

    expect(connect).not.toHaveBeenCalled();
    expect(outcome).toMatchObject({ success: false, statusCode: null });
    expect(outcome.error).toMatch(/private/i);
  });
});

describe('runCheck against a target that tries to hold on to it', () => {
  type Answer = (socket: Socket) => void;

  const switchProtocols: Answer = (socket) =>
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n',
    );
  const silence: Answer = () => {};
  const repeat =
    (first: string, next: string): Answer =>
    (socket) => {
      socket.write(first);
      const timer = setInterval(() => socket.write(next), 10);
      socket.once('close', () => clearInterval(timer));
    };
  const dripHeaders = repeat('HTTP/1.1 200 OK\r\nX-Drip: ', 'a');
  const earlyHints = repeat('', 'HTTP/1.1 103 Early Hints\r\nLink: </a.css>\r\n\r\n');
  const endlessBody = repeat('HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\n\r\n', 'a');

  const withoutStatus: [string, string, Answer][] = [
    ['accepts the connection and stays silent', 'http', silence],
    ['never answers the TLS handshake', 'https', silence],
    ['sends its headers drop by drop', 'http', dripHeaders],
    ['sends interim answers without end', 'http', earlyHints],
  ];

  let server: TcpServer | undefined;
  let sockets: Set<Socket>;
  let connections: number;

  afterEach(async () => {
    const running = server;
    server = undefined;
    if (!running) return;
    for (const socket of sockets) socket.destroy();
    await new Promise((resolve) => running.close(resolve));
  });

  /** A bare TCP server: it can break the rules an HTTP server would keep. */
  async function listen(scheme: string, answer: Answer): Promise<string> {
    sockets = new Set();
    connections = 0;
    const started = createTcpServer((socket) => {
      connections += 1;
      sockets.add(socket);
      socket.on('close', () => sockets.delete(socket));
      socket.on('error', () => {});
      socket.once('data', () => answer(socket));
    });
    await new Promise<void>((resolve, reject) => {
      started.once('error', reject);
      started.listen(0, '127.0.0.1', resolve);
    });
    server = started;
    return `${scheme}://${host}:${(started.address() as AddressInfo).port}/`;
  }

  /** Turns a check that never ends into a failed test instead of a stuck run. */
  async function ended<T>(check: Promise<T>): Promise<T> {
    let timer: NodeJS.Timeout | undefined;
    const stuck = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(
        () => reject(new Error('check is still running long after its time limit')),
        2_000,
      );
    });
    return Promise.race([check, stuck]).finally(() => clearTimeout(timer));
  }

  async function expectNoOpenConnection(): Promise<void> {
    expect(connections).toBe(1);
    await vi.waitFor(() => expect(sockets.size).toBe(0));
  }

  const allowed = { allowPrivateTargets: true, resolve: toLoopback };

  it.each(withoutStatus)('gives up at the time limit when it %s', async (_case, scheme, answer) => {
    const url = await listen(scheme, answer);

    const outcome = await ended(runCheck(job({ url, timeoutSeconds: 0.2 }), allowed));

    expect(outcome).toMatchObject({ success: false, statusCode: null });
    expect(outcome.error).toMatch(/time(d )?.?out/i);
    expect(outcome.durationMs).toBeLessThan(1_200);
    await expectNoOpenConnection();
  });

  // 101 is a final answer to the request: it counts like any other status.
  it.each([
    [101, true, null],
    [200, false, expect.stringContaining('101')],
  ])(
    'takes 101 Switching Protocols as the answer (expected status %i)',
    async (expectedStatus, success, error) => {
      const url = await listen('http', switchProtocols);

      const outcome = await ended(
        runCheck(job({ url, expectedStatus, timeoutSeconds: 0.2 }), allowed),
      );

      expect(outcome).toMatchObject({ success, statusCode: 101, error });
      await expectNoOpenConnection();
    },
  );

  it('does not wait for the end of the body', async () => {
    const url = await listen('http', endlessBody);

    const outcome = await ended(runCheck(job({ url }), allowed));

    expect(outcome).toMatchObject({ success: true, statusCode: 200 });
    await expectNoOpenConnection();
  });

  it.each([...withoutStatus, ['switches protocols', 'http', switchProtocols] as const])(
    'rejects on abort when it %s',
    async (_case, scheme, answer) => {
      const controller = new AbortController();
      const url = await listen(scheme, (socket) => {
        answer(socket);
        controller.abort(new Error('service stops'));
      });

      const check = runCheck(job({ url }), { ...allowed, signal: controller.signal });

      await expect(ended(check)).rejects.toThrow('service stops');
      await expectNoOpenConnection();
    },
  );

  it('rejects on abort while the name is being resolved', async () => {
    const controller = new AbortController();
    const check = runCheck(job(), {
      allowPrivateTargets: true,
      resolve: () => new Promise(() => {}),
      signal: controller.signal,
    });

    controller.abort(new Error('service stops'));

    await expect(ended(check)).rejects.toThrow('service stops');
  });
});
