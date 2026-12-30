import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
  After,
  BeforeAll,
  setDefaultTimeout,
  setWorldConstructor,
  World,
} from '@cucumber/cucumber';
import { request, type Incident, type Monitor, type MonitorInput } from './api.ts';
import { getConfig } from './config.ts';
import { Target } from './targets.ts';

const SHORTEST_INTERVAL_S = 5;

/** What one scenario knows. It touches only what it created itself. */
export class ApiWorld extends World {
  private readonly targets: Target[] = [];
  private readonly monitors: Monitor[] = [];
  incident: Incident | undefined;
  deletionStatus: number | undefined;

  /** The target the scenario is about: the first one. */
  get target(): Target {
    return first(this.targets, 'target');
  }

  /** The monitor the scenario is about: the first one. */
  get monitor(): Monitor {
    return first(this.monitors, 'monitor');
  }

  async createTarget(mode: string): Promise<Target> {
    const target = new Target();
    this.targets.push(target);
    await target.become(mode);
    return target;
  }

  async createMonitor(
    target: Target,
    timeoutSeconds = SHORTEST_INTERVAL_S,
  ): Promise<Monitor> {
    const { status, body } = await request<Monitor>('POST', '/monitors', {
      name: `api-test-${randomUUID()}`,
      url: target.url,
      intervalSeconds: SHORTEST_INTERVAL_S,
      timeoutSeconds,
      active: true,
    } satisfies MonitorInput);
    assert.equal(status, 201, `POST /monitors: ${JSON.stringify(body)}`);
    this.monitors.push(body);
    return body;
  }

  async changeMonitor(change: Partial<MonitorInput>): Promise<void> {
    const { name, url, intervalSeconds, timeoutSeconds, active } = this.monitor;
    const input = { name, url, intervalSeconds, timeoutSeconds, active, ...change };
    const { status, body } = await request<Monitor>('PUT', `/monitors/${this.monitor.id}`, input);
    assert.equal(status, 200, `PUT /monitors: ${JSON.stringify(body)}`);
  }

  /** Tries everything, whatever fails on the way, and then reports every failure. */
  async cleanUp(): Promise<void> {
    const outcomes = await Promise.allSettled([
      ...this.monitors.map(({ id }) => removeMonitor(id)),
      ...this.targets.map((target) => target.remove()),
    ]);
    const reasons = outcomes
      .filter((outcome) => outcome.status === 'rejected')
      .map(({ reason }) => (reason instanceof Error ? reason.message : String(reason)));
    if (reasons.length > 0) throw new Error(`Cleaning up failed:\n${reasons.join('\n')}`);
  }
}

async function removeMonitor(id: string): Promise<void> {
  const { status } = await request('DELETE', `/monitors/${id}`);
  // 404: the scenario has deleted it.
  assert.ok(status === 204 || status === 404, `DELETE /monitors/${id}: ${status}`);
}

function first<T>(list: T[], what: string): T {
  const [entry] = list;
  assert.ok(entry, `the scenario has no ${what} yet`);
  return entry;
}

setWorldConstructor(ApiWorld);
// Every request and every wait has a limit of its own, with a better message.
setDefaultTimeout(-1);

BeforeAll(() => {
  getConfig();
});

After(async function (this: ApiWorld) {
  await this.cleanUp();
});
