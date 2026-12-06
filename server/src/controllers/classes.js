import { z } from 'zod';
import { query, tx } from '../config/db.js';
import { AppError, forbidden, notFound } from '../utils/http.js';
import { CLASS_VISIBLE_SQL, isBlockedEitherWay } from '../services/access.js';
import { CLASS_SELECT, CLASS_FROM, insertClass, getClassRoomId } from '../services/classes.js';
import { notify, notifyMany } from '../services/notifications.js';
import { emitToRoom } from '../services/realtime.js';
import { closeRoom } from '../services/livekit.js';

const httpsUrl = z.url().max(500).refine((u) => u.startsWith('https://'), 'Use an https:// link');
const classBody = z.object({
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().max(2000).default(''),
  category: z.string().trim().min(2).max(40),
  level: z.enum(['beginner', 'intermediate', 'advanced']),
  sessionType: z.enum(['instructor_led', 'collaborative', 'discussion', 'practice']),
  startsAt: z.coerce.date().refine((d) => d.getTime() > Date.now() - 5 * 60_000, 'Start time must be in the future'),
  durationMin: z.coerce.number().int().min(10).max(480),
  maxParticipants: z.coerce.number().int().min(2).max(100),
  thumbnailUrl: z.union([httpsUrl, z.literal('')]).optional(),
  groupId: z.uuid().optional(),
});
export const schemas = { create: classBody, update: classBody.omit({ groupId: true }).partial() };

export async function list(req, res) {
  const { q = '', category = '', level = '', type = '', status = 'all', page = '1' } = req.query;
  const params = [req.user.id];
  const where = [`c.status IN ('scheduled','live')`, CLASS_VISIBLE_SQL];
  if (q) { params.push(`%${String(q).replace(/[%_]/g, '')}%`); where.push(`(c.title ILIKE $${params.length} OR c.description ILIKE $${params.length} OR c.category ILIKE $${params.length} OR p.display_name ILIKE $${params.length})`); }
  if (category) { params.push(category); where.push(`c.category = $${params.length}`); }
  if (['beginner', 'intermediate', 'advanced'].includes(level)) { params.push(level); where.push(`c.level = $${params.length}`); }
  if (['instructor_led', 'collaborative', 'discussion', 'practice'].includes(type)) { params.push(type); where.push(`c.session_type = $${params.length}`); }
  if (status === 'live') where.push(`c.status='live'`);
  if (status === 'upcoming') where.push(`c.status='scheduled'`);
  if (status === 'group') where.push(`c.group_id IS NOT NULL`);
  where.push(`NOT EXISTS (SELECT 1 FROM user_blocks b WHERE b.blocker_id=c.host_id AND b.blocked_id=$1)`);
  const limit = 12, offset = (Math.max(1, Number(page) || 1) - 1) * limit;
  const { rows } = await query(
    `SELECT ${CLASS_SELECT} ${CLASS_FROM} WHERE ${where.join(' AND ')}
      ORDER BY (c.status='live') DESC, c.starts_at ASC LIMIT ${limit + 1} OFFSET ${offset}`, params);
  const cats = await query(`SELECT DISTINCT category FROM classes WHERE status IN ('scheduled','live') ORDER BY category`);
  res.json({ classes: rows.slice(0, limit), hasMore: rows.length > limit, categories: cats.rows.map((r) => r.category) });
}

async function loadVisible(userId, classId) {
  const { rows } = await query(`SELECT ${CLASS_SELECT} ${CLASS_FROM} WHERE c.id=$2 AND ${CLASS_VISIBLE_SQL}`, [userId, classId]);
  if (!rows[0]) throw notFound('Class');
  return rows[0];
}

export async function get(req, res) {
  const c = await loadVisible(req.user.id, req.params.id);
  const roomId = await getClassRoomId(c.id);
  const people = await query(
    `SELECT u.id,u.username,p.display_name,p.avatar_url FROM class_enrollments e JOIN users u ON u.id=e.user_id JOIN profiles p ON p.user_id=u.id
      WHERE e.class_id=$1 ORDER BY e.enrolled_at LIMIT 30`, [c.id]);
  const group = c.group_id ? (await query('SELECT id,name,is_private FROM study_groups WHERE id=$1', [c.group_id])).rows[0] : null;
  res.json({ class: c, roomId: (c.is_host || c.is_enrolled) ? roomId : null, participants: people.rows, group });
}

