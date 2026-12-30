import { Redis } from 'ioredis';
import type { Logger } from 'pino';
import { describeError } from './errors.js';

/**
 * A connection that keeps reconnecting on its own. While it is down, commands
 * fail at once instead of piling up; callers decide when to try again.
 */
export function createRedis(url: string, log: Logger): Redis {
  const redis = new Redis(url, {
    protocol: 2,
    enableOfflineQueue: false,
    autoResendUnfulfilledCommands: false,
    maxRetriesPerRequest: 0,
    connectTimeout: 5_000,
    commandTimeout: 5_000,
    retryStrategy: (attempt) => Math.min(attempt * 200, 2_000),
  });
  let lastReason: string | undefined;
  redis.on('error', (error: unknown) => {
    const reason = describeError(error);
    if (reason !== lastReason) log.warn({ reason }, 'redis connection failed');
    lastReason = reason;
  });
  redis.on('ready', () => {
    lastReason = undefined;
    log.info('redis connected');
  });
  return redis;
}
