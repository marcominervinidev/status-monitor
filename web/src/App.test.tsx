import { cleanup, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import type { ApiClient, CheckResult, Incident, Monitor, MonitorInput } from './api-client';

const shop: Monitor = {
  id: 'm1',
  name: 'Shop',
  url: 'https://shop.example.test/',
  intervalSeconds: 60,
  expectedStatus: 204,
  timeoutSeconds: 5,
  active: true,
  state: 'up',
  lastCheckedAt: '2026-01-01T00:00:00.000Z',
};
const blog: Monitor = { ...shop, id: 'm2', name: 'Blog', state: 'down' };
const wiki: Monitor = { ...shop, id: 'm3', name: 'Wiki', state: 'unknown', lastCheckedAt: null };

const succeeded: CheckResult = {
  id: 'r1',
  checkedAt: '2026-01-01T00:00:00.000Z',
  success: true,
  statusCode: 204,
  durationMs: 12,
  error: null,
};
const failed: CheckResult = {
  id: 'r2',
  checkedAt: '2026-01-01T00:01:00.000Z',
  success: false,
  statusCode: null,
  durationMs: 5000,
  error: 'connection refused',
};
const ongoing: Incident = {
  id: 'i2',
  monitorId: 'm2',
  monitorName: 'Blog',
  startedAt: '2026-01-02T00:00:00.000Z',
  endedAt: null,
};
const ended: Incident = {
  id: 'i1',
  monitorId: 'm1',
  monitorName: 'Shop',
  startedAt: '2026-01-01T00:00:00.000Z',
  endedAt: '2026-01-01T00:05:00.000Z',
};

const unavailable = new Error('502 Bad Gateway');

describe('App', () => {
  let monitors: Monitor[];
  const listMonitors = vi.fn<ApiClient['listMonitors']>();
  const listResults = vi.fn<ApiClient['listResults']>();
  const listIncidents = vi.fn<ApiClient['listIncidents']>();
  const createMonitor = vi.fn<ApiClient['createMonitor']>();
  const updateMonitor = vi.fn<ApiClient['updateMonitor']>();
  const api = { listMonitors, listResults, listIncidents, createMonitor, updateMonitor };

  beforeEach(() => {
    vi.resetAllMocks();
    window.history.replaceState(null, '', '/');
    monitors = [shop, blog, wiki];
    listMonitors.mockImplementation(async () => monitors);
    listResults.mockResolvedValue([failed, succeeded]);
    listIncidents.mockResolvedValue([ongoing, ended]);
    createMonitor.mockImplementation(async (input) => {
      const created: Monitor = { ...input, id: 'm4', state: 'unknown', lastCheckedAt: null };
      monitors = [...monitors, created];
      return created;
    });
    updateMonitor.mockImplementation(async (id, input) => {
      const updated: Monitor = { ...shop, ...input, id };
      monitors = monitors.map((entry) => (entry.id === id ? updated : entry));
      return updated;
    });
    render(<App api={api} />);
  });

  afterEach(cleanup);

  /** Starts the app again after a test changed what the api answers. */
  function restart(): void {
    cleanup();
    render(<App api={api} />);
  }

  const heading = (name: string) => screen.findByRole('heading', { name });
  const row = (name: RegExp) => screen.findByRole('row', { name });
  const follow = async (name: string) =>
    userEvent.click(await screen.findByRole('link', { name }));
  const save = () => userEvent.click(screen.getByRole('button', { name: 'Save' }));
  const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
  const alertText = async () => (await screen.findByRole('alert')).textContent;

  async function fill(label: string, value: string): Promise<void> {
    await userEvent.clear(field(label));
    await userEvent.type(field(label), value);
  }

  describe('overview', () => {
    it('shows the state of every monitor as text', async () => {
      await heading('Monitors');

      expect(within(await row(/Shop/)).getByText('Up')).toBeTruthy();
      expect(within(await row(/Blog/)).getByText('Down')).toBeTruthy();
      expect(within(await row(/Wiki/)).getByText('Not checked yet')).toBeTruthy();
    });

    it('says so when there are no monitors', async () => {
      monitors = [];
      restart();

      expect(await screen.findByText('No monitors yet')).toBeTruthy();
    });

    it('shows an error instead of an empty list when the api is unavailable', async () => {
      listMonitors.mockRejectedValue(unavailable);
      restart();

      expect(await alertText()).toContain('502 Bad Gateway');
      expect(screen.queryByText('No monitors yet')).toBeNull();
    });
  });

  describe('history', () => {
    it('shows the results of the chosen monitor', async () => {
      await follow('Shop');

      await heading('Shop');
      expect(within(await row(/Failed/)).getByText('connection refused')).toBeTruthy();
      expect(within(await row(/OK/)).getByText('204')).toBeTruthy();
      expect(listResults).toHaveBeenCalledWith('m1');
    });

    it('shows an error when the results cannot be loaded', async () => {
      listResults.mockRejectedValue(unavailable);
      await follow('Shop');

      expect(await alertText()).toContain('502 Bad Gateway');
    });
  });

  describe('incidents', () => {
    it('tells ongoing incidents from ended ones', async () => {
      await follow('Incidents');

      await heading('Incidents');
      expect(within(await row(/Blog/)).getByText('Ongoing')).toBeTruthy();
      expect(within(await row(/Shop/)).queryByText('Ongoing')).toBeNull();
    });

    it('shows an error when the incidents cannot be loaded', async () => {
      listIncidents.mockRejectedValue(unavailable);
      await follow('Incidents');

      expect(await alertText()).toContain('502 Bad Gateway');
    });
  });

  describe('form', () => {
    const input: MonitorInput = {
      name: 'Docs',
      url: 'https://docs.example.test/',
      intervalSeconds: 30,
      expectedStatus: 301,
      timeoutSeconds: 3,
      active: false,
    };

    async function submitNewMonitor(): Promise<void> {
      await follow('Add monitor');
      await heading('Add monitor');
      await fill('Name', input.name);
      await fill('URL', input.url);
      await fill('Interval (seconds)', String(input.intervalSeconds));
      await fill('Expected status', String(input.expectedStatus));
      await fill('Timeout (seconds)', String(input.timeoutSeconds));
      await userEvent.click(field('Active'));
      await save();
    }

    it('creates a monitor and returns to the overview', async () => {
      await submitNewMonitor();

      await heading('Monitors');
      expect(await row(/Docs/)).toBeTruthy();
      expect(createMonitor).toHaveBeenCalledExactlyOnceWith(input);
    });

    it('shows why the api refused the input and keeps what was typed', async () => {
      createMonitor.mockRejectedValue(new Error('body/url must use http or https'));
      await submitNewMonitor();

      expect(await alertText()).toContain('body/url must use http or https');
      expect(field('Name').value).toBe('Docs');
      expect(field('URL').value).toBe(input.url);
      expect(field('Interval (seconds)').value).toBe('30');
    });

    it('changes an existing monitor, starting from its current values', async () => {
      await follow('Shop');
      await follow('Edit');
      await heading('Edit monitor');
      expect(field('Expected status').value).toBe('204');

      await fill('Name', 'Shop EU');
      await save();

      expect(await screen.findByText('Shop EU')).toBeTruthy();
      expect(updateMonitor).toHaveBeenCalledExactlyOnceWith('m1', {
        name: 'Shop EU',
        url: shop.url,
        intervalSeconds: 60,
        expectedStatus: 204,
        timeoutSeconds: 5,
        active: true,
      });
    });
  });
});
