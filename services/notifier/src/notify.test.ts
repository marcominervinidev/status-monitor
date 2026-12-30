import { createServer, type RequestListener, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { handleTransition, type TransitionEvent } from './notify.js';

const opened: TransitionEvent = {
  incidentId: 'incident-1',
  monitorId: 'shop',
  monitorName: 'Shop',
  url: 'https://shop.example.test/',
  kind: 'opened',
  at: '2026-01-01T00:00:00.000Z',
};
const closed: TransitionEvent = { ...opened, kind: 'closed', at: '2026-01-01T00:05:00.000Z' };

interface Entry {
  level: 'info' | 'error';
  fields: object;
  message: string;
}

/** Everything a logger could print, including the properties of nested errors. */
function printable(value: unknown): string {
  return JSON.stringify(value, (_key, entry: unknown) =>
    entry instanceof Error
      ? { ...entry, message: entry.message, stack: entry.stack, cause: entry.cause }
      : entry,
  );
}

describe('handleTransition', () => {
  let recorded: Set<string>;
  let storeDown: boolean;
  let entries: Entry[];
  let server: Server | undefined;

  beforeEach(() => {
    recorded = new Set();
    storeDown = false;
    entries = [];
  });

  afterEach(async () => {
    await stop();
  });

  function handle(event: TransitionEvent, webhookUrl?: string, webhookTimeoutMs = 4_000) {
    const log = (level: Entry['level']) => (fields: object, message: string) => {
      entries.push({ level, fields, message });
    };
    return handleTransition(event, {
      store: {
        hasNotification: async (incidentId: string, kind: TransitionEvent['kind']) =>
          recorded.has(`${incidentId}/${kind}`),
        saveNotification: async (saved: TransitionEvent) => {
          if (storeDown) throw new Error('database unavailable');
          recorded.add(`${saved.incidentId}/${saved.kind}`);
        },
      },
      webhookUrl,
      webhookTimeoutMs,
      log: { info: log('info'), error: log('error') },
    });
  }

  const logged = (level: Entry['level']) => entries.filter((entry) => entry.level === level);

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
    return `http://127.0.0.1:${(started.address() as AddressInfo).port}/hook-s3cret`;
  }

  it('logs one notification for the start and one for the end without a webhook', async () => {
    await handle(opened);
    await handle(closed);

    expect(logged('info').map((entry) => entry.fields)).toEqual([
      expect.objectContaining({ incidentId: 'incident-1', monitorName: 'Shop', kind: 'opened' }),
      expect.objectContaining({ incidentId: 'incident-1', monitorName: 'Shop', kind: 'closed' }),
    ]);
    expect(logged('error')).toEqual([]);
  });

  it('notifies once when the same transition is delivered twice', async () => {
    await handle(opened);
    await handle(opened);

    expect(logged('info')).toHaveLength(1);
  });

  // A rejected transition stays in the queue and is delivered again.
  it('fails when the notification cannot be recorded', async () => {
    storeDown = true;

    await expect(handle(opened)).rejects.toThrow('database unavailable');
  });

  it('posts the transition to the webhook as JSON, once', async () => {
    const requests: { method?: string; type?: string; body: unknown }[] = [];
    const url = await listen((request, response) => {
      const chunks: Buffer[] = [];
      request.on('data', (chunk: Buffer) => chunks.push(chunk));
      request.on('end', () => {
        requests.push({
          method: request.method,
          type: request.headers['content-type'],
          body: JSON.parse(Buffer.concat(chunks).toString()),
        });
        response.writeHead(204).end();
      });
    });

    await handle(opened, url);
    await handle(opened, url);

    expect(requests).toEqual([
      {
        method: 'POST',
        type: expect.stringContaining('application/json'),
        body: expect.objectContaining(opened),
      },
    ]);
    expect(logged('error')).toEqual([]);
  });

  describe('when the webhook fails, logs it without the secret address and carries on', () => {
    async function expectLoggedFailure(url: string, timeoutMs?: number): Promise<void> {
      await expect(handle(opened, url, timeoutMs)).resolves.toBeUndefined();

      expect(logged('info')).toHaveLength(1);
      expect(logged('error')).toHaveLength(1);
      expect(logged('error')[0]?.fields).toMatchObject({ incidentId: 'incident-1' });
      expect(printable(entries)).not.toContain('hook-s3cret');
      expect(recorded).toContain('incident-1/opened');
    }

    it('answer 500', async () => {
      await expectLoggedFailure(await listen((_request, response) => response.writeHead(500).end()));
    });

    it('no answer in time', async () => {
      await expectLoggedFailure(await listen(() => {}), 100);
    });

    it('connection refused', async () => {
      const url = await listen((_request, response) => response.end());
      await stop();

      await expectLoggedFailure(url);
    });

    it('address not valid', async () => {
      await expectLoggedFailure('not-an-address/hook-s3cret');
    });
  });
});
