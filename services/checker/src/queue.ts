import type { Redis } from 'ioredis';
import type { Logger } from 'pino';
import type { CheckJob, TransitionEvent } from './process-job.js';
import type { StreamConsumer } from './stream.js';
import type { JobQueue } from './worker.js';

/** Redis streams; the names are a contract between the services. */
export const CHECKS_STREAM = 'status-monitor:checks';
const TRANSITIONS_STREAM = 'status-monitor:transitions';

export function createJobQueue(consumer: StreamConsumer, log: Logger): JobQueue {
  return {
    async next(signal) {
      for (;;) {
        const message = await consumer.next(signal);
        if (!message) return null;
        const job = parseJob(message.body);
        if (job) return { receipt: message.id, job };
        // It would fail on every delivery, so it must not stay in the queue.
        log.error({ messageId: message.id }, 'dropped a message that is not a job');
        await consumer.ack(message.id);
      }
    },
    ack: (receipt) => consumer.ack(receipt),
  };
}

export async function publishTransition(redis: Redis, event: TransitionEvent): Promise<void> {
  await redis.xadd(TRANSITIONS_STREAM, '*', 'body', JSON.stringify(event));
}

function parseJob(body: string): CheckJob | null {
  try {
    const job = JSON.parse(body) as Partial<CheckJob> | null;
    const valid =
      typeof job?.jobId === 'string' &&
      typeof job.monitorId === 'string' &&
      typeof job.url === 'string' &&
      URL.canParse(job.url) &&
      typeof job.expectedStatus === 'number' &&
      typeof job.timeoutSeconds === 'number';
    return valid ? (job as CheckJob) : null;
  } catch {
    return null;
  }
}
