import { setTimeout as sleep } from 'node:timers/promises';
import pg from 'pg';
import type { Logger } from 'pino';
import { describeError } from './errors.js';

/** The api service owns the schema; this is the version this service was written for. */
const REQUIRED_SCHEMA_VERSION = 1;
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

/** Resolves when the database answers and the api has brought the schema up to date. */
export async function checkDatabase(pool: pg.Pool): Promise<void> {
  const { rows } = await pool.query<{ version: number | null }>(
    'SELECT max(version) AS version FROM schema_migrations',
  );
  const version = rows[0]?.version ?? 0;
  if (version < REQUIRED_SCHEMA_VERSION) {
    throw new Error(`database schema has version ${version}, need ${REQUIRED_SCHEMA_VERSION}`);
  }
}

/** Waits until the database can be used. Returns false when the signal aborts first. */
export async function waitForDatabase(
  pool: pg.Pool,
  log: Logger,
  signal: AbortSignal,
): Promise<boolean> {
  let lastReason: string | undefined;
  while (!signal.aborted) {
    try {
      await checkDatabase(pool);
      return true;
    } catch (error) {
      const reason = describeError(error);
      if (reason !== lastReason) log.warn({ reason }, 'waiting for the database schema');
      lastReason = reason;
    }
    await sleep(1_000, undefined, { signal }).catch(() => {});
  }
  return false;
}
