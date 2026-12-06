import { query } from '../config/db.js';
import { AppError, forbidden, notFound } from '../utils/http.js';
import { getRoomAccess } from '../services/access.js';
import { createJoinToken } from '../services/livekit.js';

/** Resolve a user's media permissions for a class. */
export async function resolvePermissions(cls, role, roomId, userId) {
  if (role === 'host') return { publish: true, screen: true, isHost: true };
  const base = cls.session_type === 'instructor_led'
    ? { publish: false, screen: false }
    : { publish: true, screen: cls.session_type !== 'discussion' };
  const o = (await query('SELECT * FROM room_permissions WHERE room_id=$1 AND user_id=$2', [roomId, userId])).rows[0];
  if (o?.is_removed) throw forbidden('You were removed from this classroom by the host.');
  return o ? { publish: o.can_publish, screen: o.can_share_screen, isHost: false } : { ...base, isHost: false };
}

export async function join(req, res) {
  const cls = (await query('SELECT * FROM classes WHERE id=$1', [req.params.classId])).rows[0];
  if (!cls) throw notFound('Class');
  const roomId = (await query('SELECT id FROM rooms WHERE class_id=$1', [cls.id])).rows[0].id;
  const access = await getRoomAccess(req.user.id, roomId);
  if (!access.ok) throw forbidden('Join this class first, then enter the classroom.');
  if (cls.status !== 'live') throw new AppError(409, cls.status === 'scheduled'
    ? (access.role === 'host' ? 'Start the class first.' : 'The host has not started this class yet.') : 'This class is not live.');
  const perms = await resolvePermissions(cls, access.role, roomId, req.user.id);
  const lk = await createJoinToken({ classId: cls.id, userId: req.user.id, name: req.user.display_name, can: perms });
  await query('UPDATE room_participants SET left_at=now() WHERE room_id=$1 AND user_id=$2 AND left_at IS NULL', [roomId, req.user.id]);
  await query('INSERT INTO room_participants(room_id,user_id,can_publish,can_share_screen) VALUES ($1,$2,$3,$4)', [roomId, req.user.id, perms.publish, perms.screen]);
  res.json({ ...lk, roomId, role: access.role, permissions: perms, class: { id: cls.id, title: cls.title, session_type: cls.session_type, host_id: cls.host_id } });
}

export async function leave(req, res) {
  const roomId = (await query('SELECT id FROM rooms WHERE class_id=$1', [req.params.classId])).rows[0]?.id;
  if (roomId) await query('UPDATE room_participants SET left_at=now() WHERE room_id=$1 AND user_id=$2 AND left_at IS NULL', [roomId, req.user.id]);
  res.json({ left: true });
}

export async function getRoom(req, res) {
  const { rows } = await query('SELECT id, kind, class_id, group_id FROM rooms WHERE id=$1', [req.params.roomId]);
  if (!rows[0]) throw notFound('Room');
  const access = await getRoomAccess(req.user.id, rows[0].id);
  if (!access.ok) throw forbidden();
  res.json({ room: rows[0], role: access.role });
}
