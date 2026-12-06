import { query } from '../config/db.js';
import { emitToUser } from './realtime.js';

export async function notify(userId, { type, title, body = '', link = null }, client = null) {
  const q = client ? client.query.bind(client) : query;
  const { rows } = await q(
    `INSERT INTO notifications(user_id,type,title,body,link) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [userId, type, title, body, link]
  );
  emitToUser(userId, 'notification:new', rows[0]);
  return rows[0];
}

export async function notifyMany(userIds, payload) {
  await Promise.all([...new Set(userIds)].map((id) => notify(id, payload)));
}
