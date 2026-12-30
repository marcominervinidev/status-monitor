import { Given, Then, When } from '@cucumber/cucumber';
import { expect, latestChecks, openByLink, openPage, rowOf } from '../support/pages.ts';
import type { WebWorld } from '../support/world.ts';

/** The overview refreshes itself; nothing here reloads the page. */
const overviewShows = (world: WebWorld, state: string) =>
  expect(rowOf(world.page, world.monitorName).getByText(state, { exact: true })).toBeVisible();

Given('a target that is {string}', async function (this: WebWorld, mode: string) {
  await this.target.become(mode);
});

Given('a monitored target that is up', async function (this: WebWorld) {
  await this.target.become('up');
  await this.createMonitor();
  await openPage(this, 'overview');
  await overviewShows(this, 'Up');
});

Given('a monitored target with an ongoing incident', async function (this: WebWorld) {
  await this.target.become('up');
  await this.createMonitor();
  await openPage(this, 'overview');
  await overviewShows(this, 'Up');
  await this.target.become('broken');
  await overviewShows(this, 'Down');
});

When('I add a monitor for the target in the form', async function (this: WebWorld) {
  const { page } = this;
  await page.goto('/');
  await openByLink(page, 'Add monitor');
  await page.getByLabel('Name', { exact: true }).fill(this.monitorName);
  await page.getByLabel('URL', { exact: true }).fill(this.target.url);
  await page.getByLabel('Interval (seconds)', { exact: true }).fill('5');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
});

When('the target becomes {string}', async function (this: WebWorld, mode: string) {
  await this.target.become(mode);
});

Then('the open overview shows the monitor as {string}', async function (this: WebWorld, state) {
  await overviewShows(this, state);
});

Then('its history shows a check with the result {string}', async function (this: WebWorld, result) {
  await this.page.getByRole('link', { name: this.monitorName, exact: true }).click();
  await expect(latestChecks(this.page).getByText(result, { exact: true }).first()).toBeVisible();
});

Then('the incidents page shows its incident as ongoing', async function (this: WebWorld) {
  await openByLink(this.page, 'Incidents');
  const incident = rowOf(this.page, this.monitorName);
  await expect(incident.getByText('Ongoing', { exact: true })).toBeVisible();
  await expect(incident).toHaveCount(1);
});

Then('the incidents page shows an end for its incident', async function (this: WebWorld) {
  await openByLink(this.page, 'Incidents');
  const incident = rowOf(this.page, this.monitorName);
  await expect(incident).toHaveCount(1);
  // Start and end; an ongoing incident has only the first.
  await expect(incident.locator('time')).toHaveCount(2);
});
