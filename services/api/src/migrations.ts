import { setTimeout as sleep } from 'node:timers/promises';
import pg from 'pg';
import type { Logger } from 'pino';
import { describeError } from './errors.js';

/**
 * The schema of the whole application; the other services only wait for it. The
 * version is the position in this list, so entries are added, never changed.
 */
const MIGRATIONS = [
  `
  CREATE TABLE monitors (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    url text NOT NULL,
    interval_seconds integer NOT NULL,
    expected_status integer NOT NULL,
    timeout_seconds integer NOT NULL,
    active boolean NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    last_scheduled_at timestamptz
  );

  CREATE TABLE incidents (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    monitor_id uuid NOT NULL REFERENCES monitors ON DELETE CASCADE,
    started_at timestamptz NOT NULL,
    ended_at timestamptz
  );
  CREATE INDEX incidents_by_monitor ON incidents (monitor_id);
  CREATE UNIQUE INDEX one_open_incident_per_monitor
    ON incidents (monitor_id) WHERE ended_at IS NULL;

  CREATE TABLE check_results (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    job_id text NOT NULL UNIQUE,
    monitor_id uuid NOT NULL REFERENCES monitors ON DELETE CASCADE,
    checked_at timestamptz NOT NULL,
    success boolean NOT NULL,
    status_code integer,
    duration_ms integer NOT NULL,
    error text,
    transition text CHECK (transition IN ('opened', 'closed')),
    incident_id uuid REFERENCES incidents ON DELETE CASCADE,
    CHECK ((transition IS NULL) = (incident_id IS NULL))
  );
  CREATE INDEX check_results_latest ON check_results (monitor_id, id DESC);
  CREATE INDEX check_results_by_incident
    ON check_results (incident_id) WHERE incident_id IS NOT NULL;

  CREATE TABLE notifications (
    incident_id uuid NOT NULL REFERENCES incidents ON DELETE CASCADE,
    kind text NOT NULL CHECK (kind IN ('opened', 'closed')),
    notified_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (incident_id, kind)
  );
  `,
];

/** Any fixed number: it makes instances that start together take turns. */
const MIGRATION_LOCK = 7_283_001;

/** Brings the schema up to date, trying again until it works or the signal aborts. */
export async function migrateUntilDone(
  connectionString: string,
  log: Logger,
  signal: AbortSignal,
): Promise<void> {
  let lastReason: string | undefined;
  while (!signal.aborted) {
    try {
      const applied = await migrate(connectionString);
      log.info({ applied, version: MIGRATIONS.length }, 'database schema is up to date');
      return;
    } catch (error) {
      const reason = describeError(error);
      if (reason !== lastReason) log.warn({ reason }, 'cannot prepare the database schema yet');
      lastReason = reason;
    }
    await sleep(1_000, undefined, { signal }).catch(() => {});
  }
}

/** Applies what is missing in one transaction and returns how many migrations that were. */
async function migrate(connectionString: string): Promise<number> {
  const client = new pg.Client({ connectionString, connectionTimeoutMillis: 5_000 });
  // A lost connection also rejects the running query, which is where it is handled.
  client.on('error', () => {});
  try {
    await client.connect();
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [MIGRATION_LOCK]);
    await client.query(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
         version integer PRIMARY KEY,
         applied_at timestamptz NOT NULL DEFAULT now()
       )`,
    );
    const { rows } = await client.query<{ version: number | null }>(
      'SELECT max(version) AS version FROM schema_migrations',
    );
    const current = rows[0]?.version ?? 0;
    const missing = MIGRATIONS.slice(current);
    for (const [index, sql] of missing.entries()) {
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (version) VALUES ($1)', [
        current + index + 1,
      ]);
    }
    await client.query('COMMIT');
    return missing.length;
  } finally {
    // Without a COMMIT, closing the connection rolls everything back.
    await client.end().catch(() => {});
  }
}
