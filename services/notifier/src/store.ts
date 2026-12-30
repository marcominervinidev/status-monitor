import type pg from 'pg';
import type { NotifyDeps } from './notify.js';

export function createStore(pool: pg.Pool): NotifyDeps['store'] {
  return {
    async hasNotification(incidentId, kind) {
      const { rowCount } = await pool.query(
        'SELECT 1 FROM notifications WHERE incident_id = $1 AND kind = $2',
        [incidentId, kind],
      );
      return rowCount === 1;
    },

    async saveNotification({ incidentId, kind }) {
      // The incident is gone when its monitor was deleted; then there is nothing to record.
      await pool.query(
        `INSERT INTO notifications (incident_id, kind)
         SELECT id, $2 FROM incidents WHERE id = $1
         ON CONFLICT DO NOTHING`,
        [incidentId, kind],
      );
    },
  };
}
