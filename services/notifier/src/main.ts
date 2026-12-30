import { hostname } from 'node:os';
import { collectDefaultMetrics, Registry } from 'prom-client';
import { loadConfig } from './config.js';
import { consumeTransitions } from './consume.js';
import { checkDatabase, createPool, waitForDatabase } from './database.js';
import { handleTransition } from './notify.js';
import { createRedis } from './redis.js';
import { buildServer } from './server.js';
import { runService } from './service.js';
import { createStore } from './store.js';
import { createStreamConsumer } from './stream.js';

/** Redis stream the checkers write to; the name is a contract between the services. */
const TRANSITIONS_STREAM = 'status-monitor:transitions';

await runService('notifier', loadConfig, async (config, log) => {
  const registry = new Registry();
  collectDefaultMetrics({ register: registry });
  const pool = createPool(config.databaseUrl, log);
  const redis = createRedis(config.redisUrl, log);
  const reader = createRedis(config.redisUrl, log);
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
  const deps = { store: createStore(pool), webhookUrl: config.notifyWebhookUrl, log };
  const consumer = createStreamConsumer({
    redis,
    reader,
    stream: TRANSITIONS_STREAM,
    group: 'notifiers',
    consumer: `${hostname()}-${process.pid}`,
  });

  async function notify(): Promise<void> {
    if (!(await waitForDatabase(pool, log, stopping.signal))) return;
    log.info({ webhook: config.notifyWebhookUrl !== undefined }, 'waiting for transitions');
    await consumeTransitions(
      consumer,
      (event) => handleTransition(event, deps),
      log,
      stopping.signal,
    );
  }

  await app.listen({ port: config.port, host: '0.0.0.0' });
  const notifying = notify();

  return async () => {
    stopping.abort();
    await notifying;
    await consumer.leave();
    await app.close();
    redis.disconnect();
    reader.disconnect();
    await pool.end();
  };
});
