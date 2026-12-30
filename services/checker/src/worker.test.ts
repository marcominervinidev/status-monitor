import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CheckJob } from './process-job.js';
import { createWorker, type Delivery } from './worker.js';

type Handle = (job: CheckJob, signal: AbortSignal) => Promise<void>;

function delivery(name: string): Delivery {
  return {
    receipt: `receipt-${name}`,
    job: {
      jobId: name,
      monitorId: 'shop',
      url: 'https://shop.example.test/',
      expectedStatus: 200,
      timeoutSeconds: 5,
    },
  };
}

/** Hands out deliveries in order; an empty queue waits until the signal aborts. */
class FakeQueue {
  readonly acked: string[] = [];
  readonly taken: string[] = [];
  failures = 0;
  private readonly waiting: Delivery[];

  constructor(...names: string[]) {
    this.waiting = names.map(delivery);
  }

  async next(signal: AbortSignal): Promise<Delivery | null> {
    if (this.failures > 0) {
      this.failures -= 1;
      throw new Error('redis unavailable');
    }
    if (signal.aborted) return null;
    const next = this.waiting.shift();
    if (next) {
      this.taken.push(next.job.jobId);
      return next;
    }
    return new Promise((resolve) => {
      signal.addEventListener('abort', () => resolve(null), { once: true });
    });
  }

  async ack(receipt: string): Promise<void> {
    this.acked.push(receipt);
  }
}

/** A handler whose jobs end only when the test says so. */
function manualHandler() {
  const finish = new Map<string, () => void>();
  const signals = new Map<string, AbortSignal>();
  const handle: Handle = (job, signal) =>
    new Promise((resolve) => {
      signals.set(job.jobId, signal);
      finish.set(job.jobId, resolve);
    });
  return { handle, finish, signals };
}

describe('worker', () => {
  let worker: ReturnType<typeof createWorker> | undefined;

  function start(queue: FakeQueue, handle: Handle, concurrency = 1) {
    worker = createWorker({ queue, handle, concurrency });
    worker.start();
    return worker;
  }

  afterEach(async () => {
    await worker?.stop(0);
    worker = undefined;
  });

  it('acknowledges a job only after it was handled', async () => {
    const queue = new FakeQueue('a');
    const { handle, finish } = manualHandler();
    start(queue, handle);
    await vi.waitFor(() => expect(finish.has('a')).toBe(true));

    expect(queue.acked).toEqual([]);
    finish.get('a')?.();

    await vi.waitFor(() => expect(queue.acked).toEqual(['receipt-a']));
  });

  it('leaves a failed job in the queue and goes on with the next one', async () => {
    const queue = new FakeQueue('bad', 'good');
    start(queue, async (job) => {
      if (job.jobId === 'bad') throw new Error('database unavailable');
    });

    await vi.waitFor(() => expect(queue.acked).toEqual(['receipt-good']));
  });

  it('survives an unavailable queue', async () => {
    const queue = new FakeQueue('a');
    queue.failures = 1;
    start(queue, async () => {});

    await vi.waitFor(() => expect(queue.acked).toEqual(['receipt-a']), { timeout: 4_000 });
  });

  it('never takes more jobs than it has free slots', async () => {
    const queue = new FakeQueue('a', 'b', 'c');
    const { handle, finish } = manualHandler();
    start(queue, handle, 2);

    await vi.waitFor(() => expect([...finish.keys()].sort()).toEqual(['a', 'b']));
    expect(queue.taken).toEqual(['a', 'b']);

    finish.get('a')?.();
    await vi.waitFor(() => expect(finish.has('c')).toBe(true));
  });

  it('finishes a running job on stop and takes no further one', async () => {
    const queue = new FakeQueue('a', 'b');
    const { handle, finish, signals } = manualHandler();
    const running = start(queue, handle);
    await vi.waitFor(() => expect(finish.has('a')).toBe(true));

    const stopped = running.stop(4_000);
    expect(signals.get('a')?.aborted).toBe(false);
    finish.get('a')?.();
    await stopped;

    expect(queue.acked).toEqual(['receipt-a']);
    expect(queue.taken).toEqual(['a']);
  });

  it('aborts a job that outlasts the grace period and leaves it in the queue', async () => {
    const queue = new FakeQueue('slow');
    let aborted = false;
    const started = vi.fn();
    const running = start(queue, (_job, signal) => {
      started();
      return new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => {
          aborted = true;
          reject(new Error('aborted'));
        });
      });
    });
    await vi.waitFor(() => expect(started).toHaveBeenCalled());

    await running.stop(20);

    expect(aborted).toBe(true);
    expect(queue.acked).toEqual([]);
  });

  it('stops even if a job ignores the abort', async () => {
    const queue = new FakeQueue('stuck');
    const { handle, finish } = manualHandler();
    const running = start(queue, handle);
    await vi.waitFor(() => expect(finish.has('stuck')).toBe(true));

    await running.stop(20);

    expect(queue.acked).toEqual([]);
  });

  it('stops at once while it waits for work', async () => {
    const running = start(new FakeQueue(), async () => {});

    // The grace period is longer than the test timeout: waiting it out would fail.
    await expect(running.stop(60_000)).resolves.toBeUndefined();
  });
});
