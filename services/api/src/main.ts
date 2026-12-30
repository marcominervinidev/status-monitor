import { collectDefaultMetrics, Registry } from 'prom-client';
import { loadConfig } from './config.js';
import { createPool } from './database.js';
import { migrateUntilDone } from './migrations.js';
import { buildServer } from './server.js';
import { runService } from './service.js';
import { createStore } from './store.js';

await runService('api', loadConfig, async (config, log) => {
  const registry = new Registry();
  collectDefaultMetrics({ register: registry });
  const pool = createPool(config.databaseUrl, log);
  const app = buildServer({
    version: config.appVersion,
    checks: {
      // Reads a table of the application: without the schema the api is not ready.
      postgres: async () => {
        await pool.query('SELECT 1 FROM monitors LIMIT 1');
      },
    },
    metrics: () => registry.metrics(),
    store: createStore(pool),
    logger: log,
  });
  const stopping = new AbortController();

  await app.listen({ port: config.port, host: '0.0.0.0' });
  const migrating = migrateUntilDone(config.databaseUrl, log, stopping.signal);

  return async () => {
    stopping.abort();
    await migrating;
    await app.close();
    await pool.end();
  };
});
