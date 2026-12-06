import { query } from '../config/db.js';

export const CLASS_SELECT = `
  c.id,c.host_id,c.group_id,c.title,c.description,c.category,c.level,c.session_type,c.starts_at,c.duration_min,
  c.max_participants,c.thumbnail_url,c.status,c.started_at,c.ended_at,c.created_at,
  u.username AS host_username, p.display_name AS host_name, p.avatar_url AS host_avatar, p.bio AS host_bio,
  (SELECT count(*)::int FROM class_enrollments e WHERE e.class_id=c.id) AS enrolled_count,
  (SELECT round(avg(f.rating)::numeric,1)::float FROM feedback f WHERE f.class_id=c.id) AS avg_rating,
  (SELECT count(*)::int FROM feedback f WHERE f.class_id=c.id) AS rating_count,
  (c.host_id = $1) AS is_host,
  EXISTS (SELECT 1 FROM class_enrollments e WHERE e.class_id=c.id AND e.user_id=$1) AS is_enrolled`;
export const CLASS_FROM = `FROM classes c JOIN users u ON u.id=c.host_id JOIN profiles p ON p.user_id=u.id`;

export async function insertClass(client, hostId, d, { live = false } = {}) {
  const { rows } = await client.query(
    `INSERT INTO classes(host_id,group_id,title,description,category,level,session_type,starts_at,duration_min,max_participants,thumbnail_url,status,started_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
    [hostId, d.groupId ?? null, d.title, d.description ?? '', d.category, d.level, d.sessionType,
     d.startsAt, d.durationMin, d.maxParticipants, d.thumbnailUrl || null, live ? 'live' : 'scheduled', live ? new Date() : null]);
  await client.query(`INSERT INTO rooms(kind,class_id) VALUES ('class',$1)`, [rows[0].id]);
  return rows[0];
}

export async function getClassRoomId(classId) {
  return (await query('SELECT id FROM rooms WHERE class_id=$1', [classId])).rows[0]?.id;
}
