import type pg from 'pg';
import { detectTransition, type Transition } from './incident.js';
import type { CheckJob, CheckOutcome, ResultStore, SavedResult } from './process-job.js';

export function createStore(pool: pg.Pool): ResultStore {
  return {
    findResult: (jobId) => findResult(pool, jobId),
    saveResult: (job, outcome) => transaction(pool, (client) => saveResult(client, job, outcome)),
  };
}

async function findResult(db: pg.Pool | pg.PoolClient, jobId: string): Promise<SavedResult | null> {
  const { rows } = await db.query<{
    transition: Transition | null;
    incidentId: string;
    monitorId: string;
    monitorName: string;
    url: string;
    checkedAt: Date;
  }>(
    `SELECT r.transition, r.incident_id AS "incidentId", r.checked_at AS "checkedAt",
            m.id AS "monitorId", m.name AS "monitorName", m.url
       FROM check_results r JOIN monitors m ON m.id = r.monitor_id
      WHERE r.job_id = $1`,
    [jobId],
  );
  const [row] = rows;
  if (!row) return null;
  const { transition: kind, checkedAt, ...details } = row;
  return { transition: kind && { ...details, kind, at: checkedAt.toISOString() } };
}

async function saveResult(
  client: pg.PoolClient,
  job: CheckJob,
  outcome: CheckOutcome,
): Promise<SavedResult | null> {
  // The lock puts all results of a monitor in order, across every instance.
  const monitor = await client.query('SELECT 1 FROM monitors WHERE id = $1 FOR UPDATE', [
    job.monitorId,
  ]);
  if (monitor.rowCount === 0) return null;

  const existing = await findResult(client, job.jobId);
  if (existing) return existing;

  const { rows } = await client.query<{ success: boolean; incidentOpen: boolean }>(
    `SELECT success,
            EXISTS (SELECT 1 FROM incidents
                     WHERE monitor_id = $1 AND ended_at IS NULL) AS "incidentOpen"
       FROM check_results
      WHERE monitor_id = $1
      ORDER BY id DESC
      LIMIT 1`,
    [job.monitorId],
  );
  const transition = detectTransition(rows[0] ?? null, outcome.success);

  // Not now(): that is when the transaction began, before it waited for the lock.
  const clock = await client.query<{ at: Date }>('SELECT clock_timestamp() AS at');
  const checkedAt = clock.rows[0]?.at;
  const incidentId = transition && (await recordIncident(client, job, transition, checkedAt));

  await client.query(
    `INSERT INTO check_results
       (job_id, monitor_id, checked_at, success, status_code, duration_ms, error,
        transition, incident_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      job.jobId,
      job.monitorId,
      checkedAt,
      outcome.success,
      outcome.statusCode,
      outcome.durationMs,
      outcome.error,
      transition,
      incidentId,
    ],
  );
  return findResult(client, job.jobId);
}

async function recordIncident(
  client: pg.PoolClient,
  job: CheckJob,
  transition: Transition,
  at: Date | undefined,
): Promise<string | undefined> {
  const { rows } = await client.query<{ id: string }>(
    transition === 'opened'
      ? 'INSERT INTO incidents (monitor_id, started_at) VALUES ($1, $2) RETURNING id'
      : `UPDATE incidents SET ended_at = $2
          WHERE monitor_id = $1 AND ended_at IS NULL RETURNING id`,
    [job.monitorId, at],
  );
  return rows[0]?.id;
}

async function transaction<T>(
  pool: pg.Pool,
  work: (client: pg.PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  // The pool does not listen while a connection is in use; the query still rejects.
  const ignore = (): void => {};
  client.on('error', ignore);
  let failed = true;
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    failed = false;
    return result;
  } finally {
    client.off('error', ignore);
    // Closing the connection of a failed transaction rolls it back.
    client.release(failed);
  }
}
