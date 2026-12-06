import { query } from '../config/db.js';
import { notifyMany } from './notifications.js';

/** Every minute: remind host + students about classes starting within 15 minutes. */
export function startScheduler() {
  const tick = async () => {
    try {
      const { rows } = await query(
        `UPDATE classes SET reminder_sent=true WHERE status='scheduled' AND reminder_sent=false
           AND starts_at BETWEEN now() AND now() + interval '15 minutes' RETURNING id,title,host_id,starts_at`);
      for (const c of rows) {
        const e = await query('SELECT user_id FROM class_enrollments WHERE class_id=$1', [c.id]);
        await notifyMany([c.host_id, ...e.rows.map((r) => r.user_id)], { type: 'class_reminder', title: `Starting soon: ${c.title}`, body: 'Begins in about 15 minutes.', link: `/classes/${c.id}` });
      }
    } catch (e) { console.error('[scheduler]', e.message); }
  };
  const t = setInterval(tick, 60_000); t.unref(); tick();
}
