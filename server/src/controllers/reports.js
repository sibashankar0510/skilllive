import { z } from 'zod';
import { query } from '../config/db.js';
import { AppError, notFound } from '../utils/http.js';
import { notify } from '../services/notifications.js';
import { getIO } from '../services/realtime.js';

export const schemas = {
  create: z.object({
    targetType: z.enum(['user', 'message', 'class', 'group']),
    targetId: z.uuid(),
    reason: z.enum(['inappropriate_content', 'inappropriate_behaviour', 'harassment', 'spam', 'unsafe', 'other']),
    details: z.string().trim().max(1000).default(''),
  }),
  review: z.object({
    status: z.enum(['reviewing', 'resolved', 'dismissed']),
    note: z.string().trim().max(1000).optional(),
    suspendUser: z.boolean().optional(),
  }),
};

const TABLES = { user: 'users', message: 'messages', class: 'classes', group: 'study_groups' };

export async function create(req, res) {
  const { targetType, targetId, reason, details } = req.valid.body;
  const exists = await query(`SELECT 1 FROM ${TABLES[targetType]} WHERE id=$1`, [targetId]);
  if (!exists.rowCount) throw notFound('Reported item');
  if (targetType === 'user' && targetId === req.user.id) throw new AppError(400, "You can't report yourself.");
  const dupe = await query(`SELECT 1 FROM reports WHERE reporter_id=$1 AND target_type=$2 AND target_id=$3 AND status IN ('open','reviewing')`, [req.user.id, targetType, targetId]);
  if (dupe.rowCount) throw new AppError(409, 'You already reported this. A moderator will review it.');
  const { rows } = await query('INSERT INTO reports(reporter_id,target_type,target_id,reason,details) VALUES ($1,$2,$3,$4,$5) RETURNING id,status', [req.user.id, targetType, targetId, reason, details]);
  const mods = await query(`SELECT id FROM users WHERE role IN ('moderator','admin') AND is_suspended=false`);
  await Promise.all(mods.rows.map((m) => notify(m.id, { type: 'moderation', title: 'New report to review', body: `${targetType} · ${reason.replace(/_/g, ' ')}`, link: '/moderation' })));
  res.status(201).json({ report: rows[0] });
}

export async function mine(req, res) {
  const { rows } = await query('SELECT id,target_type,reason,status,created_at FROM reports WHERE reporter_id=$1 ORDER BY created_at DESC LIMIT 30', [req.user.id]);
  res.json({ reports: rows });
}

export async function queue(req, res) {
  const status = ['open', 'reviewing', 'resolved', 'dismissed'].includes(req.query.status) ? req.query.status : 'open';
  const { rows } = await query(
    `SELECT r.*, rp.display_name AS reporter_name,
        CASE r.target_type
          WHEN 'user' THEN (SELECT username FROM users WHERE id=r.target_id)
          WHEN 'message' THEN (SELECT left(body,200) FROM messages WHERE id=r.target_id)
          WHEN 'class' THEN (SELECT title FROM classes WHERE id=r.target_id)
          WHEN 'group' THEN (SELECT name FROM study_groups WHERE id=r.target_id) END AS target_preview,
        CASE r.target_type
          WHEN 'user' THEN r.target_id
          WHEN 'message' THEN (SELECT user_id FROM messages WHERE id=r.target_id)
          WHEN 'class' THEN (SELECT host_id FROM classes WHERE id=r.target_id)
          WHEN 'group' THEN (SELECT owner_id FROM study_groups WHERE id=r.target_id) END AS target_user_id
       FROM reports r JOIN profiles rp ON rp.user_id=r.reporter_id WHERE r.status=$1 ORDER BY r.created_at ASC LIMIT 100`, [status]);
  res.json({ reports: rows });
}

export async function review(req, res) {
  const { status, note, suspendUser } = req.valid.body;
  const r = (await query('SELECT * FROM reports WHERE id=$1', [req.params.id])).rows[0];
  if (!r) throw notFound('Report');
  await query('UPDATE reports SET status=$2, moderator_id=$3, moderator_note=$4 WHERE id=$1', [r.id, status, req.user.id, note ?? null]);
  if (suspendUser) {
    const target = (await query(`SELECT CASE $1 WHEN 'user' THEN $2::uuid
        WHEN 'message' THEN (SELECT user_id FROM messages WHERE id=$2)
        WHEN 'class' THEN (SELECT host_id FROM classes WHERE id=$2)
        WHEN 'group' THEN (SELECT owner_id FROM study_groups WHERE id=$2) END AS uid`, [r.target_type, r.target_id])).rows[0]?.uid;
    if (target) {
      const t = (await query('SELECT role FROM users WHERE id=$1', [target])).rows[0];
      if (t && t.role === 'user') {
        await query('UPDATE users SET is_suspended=true WHERE id=$1', [target]);
        getIO()?.in(`user:${target}`).disconnectSockets(true);
      }
    }
  }
  if (status !== 'reviewing') await notify(r.reporter_id, { type: 'moderation', title: 'Your report was reviewed', body: status === 'resolved' ? 'A moderator took action. Thanks for helping keep SkillLive safe.' : 'A moderator reviewed it and found no violation.', link: '/feedback' });
  res.json({ ok: true });
}
