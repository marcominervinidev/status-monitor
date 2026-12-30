import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { getConfig } from './config.ts';
import { call } from './http.ts';

/** `slow` answers after this time, longer than the timeout of the monitors that meet it. */
const SLOW_MS = 3_000;

/** A target in dummy-target that belongs to one scenario. */
export class Target {
  private readonly key = randomUUID();

  /** The address as `checker` sees it. */
  get url(): string {
    return `${getConfig().dummyTargetUrl}/targets/${this.key}`;
  }

  async become(mode: string): Promise<void> {
    const body = mode === 'slow' ? { mode, delayMs: SLOW_MS } : { mode };
    assert.equal((await call('PUT', this.controlUrl, body)).status, 204, `switch to ${mode}`);
  }

  async remove(): Promise<void> {
    await call('DELETE', this.controlUrl);
  }

  private get controlUrl(): string {
    return `${getConfig().dummyTargetControlUrl}/control/targets/${this.key}`;
  }
}
