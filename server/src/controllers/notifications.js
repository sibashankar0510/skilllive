import { query } from '../config/db.js';

export async function list(req, res) {
  const { rows } = await query('SELECT * FROM notifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT 60', [req.user.id]);
  const unread = (await query('SELECT count(*)::int AS n FROM notifications WHERE user_id=$1 AND is_read=false', [req.user.id])).rows[0].n;
  res.json({ notifications: rows, unread });
}
export async function markRead(req, res) {
  await query('UPDATE notifications SET is_read=true WHERE id=$1 AND user_id=$2', [req.params.id, req.user.id]);
  res.json({ ok: true });
}
export async function markAllRead(req, res) {
  await query('UPDATE notifications SET is_read=true WHERE user_id=$1 AND is_read=false', [req.user.id]);
  res.json({ ok: true });
}
