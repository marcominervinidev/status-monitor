import type { Redis } from 'ioredis';
import type { TickOptions } from './tick.js';

/** Redis stream the checkers read from; the name is a contract between the services. */
const CHECKS_STREAM = 'status-monitor:checks';

export function createQueue(redis: Redis): TickOptions['queue'] {
  return {
    async enqueue(job) {
      await redis.xadd(CHECKS_STREAM, '*', 'body', JSON.stringify(job));
    },
  };
}
