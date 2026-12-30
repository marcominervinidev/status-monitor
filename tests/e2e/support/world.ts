import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
  After,
  AfterAll,
  Before,
  BeforeAll,
  setDefaultTimeout,
  setWorldConstructor,
  Status,
  World,
} from '@cucumber/cucumber';
import type { Page } from '@playwright/test';
import { BrowserSession, closeBrowser, launchBrowser } from './browser.ts';
import { getConfig } from './config.ts';
import { call } from './http.ts';
import { Target } from './targets.ts';

interface Monitor {
  id: string;
  name: string;
}

/** What one scenario knows. It touches only what it created itself. */
export class WebWorld extends World {
  /** The scenario's only monitor has this name, whether the form or the api creates it. */
  readonly monitorName = `e2e-test-${randomUUID()}`;
  readonly target = new Target();
  session: BrowserSession | undefined;

  get page(): Page {
    assert.ok(this.session, 'the scenario has no page');
    return this.session.page;
  }

  /** Test data goes the same way as the data of the user interface. */
  async createMonitor(): Promise<void> {
    const { status, body } = await call('POST', `${getConfig().webBaseUrl}/api/monitors`, {
      name: this.monitorName,
      url: this.target.url,
      intervalSeconds: 5,
    });
    assert.equal(status, 201, `POST /api/monitors: ${JSON.stringify(body)}`);
  }

  async findMonitor(): Promise<Monitor | undefined> {
    const { status, body } = await call<Monitor[]>('GET', `${getConfig().webBaseUrl}/api/monitors`);
    assert.equal(status, 200, `GET /api/monitors: ${JSON.stringify(body)}`);
    return body.find(({ name }) => name === this.monitorName);
  }

  async removeData(): Promise<void> {
    const monitor = await this.findMonitor();
    if (monitor) {
      const url = `${getConfig().webBaseUrl}/api/monitors/${monitor.id}`;
      assert.equal((await call('DELETE', url)).status, 204, `DELETE ${url}`);
    }
    await this.target.remove();
  }
}

setWorldConstructor(WebWorld);
// Every request and every wait has a limit of its own, with a better message.
setDefaultTimeout(-1);

BeforeAll(async () => {
  getConfig();
  await launchBrowser();
});

AfterAll(closeBrowser);

// Hooks after a scenario run in reverse order: the browser goes first.
After(async function (this: WebWorld) {
  await this.removeData();
});

Before(async function (this: WebWorld) {
  this.session = await BrowserSession.open();
});

After(async function (this: WebWorld, { pickle, result, testCaseStartedId }) {
  const { session } = this;
  if (!session) return;
  try {
    const failed = result?.status !== Status.PASSED || session.foreignRequests.length > 0;
    if (failed) {
      const name = `${pickle.name.replace(/[^A-Za-z0-9]+/g, '-')}-${testCaseStartedId}`;
      this.attach(await session.keepEvidence(name), 'image/png');
    }
  } finally {
    await session.close();
  }
  assert.deepEqual(session.foreignRequests, [], 'the page called another host');
});
