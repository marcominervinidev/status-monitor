import { pino } from 'pino';
import { ConfigError, loadConfig, type Config } from './config.ts';
import { buildServer } from './server.ts';

const log = pino({
  base: { service: 'dummy-target' },
  timestamp: pino.stdTimeFunctions.isoTime,
  formatters: { level: (label) => ({ level: label }) },
});

function readConfig(): Config {
  try {
    return loadConfig(process.env);
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    log.fatal(`invalid configuration: ${error.message}`);
    process.exit(1);
  }
}

const config = readConfig();
log.level = config.logLevel;
const app = buildServer({ logger: log });

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => {
    log.info({ signal }, 'stopping');
    // Exits at once: the timer of a slow answer would keep the process alive.
    void app.close().then(() => process.exit(0));
  });
}

await app.listen({ port: config.port, host: '0.0.0.0' });
