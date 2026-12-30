import { readFileSync } from 'node:fs';
import { errorCode } from './errors.js';

export type Env = Record<string, string | undefined>;

export interface Config {
  port: number;
  databaseUrl: string;
  redisUrl: string;
  /** Without a webhook, notifications are only logged. */
  notifyWebhookUrl: string | undefined;
  logLevel: string;
  appVersion: string;
}

/** The environment is unusable. The message names the variable, never its value. */
export class ConfigError extends Error {}

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace'];

export function loadConfig(env: Env): Config {
  return {
    port: positiveInteger(env, 'PORT', 65_535),
    databaseUrl: url('DATABASE_URL', present('DATABASE_URL', secret(env, 'DATABASE_URL'))),
    redisUrl: url('REDIS_URL', present('REDIS_URL', env['REDIS_URL']), ['redis:', 'rediss:']),
    notifyWebhookUrl: webhookUrl(env),
    logLevel: logLevel(env),
    appVersion: env['APP_VERSION'] || 'dev',
  };
}

function webhookUrl(env: Env): string | undefined {
  const value = secret(env, 'NOTIFY_WEBHOOK_URL');
  return value ? url('NOTIFY_WEBHOOK_URL', value, ['http:', 'https:']) : undefined;
}

function present(name: string, value: string | undefined): string {
  if (!value) throw new ConfigError(`${name} is required but not set`);
  return value;
}

function positiveInteger(env: Env, name: string, max: number): number {
  const value = present(name, env[name]);
  const number = /^\d+$/.test(value) ? Number(value) : 0;
  if (number < 1 || number > max) {
    throw new ConfigError(`${name} must be a whole number from 1 to ${max}`);
  }
  return number;
}

function url(name: string, value: string, protocols?: string[]): string {
  if (!URL.canParse(value)) throw new ConfigError(`${name} is not a valid URL`);
  if (protocols && !protocols.includes(new URL(value).protocol)) {
    throw new ConfigError(`${name} must start with ${protocols.join('// or ')}//`);
  }
  return value;
}

/** Reads a secret from NAME or from the file named by NAME_FILE, but never from both. */
function secret(env: Env, name: string): string | undefined {
  const value = env[name];
  const fileVariable = `${name}_FILE`;
  const path = env[fileVariable];
  if (!path) return value;
  if (value) throw new ConfigError(`set either ${name} or ${fileVariable}, not both`);

  let content: string;
  try {
    content = readFileSync(path, 'utf8');
  } catch (error) {
    throw new ConfigError(`${fileVariable} names a file that cannot be read (${errorCode(error)})`);
  }
  const fromFile = content.replace(/\r?\n$/, '');
  if (!fromFile) throw new ConfigError(`${fileVariable} names an empty file`);
  return fromFile;
}

function logLevel(env: Env): string {
  const level = env['LOG_LEVEL'] || 'info';
  if (!LOG_LEVELS.includes(level)) {
    throw new ConfigError(`LOG_LEVEL must be one of ${LOG_LEVELS.join(', ')}`);
  }
  return level;
}
