import { z } from 'zod';
import { query } from '../config/db.js';
import { forbidden, notFound } from '../utils/http.js';
import { getRoomAccess, canModerateRoom } from '../services/access.js';
import { history, postMessage } from '../services/messages.js';
import { emitToRoom } from '../services/realtime.js';

export const schemas = { send: z.object({ body: z.string().min(1).max(2000) }) };

export async function list(req, res) {
  res.json({ messages: await history(req.user.id, req.params.roomId, req.query.before, req.query.limit) });
}

export async function send(req, res) {
  const msg = await postMessage(req.user, req.params.roomId, req.valid.body.body);
  emitToRoom(req.params.roomId, 'message:new', msg);
  res.status(201).json({ message: msg });
}

export async function remove(req, res) {
  const m = (await query('SELECT id, room_id, user_id FROM messages WHERE id=$1', [req.params.id])).rows[0];
  if (!m) throw notFound('Message');
  const access = await getRoomAccess(req.user.id, m.room_id);
  const isMod = ['moderator', 'admin'].includes(req.user.role);
  if (!(m.user_id === req.user.id || canModerateRoom(access) || isMod)) throw forbidden();
  await query('DELETE FROM messages WHERE id=$1', [m.id]);
  emitToRoom(m.room_id, 'message:deleted', { id: m.id });
  res.json({ deleted: true });
}
