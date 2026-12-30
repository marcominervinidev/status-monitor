import { setTimeout as sleep } from 'node:timers/promises';
import { collectDefaultMetrics, Registry } from 'prom-client';
import { loadConfig } from './config.js';
import { checkDatabase, createPool, waitForDatabase } from './database.js';
import { describeError } from './errors.js';
import { createQueue } from './queue.js';
import { createRedis } from './redis.js';
import { repeatCleanup, runCleanup } from './retention.js';
import { buildServer } from './server.js';
import { runService } from './service.js';
import { createStore } from './store.js';
import { runTick } from './tick.js';

const TICK_EVERY_MS = 1_000;

await runService('scheduler', loadConfig, async (config, log) => {
  const registry = new Registry();
  collectDefaultMetrics({ register: registry });
  const pool = createPool(config.databaseUrl, log);
  const redis = createRedis(config.redisUrl, log);
  const app = buildServer({
    version: config.appVersion,
    checks: {
      postgres: () => checkDatabase(pool),
      redis: async () => {
        await redis.ping();
      },
    },
    metrics: () => registry.metrics(),
    logger: log,
  });
  const stopping = new AbortController();
  const store = createStore(pool);
  const queue = createQueue(redis);

  async function work(): Promise<void> {
    if (!(await waitForDatabase(pool, log, stopping.signal))) return;
    // Side by side, so that a long cleanup never holds up a check that is due.
    await Promise.all([scheduleChecks(), deleteOldResults()]);
  }

  function pause(ms: number): Promise<void> {
    return sleep(ms, undefined, { signal: stopping.signal }).catch(() => {});
  }

  async function scheduleChecks(): Promise<void> {
    log.info('scheduling checks');
    while (!stopping.signal.aborted) {
      try {
        const jobs = await runTick({ now: new Date(), store, queue });
        if (jobs > 0) log.info({ jobs }, 'checks scheduled');
      } catch (error) {
        log.error({ reason: describeError(error) }, 'scheduling failed, trying again');
      }
      await pause(TICK_EVERY_MS);
    }
  }

  function deleteOldResults(): Promise<void> {
    const { retentionDays } = config;
    const { signal } = stopping;
    return repeatCleanup({
      cleanup: () => runCleanup({ now: new Date(), retentionDays, signal, store, log }),
      pause,
      signal,
      log,
    });
  }

  await app.listen({ port: config.port, host: '0.0.0.0' });
  const working = work();

  return async () => {
    stopping.abort();
    await working;
    await app.close();
    redis.disconnect();
    await pool.end();
  };
});