export async function create(req, res) {
  const d = req.valid.body;
  const row = await tx(async (c) => {
    if (d.groupId) {
      const m = await c.query('SELECT 1 FROM group_members WHERE group_id=$1 AND user_id=$2', [d.groupId, req.user.id]);
      if (!m.rowCount) throw forbidden('Join the group before scheduling a session for it.');
    }
    return insertClass(c, req.user.id, d);
  });
  if (d.groupId) {
    const members = await query('SELECT user_id FROM group_members WHERE group_id=$1 AND user_id<>$2', [d.groupId, req.user.id]);
    await notifyMany(members.rows.map((r) => r.user_id), { type: 'group_session', title: `New group session: ${row.title}`, body: `${req.user.display_name} scheduled a session.`, link: `/classes/${row.id}` });
  }
  res.status(201).json({ class: row });
}

async function ownClass(req, client = null) {
  const q = client ? client.query.bind(client) : query;
  const { rows } = await q('SELECT * FROM classes WHERE id=$1' + (client ? ' FOR UPDATE' : ''), [req.params.id]);
  if (!rows[0]) throw notFound('Class');
  if (rows[0].host_id !== req.user.id) throw forbidden('Only the host can do this.');
  return rows[0];
}

export async function update(req, res) {
  const cls = await ownClass(req);
  if (cls.status !== 'scheduled') throw new AppError(409, 'Only scheduled classes can be edited.');
  const d = req.valid.body;
  const map = { title: 'title', description: 'description', category: 'category', level: 'level', sessionType: 'session_type', startsAt: 'starts_at', durationMin: 'duration_min', maxParticipants: 'max_participants', thumbnailUrl: 'thumbnail_url' };
  const sets = [], vals = [req.params.id];
  for (const [k, col] of Object.entries(map)) if (d[k] !== undefined) { vals.push(k === 'thumbnailUrl' ? (d[k] || null) : d[k]); sets.push(`${col}=$${vals.length}`); }
  if (d.startsAt) sets.push('reminder_sent=false');
  if (d.maxParticipants !== undefined) {
    const n = (await query('SELECT count(*)::int AS n FROM class_enrollments WHERE class_id=$1', [cls.id])).rows[0].n;
    if (d.maxParticipants < n) throw new AppError(409, `${n} students already joined, so the limit can't go lower than that.`);
  }
  if (!sets.length) return res.json({ class: cls });
  const { rows } = await query(`UPDATE classes SET ${sets.join(',')} WHERE id=$1 RETURNING *`, vals);
  const enrolled = await query('SELECT user_id FROM class_enrollments WHERE class_id=$1', [cls.id]);
  await notifyMany(enrolled.rows.map((r) => r.user_id), { type: 'class_updated', title: `Class updated: ${rows[0].title}`, body: 'The host changed the class details. Check the time before you join.', link: `/classes/${cls.id}` });
  res.json({ class: rows[0] });
}

export async function cancel(req, res) {
  const cls = await ownClass(req);
  if (!['scheduled', 'live'].includes(cls.status)) throw new AppError(409, 'This class is already finished.');
  await query(`UPDATE classes SET status='cancelled', ended_at=now() WHERE id=$1`, [cls.id]);
  const enrolled = await query('SELECT user_id FROM class_enrollments WHERE class_id=$1', [cls.id]);
  await notifyMany(enrolled.rows.map((r) => r.user_id), { type: 'class_cancelled', title: `Class cancelled: ${cls.title}`, body: 'The host cancelled this class.', link: `/classes/${cls.id}` });
  const roomId = await getClassRoomId(cls.id);
  emitToRoom(roomId, 'class:ended', { classId: cls.id, status: 'cancelled' });
  await closeRoom(cls.id);
  res.json({ status: 'cancelled' });
}

