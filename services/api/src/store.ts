import type pg from 'pg';
import type { CheckResult, Incident, Monitor, MonitorInput, MonitorStore } from './server.js';

const LIMIT = 100;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const SELECT_MONITOR = `
  SELECT m.id, m.name, m.url, m.active,
         m.interval_seconds AS "intervalSeconds",
         m.expected_status AS "expectedStatus",
         m.timeout_seconds AS "timeoutSeconds",
         CASE latest.success WHEN true THEN 'up' WHEN false THEN 'down' ELSE 'unknown' END AS state,
         latest.checked_at AS "lastCheckedAt"
    FROM monitors m
    LEFT JOIN LATERAL (
      SELECT success, checked_at FROM check_results
       WHERE monitor_id = m.id ORDER BY id DESC LIMIT 1
    ) latest ON true`;

/** A row as the driver returns it: timestamps are dates. */
type Row<T, Timestamps extends keyof T> = Omit<T, Timestamps> & {
  [Key in Timestamps]: null extends T[Key] ? Date | null : Date;
};

export function createStore(pool: pg.Pool): MonitorStore {
  async function get(id: string): Promise<Monitor | null> {
    // PostgreSQL would answer an id that is no UUID with an error.
    if (!UUID.test(id)) return null;
    const { rows } = await pool.query<Row<Monitor, 'lastCheckedAt'>>(
      `${SELECT_MONITOR} WHERE m.id = $1`,
      [id],
    );
    return rows[0] ? toMonitor(rows[0]) : null;
  }

  return {
    get,

    async list() {
      const { rows } = await pool.query<Row<Monitor, 'lastCheckedAt'>>(
        `${SELECT_MONITOR} ORDER BY lower(m.name), m.id`,
      );
      return rows.map(toMonitor);
    },

    async create(input) {
      const { rows } = await pool.query<{ id: string }>(
        `INSERT INTO monitors
           (name, url, interval_seconds, expected_status, timeout_seconds, active)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        columns(input),
      );
      const [created] = rows;
      if (!created) throw new Error('INSERT returned no row');
      return { ...input, id: created.id, state: 'unknown', lastCheckedAt: null };
    },

    async update(id, input) {
      if (!UUID.test(id)) return null;
      await pool.query(
        `UPDATE monitors
            SET name = $1, url = $2, interval_seconds = $3, expected_status = $4,
                timeout_seconds = $5, active = $6
          WHERE id = $7`,
        [...columns(input), id],
      );
      return get(id);
    },

    async remove(id) {
      if (!UUID.test(id)) return false;
      const { rowCount } = await pool.query('DELETE FROM monitors WHERE id = $1', [id]);
      return rowCount === 1;
    },

    async listResults(id) {
      if (!(await get(id))) return null;
      const { rows } = await pool.query<Row<CheckResult, 'checkedAt'>>(
        `SELECT id, success, error, checked_at AS "checkedAt", status_code AS "statusCode",
                duration_ms AS "durationMs"
           FROM check_results
          WHERE monitor_id = $1
          ORDER BY check_results.id DESC
          LIMIT ${LIMIT}`,
        [id],
      );
      return rows.map((row) => ({ ...row, checkedAt: row.checkedAt.toISOString() }));
    },

    async listIncidents() {
      const { rows } = await pool.query<Row<Incident, 'startedAt' | 'endedAt'>>(
        `SELECT i.id, i.monitor_id AS "monitorId", m.name AS "monitorName",
                i.started_at AS "startedAt", i.ended_at AS "endedAt"
           FROM incidents i JOIN monitors m ON m.id = i.monitor_id
          ORDER BY i.ended_at IS NULL DESC, i.started_at DESC
          LIMIT ${LIMIT}`,
      );
      return rows.map((row) => ({
        ...row,
        startedAt: row.startedAt.toISOString(),
        endedAt: row.endedAt?.toISOString() ?? null,
      }));
    },
  };
}

function toMonitor(row: Row<Monitor, 'lastCheckedAt'>): Monitor {
  return { ...row, lastCheckedAt: row.lastCheckedAt?.toISOString() ?? null };
}

function columns(input: MonitorInput): unknown[] {
  const { name, url, intervalSeconds, expectedStatus, timeoutSeconds, active } = input;
  return [name, url, intervalSeconds, expectedStatus, timeoutSeconds, active];
}
