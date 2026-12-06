import { z } from 'zod';
import { query } from '../config/db.js';
import { AppError, forbidden, notFound } from '../utils/http.js';
import { muteParticipant, removeParticipant, setParticipantPermissions } from '../services/livekit.js';
import { notify } from '../services/notifications.js';
import { emitToUser, emitToRoom } from '../services/realtime.js';

export const schemas = { perms: z.object({ canPublish: z.boolean(), canShareScreen: z.boolean() }) };

async function hostContext(req) {
  const cls = (await query('SELECT * FROM classes WHERE id=$1', [req.params.classId])).rows[0];
  if (!cls) throw notFound('Class');
  if (cls.host_id !== req.user.id) throw forbidden('Only the host can manage participants.');
  const roomId = (await query('SELECT id FROM rooms WHERE class_id=$1', [cls.id])).rows[0].id;
  return { cls, roomId };
}

export async function list(req, res) {
  const cls = (await query('SELECT id, host_id FROM classes WHERE id=$1', [req.params.classId])).rows[0];
  if (!cls) throw notFound('Class');
  const roomId = (await query('SELECT id FROM rooms WHERE class_id=$1', [cls.id])).rows[0].id;
  const ok = cls.host_id === req.user.id || (await query('SELECT 1 FROM class_enrollments WHERE class_id=$1 AND user_id=$2', [cls.id, req.user.id])).rowCount;
  if (!ok) throw forbidden();
  const { rows } = await query(
    `SELECT DISTINCT ON (rp.user_id) u.id, u.username, p.display_name, p.avatar_url, rp.joined_at,
            (u.id=$2) AS is_host, COALESCE(rpm.can_publish, rp.can_publish) AS can_publish, COALESCE(rpm.can_share_screen, rp.can_share_screen) AS can_share_screen
       FROM room_participants rp JOIN users u ON u.id=rp.user_id JOIN profiles p ON p.user_id=u.id
       LEFT JOIN room_permissions rpm ON rpm.room_id=rp.room_id AND rpm.user_id=rp.user_id
      WHERE rp.room_id=$1 AND rp.left_at IS NULL ORDER BY rp.user_id, rp.joined_at DESC`, [roomId, cls.host_id]);
  res.json({ participants: rows });
}

export async function mute(req, res) {
  const { cls } = await hostContext(req);
  await muteParticipant(cls.id, req.params.userId);
  res.json({ muted: true });
}

export async function remove(req, res) {
  const { cls, roomId } = await hostContext(req);
  if (req.params.userId === cls.host_id) throw new AppError(400, "The host can't be removed.");
  await query(
    `INSERT INTO room_permissions(room_id,user_id,can_publish,can_share_screen,is_removed) VALUES ($1,$2,false,false,true)
     ON CONFLICT (room_id,user_id) DO UPDATE SET is_removed=true`, [roomId, req.params.userId]);
  await removeParticipant(cls.id, req.params.userId);
  await query('UPDATE room_participants SET left_at=now() WHERE room_id=$1 AND user_id=$2 AND left_at IS NULL', [roomId, req.params.userId]);
  emitToUser(req.params.userId, 'room:removed', { roomId });
  await notify(req.params.userId, { type: 'moderation', title: `You were removed from ${cls.title}`, body: 'The host removed you from this classroom.', link: `/classes/${cls.id}` });
  res.json({ removed: true });
}

export async function setPermissions(req, res) {
  const { cls, roomId } = await hostContext(req);
  const { canPublish, canShareScreen } = req.valid.body;
  await query(
    `INSERT INTO room_permissions(room_id,user_id,can_publish,can_share_screen) VALUES ($1,$2,$3,$4)
     ON CONFLICT (room_id,user_id) DO UPDATE SET can_publish=$3, can_share_screen=$4, is_removed=false`,
    [roomId, req.params.userId, canPublish, canShareScreen]);
  await setParticipantPermissions(cls.id, req.params.userId, { publish: canPublish, screen: canShareScreen }).catch(() => {});
  emitToRoom(roomId, 'permissions:changed', { userId: req.params.userId, canPublish, canShareScreen });
  res.json({ canPublish, canShareScreen });
}

export async function restore(req, res) {
  const { roomId } = await hostContext(req);
  await query('UPDATE room_permissions SET is_removed=false WHERE room_id=$1 AND user_id=$2', [roomId, req.params.userId]);
  res.json({ restored: true });
}