export async function enroll(req, res) {
  const cls = await tx(async (c) => {
    const { rows } = await c.query('SELECT * FROM classes WHERE id=$1 FOR UPDATE', [req.params.id]);
    const k = rows[0];
    if (!k) throw notFound('Class');
    const vis = await c.query(`SELECT 1 FROM classes c WHERE c.id=$2 AND ${CLASS_VISIBLE_SQL}`, [req.user.id, k.id]);
    if (!vis.rowCount) throw notFound('Class');
    if (k.host_id === req.user.id) throw new AppError(400, 'You are hosting this class.');
    if (!['scheduled', 'live'].includes(k.status)) throw new AppError(409, 'This class is no longer open for joining.');
    if (await isBlockedEitherWay(req.user.id, k.host_id)) throw forbidden('You cannot join this class.');
    const already = await c.query('SELECT 1 FROM class_enrollments WHERE class_id=$1 AND user_id=$2', [k.id, req.user.id]);
    if (already.rowCount) return { ...k, already: true };
    const n = (await c.query('SELECT count(*)::int AS n FROM class_enrollments WHERE class_id=$1', [k.id])).rows[0].n;
    if (n >= k.max_participants) throw new AppError(409, 'This class is full.');
    await c.query('INSERT INTO class_enrollments(class_id,user_id) VALUES ($1,$2)', [k.id, req.user.id]);
    return k;
  });
  if (!cls.already) {
    await notify(req.user.id, { type: 'class_joined', title: `You joined: ${cls.title}`, body: 'We saved your seat. You will get a reminder before it starts.', link: `/classes/${cls.id}` });
    await notify(cls.host_id, { type: 'class_new_student', title: `${req.user.display_name} joined ${cls.title}`, link: `/classes/${cls.id}` });
  }
  res.json({ enrolled: true });
}

export async function unenroll(req, res) {
  await query('DELETE FROM class_enrollments WHERE class_id=$1 AND user_id=$2', [req.params.id, req.user.id]);
  res.json({ enrolled: false });
}

export async function start(req, res) {
  const cls = await ownClass(req);
  if (cls.status === 'live') return res.json({ status: 'live' });
  if (cls.status !== 'scheduled') throw new AppError(409, 'This class cannot be started.');
  await query(`UPDATE classes SET status='live', started_at=now() WHERE id=$1`, [cls.id]);
  const enrolled = await query('SELECT user_id FROM class_enrollments WHERE class_id=$1', [cls.id]);
  await notifyMany(enrolled.rows.map((r) => r.user_id), { type: 'class_live', title: `${cls.title} is live now`, body: 'Tap to enter the classroom.', link: `/classroom/${cls.id}` });
  emitToRoom(await getClassRoomId(cls.id), 'class:live', { classId: cls.id });
  res.json({ status: 'live' });
}

export async function end(req, res) {
  const cls = await ownClass(req);
  if (cls.status !== 'live') throw new AppError(409, 'Only a live class can be ended.');
  await query(`UPDATE classes SET status='completed', ended_at=now() WHERE id=$1`, [cls.id]);
  const roomId = await getClassRoomId(cls.id);
  await query('UPDATE room_participants SET left_at=now() WHERE room_id=$1 AND left_at IS NULL', [roomId]);
  emitToRoom(roomId, 'class:ended', { classId: cls.id, status: 'completed' });
  await closeRoom(cls.id);
  const enrolled = await query('SELECT user_id FROM class_enrollments WHERE class_id=$1', [cls.id]);
  await notifyMany(enrolled.rows.map((r) => r.user_id), { type: 'feedback_request', title: `How was ${cls.title}?`, body: 'Leave a rating to help the host improve.', link: `/feedback/${cls.id}` });
  res.json({ status: 'completed' });
}

export async function mine(req, res) {
  const { rows } = await query(
    `SELECT ${CLASS_SELECT},
        CASE WHEN c.host_id=$1 THEN 'host' ELSE 'participant' END AS relation,
        EXISTS (SELECT 1 FROM feedback f WHERE f.class_id=c.id AND f.user_id=$1) AS has_feedback
       ${CLASS_FROM}
      WHERE c.host_id=$1 OR EXISTS (SELECT 1 FROM class_enrollments e WHERE e.class_id=c.id AND e.user_id=$1)
      ORDER BY c.starts_at DESC LIMIT 200`, [req.user.id]);
  res.json({ classes: rows });
}
