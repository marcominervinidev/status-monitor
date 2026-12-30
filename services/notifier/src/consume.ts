import { setTimeout as sleep } from 'node:timers/promises';
import type { Logger } from 'pino';
import { describeError } from './errors.js';
import type { TransitionEvent } from './notify.js';
import type { StreamConsumer } from './stream.js';

const RETRY_AFTER_MS = 1_000;

/**
 * Handles transitions one after the other until the signal aborts; the one in
 * progress is finished. A failed transition stays in the queue.
 */
export async function consumeTransitions(
  consumer: StreamConsumer,
  handle: (event: TransitionEvent) => Promise<void>,
  log: Logger,
  signal: AbortSignal,
): Promise<void> {
  while (!signal.aborted) {
    try {
      const message = await consumer.next(signal);
      if (!message) return;
      const event = parseEvent(message.body);
      if (event) await handle(event);
      // It would fail on every delivery, so it must not stay in the queue.
      else log.error({ messageId: message.id }, 'dropped a message that is not a transition');
      await consumer.ack(message.id);
    } catch (error) {
      log.error({ reason: describeError(error) }, 'cannot handle transitions, trying again');
      await sleep(RETRY_AFTER_MS, undefined, { signal }).catch(() => {});
    }
  }
}

function parseEvent(body: string): TransitionEvent | null {
  try {
    const event = JSON.parse(body) as Partial<TransitionEvent> | null;
    const valid =
      typeof event?.incidentId === 'string' &&
      typeof event.monitorId === 'string' &&
      typeof event.monitorName === 'string' &&
      typeof event.url === 'string' &&
      (event.kind === 'opened' || event.kind === 'closed') &&
      typeof event.at === 'string';
    return valid ? (event as TransitionEvent) : null;
  } catch {
    return null;
  }
}
