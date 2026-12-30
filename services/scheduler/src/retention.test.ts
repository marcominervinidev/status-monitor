import { beforeEach, describe, expect, it } from 'vitest';
import { repeatCleanup, runCleanup } from './retention.js';

const HOUR_MS = 3_600_000;
const now = new Date('2026-03-31T12:00:00.000Z');

describe('runCleanup', () => {
  let expired: number;
  let calls: { before: Date; limit: number }[];
  let logged: number[];
  let stopping: AbortController;
  /** Runs inside every deletion, before its result is known. */
  let duringPortion: (portion: number) => Promise<void> | void;
  let active: number;
  let mostActive: number;

  beforeEach(() => {
    expired = 0;
    calls = [];
    logged = [];
    stopping = new AbortController();
    duringPortion = () => {};
    active = 0;
    mostActive = 0;
  });

  function cleanup(retentionDays = 30): Promise<number> {
    return runCleanup({
      now,
      retentionDays,
      signal: stopping.signal,
      store: {
        deleteResults: async (before: Date, limit: number) => {
          // A cleanup that never ends would otherwise block the whole test run.
          if (calls.length >= 20) throw new Error('the cleanup does not come to an end');
          calls.push({ before, limit });
          active += 1;
          mostActive = Math.max(mostActive, active);
          try {
            await duringPortion(calls.length);
            const deleted = Math.min(expired, limit);
            expired -= deleted;
            return deleted;
          } finally {
            active -= 1;
          }
        },
      },
      log: { info: ({ deleted }: { deleted: number }) => void logged.push(deleted) },
    });
  }

  it.each([
    [30, '2026-03-01T12:00:00.000Z'],
    [1, '2026-03-30T12:00:00.000Z'],
  ])('with a retention of %i days deletes what is older than %s', async (days, before) => {
    expired = 2_500;

    await cleanup(days);

    // Every portion uses the same limit in time, however long the run takes.
    expect(new Set(calls.map((call) => call.before.toISOString()))).toEqual(new Set([before]));
  });

  it('deletes everything in portions of at most 1000, one after the other', async () => {
    expired = 2_500;

    expect(await cleanup()).toBe(2_500);
    expect(expired).toBe(0);
    expect(calls.every(({ limit }) => limit >= 1 && limit <= 1_000)).toBe(true);
    expect(mostActive).toBe(1);
  });

  it('writes one log line with the total number', async () => {
    expired = 2_500;

    await cleanup();

    expect(logged).toEqual([2_500]);
  });

  it('asks once and logs nothing when there is nothing to delete', async () => {
    expect(await cleanup()).toBe(0);
    expect(calls).toHaveLength(1);
    expect(logged).toEqual([]);
  });

  it('reports a failure and what was deleted before it; the next run deletes the rest', async () => {
    expired = 2_500;
    duringPortion = (portion) => {
      if (portion === 3) throw new Error('database unavailable');
    };

    await expect(cleanup()).rejects.toThrow('database unavailable');
    const deletedBefore = 2_500 - expired;
    expect(deletedBefore).toBeGreaterThan(0);
    expect(logged).toEqual([deletedBefore]);

    duringPortion = () => {};
    expect(await cleanup()).toBe(2_500 - deletedBefore);
    expect(expired).toBe(0);
  });

  it('finishes the current portion when stopped, starts no other and logs the number', async () => {
    expired = 2_500;
    duringPortion = () => stopping.abort();

    const deleted = await cleanup();

    expect(calls).toHaveLength(1);
    expect(deleted).toBe(2_500 - expired);
    expect(logged).toEqual([deleted]);
  });

  it('deletes nothing when it is stopped before it starts', async () => {
    expired = 2_500;
    stopping.abort();

    expect(await cleanup()).toBe(0);
    expect(calls).toEqual([]);
    expect(logged).toEqual([]);
  });
});

describe('repeatCleanup', () => {
  let events: string[];
  let errors: object[];
  let stopping: AbortController;

  beforeEach(() => {
    events = [];
    errors = [];
    stopping = new AbortController();
  });

  /** Runs without real waiting and is stopped during the given pause. */
  function repeat(cleanup: () => Promise<number>, stopInPause: number): Promise<void> {
    let pauses = 0;
    return repeatCleanup({
      cleanup: async () => {
        if (events.length >= 20) stopping.abort();
        events.push('start');
        try {
          return await cleanup();
        } finally {
          events.push('end');
        }
      },
      pause: async (ms: number) => {
        events.push(`pause ${ms}`);
        pauses += 1;
        if (pauses >= stopInPause) stopping.abort();
      },
      signal: stopping.signal,
      log: { error: (fields: object) => void errors.push(fields) },
    });
  }

  it('cleans up at once and then every hour, never twice at the same time', async () => {
    await repeat(async () => 0, 2);

    const round = ['start', 'end', `pause ${HOUR_MS}`];
    expect(events).toEqual([...round, ...round]);
    expect(errors).toEqual([]);
  });

  it('logs a failed run and tries again an hour later', async () => {
    let runs = 0;

    await repeat(async () => {
      runs += 1;
      if (runs === 1) throw new Error('database unavailable');
      return 0;
    }, 2);

    expect(runs).toBe(2);
    expect(errors).toEqual([{ reason: 'database unavailable' }]);
    expect(events[2]).toBe(`pause ${HOUR_MS}`);
  });

  it('starts no other run when it is stopped during one', async () => {
    await repeat(async () => {
      stopping.abort();
      return 0;
    }, 1);

    expect(events.filter((event) => event === 'start')).toHaveLength(1);
  });

  it('does not start when it is already stopped', async () => {
    stopping.abort();

    await repeat(async () => 0, 1);

    expect(events).not.toContain('start');
  });
});
