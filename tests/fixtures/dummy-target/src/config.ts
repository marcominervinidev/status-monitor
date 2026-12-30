export type Env = Record<string, string | undefined>;

export interface Config {
  port: number;
  logLevel: string;
}

/** The environment is unusable. The message names the variable. */
export class ConfigError extends Error {}

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace'];

export function loadConfig(env: Env): Config {
  const port = env['PORT'];
  if (!port) throw new ConfigError('PORT is required but not set');
  if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65_535) {
    throw new ConfigError('PORT must be a whole number from 1 to 65535');
  }
  const logLevel = env['LOG_LEVEL'] || 'info';
  if (!LOG_LEVELS.includes(logLevel)) {
    throw new ConfigError(`LOG_LEVEL must be one of ${LOG_LEVELS.join(', ')}`);
  }
  return { port: Number(port), logLevel };
}
