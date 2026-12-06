import { query } from '../config/db.js';
import { AppError, forbidden } from '../utils/http.js';
import { getRoomAccess } from './access.js';

const MSG_SQL = `SELECT m.id, m.room_id, m.user_id, m.kind, m.body, m.created_at,
    u.username, p.display_name, p.avatar_url FROM messages m JOIN users u ON u.id=m.user_id JOIN profiles p ON p.user_id=u.id`;

export function badge(access) {
  if (access.role === 'host' || access.role === 'owner') return 'Host';
  if (access.role === 'admin') return 'Mod';
  return 'Student';
}

export async function postMessage(user, roomId, body, kind = 'text') {
  const text = String(body ?? '').trim();
  if (!text) throw new AppError(400, 'Message is empty.');
  if (text.length > 2000) throw new AppError(400, 'Message is too long (max 2000 characters).');
  const access = await getRoomAccess(user.id, roomId);
  if (!access.ok) throw forbidden('You are not a member of this room.');
  if (access.kind === 'class' && access.classRow.status === 'cancelled') throw new AppError(409, 'This class was cancelled.');
  const { rows } = await query('INSERT INTO messages(room_id,user_id,kind,body) VALUES ($1,$2,$3,$4) RETURNING id', [roomId, user.id, kind, text]);
  const full = (await query(`${MSG_SQL} WHERE m.id=$1`, [rows[0].id])).rows[0];
  return { ...full, badge: badge(access) };
}

export async function history(userId, roomId, before, limit = 50) {
  const access = await getRoomAccess(userId, roomId);
  if (!access.ok) throw forbidden('You are not a member of this room.');
  const params = [roomId, userId, Math.min(Number(limit) || 50, 100)];
  let cursor = '';
  if (before) { params.push(before); cursor = `AND m.created_at < $${params.length}`; }
  const { rows } = await query(
    `${MSG_SQL} WHERE m.room_id=$1 ${cursor}
       AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE b.blocker_id=$2 AND b.blocked_id=m.user_id)
     ORDER BY m.created_at DESC LIMIT $3`, params);
  return rows.reverse();
}
