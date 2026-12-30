import { join } from 'node:path';
import { chromium, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { getConfig } from './config.ts';

let browser: Browser | undefined;

/** One browser per worker; every scenario gets a context of its own. */
export async function launchBrowser(): Promise<void> {
  browser = await chromium.launch();
}

export async function closeBrowser(): Promise<void> {
  await browser?.close();
}

export class BrowserSession {
  readonly page: Page;
  /** Requests to anything but the application; they are blocked. */
  readonly foreignRequests: string[] = [];
  private readonly context: BrowserContext;

  private constructor(context: BrowserContext, page: Page) {
    this.context = context;
    this.page = page;
  }

  static async open(): Promise<BrowserSession> {
    if (!browser) throw new Error('the browser is not running');
    const { webBaseUrl, stateTimeoutMs } = getConfig();
    const context = await browser.newContext({ baseURL: webBaseUrl });
    context.setDefaultTimeout(stateTimeoutMs);
    await context.tracing.start({ screenshots: true, snapshots: true });
    const session = new BrowserSession(context, await context.newPage());
    const { origin } = new URL(webBaseUrl);
    await context.route(
      (url) => url.origin !== origin,
      async (route) => {
        session.foreignRequests.push(route.request().url());
        await route.abort();
      },
    );
    return session;
  }

  /** Writes a screenshot and a trace; open the trace with `npx playwright show-trace`. */
  async keepEvidence(name: string): Promise<Buffer> {
    const { reportDir } = getConfig();
    await this.context.tracing.stop({ path: join(reportDir, 'traces', `${name}.zip`) });
    return this.page.screenshot({
      path: join(reportDir, 'screenshots', `${name}.png`),
      fullPage: true,
      timeout: 10_000,
    });
  }

  async close(): Promise<void> {
    await this.context.close();
  }
}
