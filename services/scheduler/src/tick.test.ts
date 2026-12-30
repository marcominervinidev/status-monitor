import { beforeEach, describe, expect, it } from 'vitest';
import { runTick, type CheckJob, type ScheduledMonitor } from './tick.js';

const now = new Date('2026-01-01T12:00:00.000Z');
const ago = (ms: number): Date => new Date(now.getTime() - ms);
const later = (ms: number): Date => new Date(now.getTime() + ms);

function monitor(overrides: Partial<ScheduledMonitor> = {}): ScheduledMonitor {
  return {
    id: 'shop',
    url: 'https://shop.example.test/',
    intervalSeconds: 60,
    expectedStatus: 200,
    timeoutSeconds: 5,
    active: true,
    lastScheduledAt: null,
    ...overrides,
  };
}

describe('runTick', () => {
  let monitors: ScheduledMonitor[];
  let jobs: CheckJob[];
  let queueDown: boolean;
  let storeReadOnly: boolean;

  beforeEach(() => {
    monitors = [];
    jobs = [];
    queueDown = false;
    storeReadOnly = false;
  });

  function tick(at: Date = now): Promise<number> {
    return runTick({
      now: at,
      store: {
        listMonitors: async () => monitors.map((entry) => ({ ...entry })),
        markScheduled: async (id: string, scheduledAt: Date) => {
          if (storeReadOnly) throw new Error('database unavailable');
          monitors = monitors.map((entry) =>
            entry.id === id ? { ...entry, lastScheduledAt: scheduledAt } : entry,
          );
        },
      },
      queue: {
        enqueue: async (job: CheckJob) => {
          if (queueDown) throw new Error('redis unavailable');
          jobs.push(job);
        },
      },
    });
  }

  it('enqueues a complete job for a monitor that was never checked', async () => {
    monitors = [monitor({ expectedStatus: 204, timeoutSeconds: 7 })];

    expect(await tick()).toBe(1);
    expect(jobs).toEqual([
      {
        jobId: expect.any(String),
        monitorId: 'shop',
        url: 'https://shop.example.test/',
        expectedStatus: 204,
        timeoutSeconds: 7,
      },
    ]);
  });

  it.each([
    ['exactly when the interval has passed', monitor({ lastScheduledAt: ago(60_000) }), 1],
    ['once after a long standstill', monitor({ lastScheduledAt: ago(86_400_000) }), 1],
    ['not before the interval has passed', monitor({ lastScheduledAt: ago(59_999) }), 0],
    ['not when inactive and never checked', monitor({ active: false }), 0],
    ['not when inactive and overdue', monitor({ active: false, lastScheduledAt: ago(90_000) }), 0],
  ])('schedules %s', async (_case, entry, expected) => {
    monitors = [entry];

    expect(await tick()).toBe(expected);
    expect(jobs).toHaveLength(expected);
  });

  it('waits a full interval after scheduling', async () => {
    monitors = [monitor()];

    await tick();
    expect(await tick(later(59_999))).toBe(0);
    expect(await tick(later(60_000))).toBe(1);
  });

  it('picks only the due monitors and gives every job its own id', async () => {
    monitors = [
      monitor({ id: 'a' }),
      monitor({ id: 'b', lastScheduledAt: ago(1_000) }),
      monitor({ id: 'c' }),
    ];

    await tick();
    expect(jobs.map((job) => job.monitorId).sort()).toEqual(['a', 'c']);

    await tick(later(60_000));
    expect(jobs.map((job) => job.monitorId).sort()).toEqual(['a', 'a', 'b', 'c', 'c']);
    expect(new Set(jobs.map((job) => job.jobId)).size).toBe(jobs.length);
  });

  it('keeps a monitor due when the queue is unavailable', async () => {
    monitors = [monitor()];
    queueDown = true;

    await expect(tick()).rejects.toThrow('redis unavailable');
    expect(monitors[0]?.lastScheduledAt).toBeNull();

    queueDown = false;
    expect(await tick(later(1_000))).toBe(1);
  });

  it('reuses the job id when a job was enqueued but could not be recorded', async () => {
    monitors = [monitor({ lastScheduledAt: ago(60_000) })];
    storeReadOnly = true;
    await expect(tick()).rejects.toThrow('database unavailable');

    storeReadOnly = false;
    await tick(later(1_000));

    expect(jobs).toHaveLength(2);
    expect(jobs[1]?.jobId).toBe(jobs[0]?.jobId);
  });
});
