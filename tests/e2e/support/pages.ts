import { expect as baseExpect, type Locator, type Page } from '@playwright/test';
import { getConfig } from './config.ts';
import type { WebWorld } from './world.ts';

/** Playwright's assertions wait for the state, up to the common limit. */
export const expect = (locator: Locator, message?: string) =>
  baseExpect.configure({ timeout: getConfig().stateTimeoutMs })(locator, message);

/** The table row of one monitor, on the overview and on the incidents page. */
export const rowOf = (page: Page, monitorName: string): Locator =>
  page
    .getByRole('row')
    .filter({ has: page.getByRole('link', { name: monitorName, exact: true }) });

export const latestChecks = (page: Page): Locator =>
  page.getByRole('table', { name: 'Latest checks' });

export const openByLink = (page: Page, name: 'Monitors' | 'Incidents' | 'Add monitor') =>
  page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name, exact: true }).click();

const headingOf = (page: Page, name: string): Locator =>
  page.getByRole('heading', { level: 1, name, exact: true });

interface PageUnderTest {
  path: (monitorId: string) => string;
  /** Visible only when the page has loaded its data. */
  content: (world: WebWorld) => Locator;
}

const pages: Record<string, PageUnderTest> = {
  overview: { path: () => '/', content: (w) => rowOf(w.page, w.monitorName) },
  incidents: { path: () => '/incidents', content: (w) => rowOf(w.page, w.monitorName) },
  history: { path: (id) => `/monitors/${id}`, content: (w) => latestChecks(w.page) },
  'add monitor': {
    path: () => '/monitors/new',
    content: (w) => headingOf(w.page, 'Add monitor'),
  },
  'edit monitor': {
    path: (id) => `/monitors/${id}/edit`,
    content: (w) => headingOf(w.page, 'Edit monitor'),
  },
  'not found': {
    path: () => '/no-such-page',
    content: (w) => headingOf(w.page, 'Page not found'),
  },
};

/** Opens a page by its address and waits for its content. */
export async function openPage(world: WebWorld, name: string): Promise<void> {
  const page = pages[name];
  if (!page) throw new Error(`unknown page "${name}", known: ${Object.keys(pages).join(', ')}`);
  const monitor = await world.findMonitor();
  if (!monitor) throw new Error('the scenario has no monitor yet');
  await world.page.goto(page.path(monitor.id));
  await expect(page.content(world)).toBeVisible();
}
