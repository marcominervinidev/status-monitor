import { describeError } from './errors.js';

const DAY_MS = 24 * 3_600_000;
const CLEANUP_EVERY_MS = 3_600_000;
/** Small enough that a portion ends well within the query timeout. */
const PORTION = 1_000;

export interface CleanupOptions {
  now: Date;
  retentionDays: number;
  signal: AbortSignal;
  store: {
    /** Deletes up to `limit` results older than `before` and returns how many. */
    deleteResults(before: Date, limit: number): Promise<number>;
  };
  log: { info(fields: { deleted: number }, message: string): void };
}

/**
 * Deletes expired results in portions and returns how many. When the signal
 * aborts, the current portion is finished and the rest is left to the next run.
 */
export async function runCleanup(options: CleanupOptions): Promise<number> {
  const { now, retentionDays, signal, store, log } = options;
  const before = new Date(now.getTime() - retentionDays * DAY_MS);
  let deleted = 0;
  try {
    while (!signal.aborted) {
      const portion = await store.deleteResults(before, PORTION);
      deleted += portion;
      if (portion < PORTION) break;
    }
  } finally {
    // Also after a failure: the portions before it are gone for good.
    if (deleted > 0) log.info({ deleted }, 'old check results deleted');
  }
  return deleted;
}

export interface RepeatOptions {
  cleanup: () => Promise<number>;
  /** Waits, but no longer than until the signal aborts. */
  pause: (ms: number) => Promise<void>;
  signal: AbortSignal;
  log: { error(fields: { reason: string }, message: string): void };
}

/** Cleans up at once and then an hour after the end of each run, until the signal aborts. */
export async function repeatCleanup({ cleanup, pause, signal, log }: RepeatOptions): Promise<void> {
  while (!signal.aborted) {
    try {
      await cleanup();
    } catch (error) {
      log.error({ reason: describeError(error) }, 'deleting old check results failed');
    }
    await pause(CLEANUP_EVERY_MS);
  }
}
