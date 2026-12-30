import { pino, type Logger } from 'pino';
import { ConfigError, type Env } from './config.js';
import { describeError } from './errors.js';

/** The process must be gone 10 s after SIGTERM, whatever still hangs. */
const FORCED_EXIT_AFTER_MS = 9_500;

/** Ends everything `start` began and resolves when it is safe to exit. */
export type Stop = () => Promise<void>;

/**
 * Runs a service from start to exit: checks the configuration, starts it and
 * stops it on SIGTERM or SIGINT. Every line on standard output is JSON.
 */
export async function runService<Config extends { logLevel: string }>(
  name: string,
  loadConfig: (env: Env) => Config,
  start: (config: Config, log: Logger) => Promise<Stop>,
): Promise<void> {
  let log = createLogger(name, 'info');

  const fail = (error: unknown): never => {
    log.fatal({ err: error }, 'service failed');
    process.exit(1);
  };
  process.on('uncaughtException', fail);

  try {
    const config = loadConfig(process.env);
    log = createLogger(name, config.logLevel);
    stopOnSignal(log, await start(config, log));
  } catch (error) {
    if (!(error instanceof ConfigError)) fail(error);
    log.fatal(`invalid configuration: ${describeError(error)}`);
    process.exit(1);
  }
}

function createLogger(service: string, level: string): Logger {
  return pino({
    level,
    base: { service },
    timestamp: pino.stdTimeFunctions.isoTime,
    formatters: { level: (label) => ({ level: label }) },
  });
}

function stopOnSignal(log: Logger, stop: Stop): void {
  let stopping = false;
  const handle = (signal: NodeJS.Signals): void => {
    if (stopping) return;
    stopping = true;
    log.info({ signal }, 'stopping');
    setTimeout(() => {
      log.warn('stopping took too long, exiting anyway');
      process.exit(0);
    }, FORCED_EXIT_AFTER_MS);
    stop().then(
      () => {
        log.info('stopped');
        process.exit(0);
      },
      (error: unknown) => {
        log.error({ err: error }, 'stopping failed');
        process.exit(1);
      },
    );
  };
  process.on('SIGTERM', handle);
  process.on('SIGINT', handle);
}
