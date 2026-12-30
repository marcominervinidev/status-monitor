import type pg from 'pg';
import type { CleanupOptions } from './retention.js';
import type { ScheduledMonitor, TickOptions } from './tick.js';

type Store = TickOptions['store'] & CleanupOptions['store'];

export function createStore(pool: pg.Pool): Store {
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

    async deleteResults(before, limit) {
      // The result with the highest id is the state of its monitor, so it stays.
      // ARRAY makes sure that the search runs once; with IN, the planner may repeat it per row.
      // Skipping locked rows rules out a deadlock with the api deleting a monitor.
      const { rowCount } = await pool.query(
        `DELETE FROM check_results
          WHERE id = ANY (ARRAY(
            SELECT id FROM check_results r
             WHERE checked_at < $1
               AND EXISTS (SELECT 1 FROM check_results n
                            WHERE n.monitor_id = r.monitor_id AND n.id > r.id)
             LIMIT $2
               FOR UPDATE OF r SKIP LOCKED))`,
        [before, limit],
      );
      return rowCount ?? 0;
    },
  };
}
