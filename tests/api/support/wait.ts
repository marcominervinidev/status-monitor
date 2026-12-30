import { setTimeout as sleep } from 'node:timers/promises';
import { getConfig } from './config.ts';

const POLL_EVERY_MS = 200;

/** Asks again until the answer fits; fails with the last answer at the upper limit. */
export async function waitUntil<T>(
  expectation: string,
  ask: () => Promise<T>,
  fits: (value: T) => boolean,
): Promise<T> {
  const { stateTimeoutMs } = getConfig();
  const deadline = Date.now() + stateTimeoutMs;
  for (;;) {
    const value = await ask();
    if (fits(value)) return value;
    if (Date.now() >= deadline) {
      throw new Error(
        `Not within ${stateTimeoutMs} ms: ${expectation}. Last answer: ${JSON.stringify(value)}`,
      );
    }
    await sleep(POLL_EVERY_MS);
  }
}
