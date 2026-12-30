import pg from 'pg';
import type { Logger } from 'pino';
import { describeError } from './errors.js';

const TIMEOUT_MS = 5_000;

export function createPool(connectionString: string, log: Logger): pg.Pool {
  const pool = new pg.Pool({
    connectionString,
    connectionTimeoutMillis: TIMEOUT_MS,
    query_timeout: TIMEOUT_MS,
    statement_timeout: TIMEOUT_MS,
  });
  // Without a listener, a dropped idle connection would end the process.
  pool.on('error', (error) => {
    log.warn({ reason: describeError(error) }, 'idle database connection lost');
  });
  return pool;
}
