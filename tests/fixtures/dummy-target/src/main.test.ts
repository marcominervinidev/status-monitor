import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { request } from 'node:http';
import { createServer, type AddressInfo } from 'node:net';
import { join } from 'node:path';
import { expect, it, onTestFinished, vi } from 'vitest';

const main = join(import.meta.dirname, 'main.ts');

function start(env: Record<string, string>) {
  const child = spawn(process.execPath, [main], { env, stdio: ['ignore', 'pipe', 'inherit'] });
  onTestFinished(() => void child.kill('SIGKILL'));
  let output = '';
  child.stdout.on('data', (chunk) => (output += String(chunk)));
  return { child, output: () => output };
}

async function freePort(): Promise<number> {
  const server = createServer().listen(0);
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  server.close();
  await once(server, 'close');
  return port;
}

it('exits with code 0 on SIGTERM although a slow answer is still open', async () => {
  const port = await freePort();
  const base = `http://localhost:${port}`;
  const { child } = start({ PORT: String(port) });
  await vi.waitFor(async () => expect((await fetch(`${base}/healthz`)).ok).toBe(true), 5_000);
  await fetch(`${base}/control/targets/a`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ mode: 'slow', delayMs: 60_000 }),
  });
  const open = request(`${base}/targets/a`);
  const broken = once(open, 'error').catch((error: unknown) => [error]);
  open.end();
  await once(open, 'finish');
  // A round trip after it, so that the request has arrived.
  await fetch(`${base}/healthz`);

  const exited = once(child, 'exit');
  child.kill('SIGTERM');

  expect(await exited).toEqual([0, null]);
  await broken;
});

it('exits with code 1 and names PORT when it is missing', async () => {
  const { child, output } = start({});

  expect(await once(child, 'close')).toEqual([1, null]);
  expect(output()).toContain('PORT is required');
});
