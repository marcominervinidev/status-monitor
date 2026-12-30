import assert from 'node:assert/strict';
import { Given, Then, When } from '@cucumber/cucumber';
import { incidentsOf, request, resultsOf, stateOf } from '../support/api.ts';
import { waitUntil } from '../support/wait.ts';
import type { ApiWorld } from '../support/world.ts';

const becomes = (id: string, expected: string) =>
  waitUntil(`the monitor is ${expected}`, () => stateOf(id), ({ state }) => state === expected);

/** Resolves once the monitor has this many results that failed, or that succeeded. */
const hasResults = (id: string, count: number, success: boolean) =>
  waitUntil(
    `${count} ${success ? 'successful' : 'failed'} results`,
    () => resultsOf(id),
    (results) => results.filter((result) => result.success === success).length >= count,
  );

async function rememberOngoingIncident(world: ApiWorld): Promise<void> {
  const incidents = await incidentsOf(world.monitor.id);
  assert.equal(incidents.length, 1, `not one incident: ${JSON.stringify(incidents)}`);
  assert.equal(incidents[0]?.endedAt, null);
  world.incident = incidents[0];
}

Given('a target that is {string}', async function (this: ApiWorld, mode: string) {
  await this.createTarget(mode);
});

Given('a monitored target that is up', async function (this: ApiWorld) {
  await this.createMonitor(await this.createTarget('up'));
  await becomes(this.monitor.id, 'up');
});

Given(
  'a monitored target that is up, with a timeout of {int} second(s)',
  async function (this: ApiWorld, seconds: number) {
    await this.createMonitor(await this.createTarget('up'), seconds);
    await becomes(this.monitor.id, 'up');
  },
);

Given('a monitored target with an ongoing incident', async function (this: ApiWorld) {
  await this.createMonitor(await this.createTarget('up'));
  await becomes(this.monitor.id, 'up');
  await this.target.become('broken');
  await becomes(this.monitor.id, 'down');
  await rememberOngoingIncident(this);
});

When('I create a monitor for the target', async function (this: ApiWorld) {
  await this.createMonitor(this.target);
});

When('the target becomes {string}', async function (this: ApiWorld, mode: string) {
  await this.target.become(mode);
});

When('I point the monitor at a target that is {string}', async function (this: ApiWorld, mode) {
  await this.changeMonitor({ url: (await this.createTarget(mode)).url });
});

When('I deactivate the monitor', async function (this: ApiWorld) {
  await this.changeMonitor({ active: false });
});

When('I delete the monitor', async function (this: ApiWorld) {
  this.deletionStatus = (await request('DELETE', `/monitors/${this.monitor.id}`)).status;
});

Then('the monitor becomes {string}', async function (this: ApiWorld, state: string) {
  await becomes(this.monitor.id, state);
});

Then('it is checked successfully at least {int} times', async function (this: ApiWorld, n: number) {
  await hasResults(this.monitor.id, n, true);
});

Then('the latest check failed with status {int}', async function (this: ApiWorld, status: number) {
  const [latest] = await resultsOf(this.monitor.id);
  assert.partialDeepStrictEqual(latest, { success: false, statusCode: status });
});

Then(
  'the latest check failed without a status but with a reason',
  async function (this: ApiWorld) {
    const [latest] = await resultsOf(this.monitor.id);
    assert.partialDeepStrictEqual(latest, { success: false, statusCode: null });
    assert.ok(latest?.error, 'the result gives no reason');
  },
);

Then('exactly one incident is ongoing for the monitor', async function (this: ApiWorld) {
  // Only a further failed check shows that it does not open another incident.
  await hasResults(this.monitor.id, 2, false);
  await rememberOngoingIncident(this);
});

Then('that incident has ended and there is no other', async function (this: ApiWorld) {
  const incidents = await waitUntil(
    'the incident has ended',
    () => incidentsOf(this.monitor.id),
    (list) => list.every(({ endedAt }) => endedAt !== null),
  );
  assert.deepEqual(
    incidents.map(({ id, startedAt }) => ({ id, startedAt })),
    [{ id: this.incident?.id, startedAt: this.incident?.startedAt }],
  );
});

/**
 * That nothing happens can only be seen against something that does: a second
 * monitor with the same interval serves as the clock.
 */
Then(
  'it is not checked any more while another monitor is checked twice',
  async function (this: ApiWorld) {
    const { id } = await this.createMonitor(await this.createTarget('up'));
    const clockReaches = (count: number) =>
      waitUntil(`${count} results`, () => resultsOf(id), (results) => results.length >= count);

    // A check that was under way when the monitor was deactivated may still finish.
    await clockReaches(2);
    const before = await resultsOf(this.monitor.id);
    await clockReaches(4);
    assert.deepEqual(await resultsOf(this.monitor.id), before);
  },
);

Then('the deletion is answered with {int}', function (this: ApiWorld, status: number) {
  assert.equal(this.deletionStatus, status);
});

Then('the monitor and its results are not found', async function (this: ApiWorld) {
  const path = `/monitors/${this.monitor.id}`;
  assert.equal((await request('GET', path)).status, 404);
  assert.equal((await request('GET', `${path}/results`)).status, 404);
});

Then('no incident is listed for the monitor', async function (this: ApiWorld) {
  assert.deepEqual(await incidentsOf(this.monitor.id), []);
});
