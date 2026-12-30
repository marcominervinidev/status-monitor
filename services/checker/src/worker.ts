import { setTimeout as sleep } from 'node:timers/promises';
import { describeError } from './errors.js';
import type { CheckJob } from './process-job.js';

const RETRY_AFTER_MS = 1_000;
/** Time for aborted jobs to let go of their connections. */
const SETTLE_MS = 250;

export interface Delivery {
  /** Identifies this delivery when it is acknowledged. */
  receipt: string;
  job: CheckJob;
}

export interface JobQueue {
  /** Waits for a job. Returns null once the signal is aborted. */
  next(signal: AbortSignal): Promise<Delivery | null>;
  /** Removes the job; a job that is never acknowledged is delivered again. */
  ack(receipt: string): Promise<void>;
}

export interface WorkerOptions {
  queue: JobQueue;
  handle(job: CheckJob, signal: AbortSignal): Promise<void>;
  concurrency: number;
  log?: { error(fields: object, message: string): void };
}

export interface Worker {
  start(): void;
  /**
   * Takes no further jobs and gives the running ones time to finish. After that
   * they are aborted and stay in the queue for another instance.
   */
  stop(graceMs: number): Promise<void>;
}

export function createWorker({ queue, handle, concurrency, log }: WorkerOptions): Worker {
  const intake = new AbortController();
  const jobs = new AbortController();
  const running = new Set<Promise<void>>();
  let loop = Promise.resolve();

  async function takeJobs(): Promise<void> {
    while (!intake.signal.aborted) {
      if (running.size >= concurrency) {
        await Promise.race(running);
        continue;
      }
      try {
        const delivery = await queue.next(intake.signal);
        if (delivery) track(run(delivery));
      } catch (error) {
        log?.error({ reason: describeError(error) }, 'queue unavailable, trying again');
        await sleep(RETRY_AFTER_MS, undefined, { signal: intake.signal }).catch(() => {});
      }
    }
  }

  async function run({ receipt, job }: Delivery): Promise<void> {
    try {
      await handle(job, jobs.signal);
      await queue.ack(receipt);
    } catch (error) {
      log?.error(
        { jobId: job.jobId, reason: describeError(error) },
        'job not finished, it stays in the queue',
      );
    }
  }

  function track(work: Promise<void>): void {
    const tracked = work.finally(() => running.delete(tracked));
    running.add(tracked);
  }

  async function drain(): Promise<void> {
    await loop;
    await Promise.all(running);
  }

  return {
    start() {
      loop = takeJobs();
    },
    async stop(graceMs) {
      intake.abort();
      const drained = drain();
      if (await settlesWithin(drained, graceMs)) return;
      jobs.abort(new Error('the service is stopping'));
      await settlesWithin(drained, SETTLE_MS);
    },
  };
}

async function settlesWithin(work: Promise<void>, ms: number): Promise<boolean> {
  const timer = new AbortController();
  try {
    return await Promise.race([
      work.then(() => true),
      sleep(ms, false, { signal: timer.signal }),
    ]);
  } finally {
    timer.abort();
  }
}
