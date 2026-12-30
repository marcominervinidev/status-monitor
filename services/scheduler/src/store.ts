import type pg from 'pg';
import type { ScheduledMonitor, TickOptions } from './tick.js';

export function createStore(pool: pg.Pool): TickOptions['store'] {
  return {
    async listMonitors() {
      const { rows } = await pool.query<ScheduledMonitor>(
        `SELECT id, url, active,
                interval_seconds AS "intervalSeconds",
                expected_status AS "expectedStatus",
                timeout_seconds AS "timeoutSeconds",
                last_scheduled_at AS "lastScheduledAt"
           FROM monitors
          WHERE active`,
      );
      return rows;
    },

    async markScheduled(id, scheduledAt) {
      await pool.query('UPDATE monitors SET last_scheduled_at = $2 WHERE id = $1', [
        id,
        scheduledAt,
      ]);
    },
  };
}
