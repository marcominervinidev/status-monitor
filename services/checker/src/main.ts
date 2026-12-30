import { lookup } from 'node:dns/promises';
import { hostname } from 'node:os';
import { runCheck } from './check.js';
import { loadConfig } from './config.js';
import { checkDatabase, createPool, waitForDatabase } from './database.js';
import { createMetrics } from './metrics.js';
import { processJob, type CheckJob, type CheckOutcome } from './process-job.js';
import { CHECKS_STREAM, createJobQueue, publishTransition } from './queue.js';
import { createRedis } from './redis.js';
import { buildServer } from './server.js';
import { runService } from './service.js';
import { createStore } from './store.js';
import { createStreamConsumer } from './stream.js';
import { createWorker } from './worker.js';

const GRACE_MS = 8_000;

await runService('checker', loadConfig, async (config, log) => {
  const metrics = createMetrics();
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
    metrics: () => metrics.render(),
    logger: log,
  });

  async function check(job: CheckJob, signal?: AbortSignal): Promise<CheckOutcome> {
    const outcome = await runCheck(job, {
      allowPrivateTargets: config.allowPrivateTargets,
      resolve: async (host) => (await lookup(host, { all: true })).map(({ address }) => address),
      ...(signal && { signal }),
    });
    metrics.recordCheck(outcome.success ? 'success' : 'failure', outcome.durationMs / 1_000);
    log.info({ jobId: job.jobId, monitorId: job.monitorId, ...outcome }, 'check finished');
    return outcome;
  }

  const deps = {
    store: createStore(pool),
    check,
    publish: (event: Parameters<typeof publishTransition>[1]) => publishTransition(redis, event),
  };
  const consumer = createStreamConsumer({
    redis,
    reader,
    stream: CHECKS_STREAM,
    group: 'checkers',
    consumer: `${hostname()}-${process.pid}`,
  });
  const worker = createWorker({
    queue: createJobQueue(consumer, log),
    handle: (job, signal) => processJob(job, deps, signal),
    concurrency: config.checkConcurrency,
    log,
  });

  const stopping = new AbortController();
  async function startWorker(): Promise<void> {
    if (!(await waitForDatabase(pool, log, stopping.signal))) return;
    worker.start();
    log.info({ concurrency: config.checkConcurrency }, 'waiting for checks');
  }

  await app.listen({ port: config.port, host: '0.0.0.0' });
  const started = startWorker();

  return async () => {
    stopping.abort();
    await started;
    await worker.stop(GRACE_MS);
    await consumer.leave();
    await app.close();
    redis.disconnect();
    reader.disconnect();
    await pool.end();
  };
});
