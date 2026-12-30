import assert from 'node:assert/strict';
import { AxeBuilder } from '@axe-core/playwright';
import { Then, When } from '@cucumber/cucumber';
import { openPage } from '../support/pages.ts';
import type { WebWorld } from '../support/world.ts';

const WCAG_22_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

When('I open the page {string}', async function (this: WebWorld, name: string) {
  await openPage(this, name);
});

Then('the page has no accessibility violations', async function (this: WebWorld) {
  const { violations } = await new AxeBuilder({ page: this.page }).withTags(WCAG_22_AA).analyze();
  const found = violations.map(({ id, help, nodes }) => ({
    id,
    help,
    elements: nodes.map(({ target }) => target.join(' ')),
  }));
  assert.deepEqual(found, []);
});
