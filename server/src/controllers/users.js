import { z } from 'zod';
import { query, tx } from '../config/db.js';
import { AppError, notFound } from '../utils/http.js';
import { CLASS_VISIBLE_SQL } from '../services/access.js';
import { getIO } from '../services/realtime.js';

const httpsUrl = z.url().max(500).refine((u) => u.startsWith('https://'), 'Use an https:// link');
export const schemas = {
  update: z.object({
    displayName: z.string().trim().min(1).max(60).optional(),
    bio: z.string().max(300).optional(),
    avatarUrl: z.union([httpsUrl, z.string().max(80000).regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/), z.literal('')]).optional(),
    interests: z.array(z.string().trim().min(1).max(30)).max(15).optional(),
    skills: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
    learningGoals: z.string().max(500).optional(),
  }),
};

const PROFILE_SQL = `
  SELECT u.id, u.username, u.created_at, p.display_name, p.avatar_url, p.bio, p.interests, p.learning_goals,
    COALESCE((SELECT array_agg(s.name ORDER BY s.name) FROM user_skills us JOIN skills s ON s.id=us.skill_id WHERE us.user_id=u.id),'{}') AS skills,
    (SELECT count(*)::int FROM classes WHERE host_id=u.id AND status <> 'cancelled' AND group_id IS NULL) AS classes_created,
    (SELECT count(*)::int FROM class_enrollments WHERE user_id=u.id) AS classes_joined,
    (SELECT count(*)::int FROM group_members gm JOIN study_groups g ON g.id=gm.group_id WHERE gm.user_id=u.id AND g.is_private=false) AS groups_joined
  FROM users u JOIN profiles p ON p.user_id=u.id`;

export async function getByUsername(req, res) {
  const { rows } = await query(`${PROFILE_SQL} WHERE lower(u.username)=lower($1) AND u.is_suspended=false`, [req.params.username]);
  if (!rows[0]) throw notFound('User');
  const p = rows[0];
  const hosted = await query(
    `SELECT c.id,c.title,c.category,c.level,c.starts_at,c.status FROM classes c
      WHERE c.host_id=$2 AND c.status IN ('scheduled','live','completed') AND ${CLASS_VISIBLE_SQL}
      ORDER BY c.starts_at DESC LIMIT 10`, [req.user.id, p.id]);
  const blocked = (await query('SELECT 1 FROM user_blocks WHERE blocker_id=$1 AND blocked_id=$2', [req.user.id, p.id])).rowCount > 0;
  res.json({ profile: p, hosted: hosted.rows, isMe: p.id === req.user.id, blocked });
}

export async function updateMe(req, res) {
  const d = req.valid.body;
  await tx(async (c) => {
    await c.query(
      `UPDATE profiles SET display_name=COALESCE($2,display_name), bio=COALESCE($3,bio),
         avatar_url=CASE WHEN $4::text IS NULL THEN avatar_url WHEN $4 = '' THEN NULL ELSE $4 END,
         interests=COALESCE($5,interests), learning_goals=COALESCE($6,learning_goals) WHERE user_id=$1`,
      [req.user.id, d.displayName ?? null, d.bio ?? null, d.avatarUrl ?? null, d.interests ?? null, d.learningGoals ?? null]);
    if (d.skills) {
      await c.query('DELETE FROM user_skills WHERE user_id=$1', [req.user.id]);
      for (const name of new Set(d.skills.map((s) => s.trim()))) {
        const s = await c.query(`INSERT INTO skills(name) VALUES ($1) ON CONFLICT (name) DO UPDATE SET name=EXCLUDED.name RETURNING id`, [name]);
        await c.query('INSERT INTO user_skills(user_id,skill_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.user.id, s.rows[0].id]);
      }
    }
  });
  const { rows } = await query(`${PROFILE_SQL} WHERE u.id=$1`, [req.user.id]);
  res.json({ profile: rows[0] });
}

export async function searchUsers(req, res) {
  const q = String(req.query.q || '').trim();
  if (q.length < 2) return res.json({ users: [] });
  const { rows } = await query(
    `SELECT u.id,u.username,p.display_name,p.avatar_url FROM users u JOIN profiles p ON p.user_id=u.id
      WHERE u.is_suspended=false AND (u.username ILIKE $1 OR p.display_name ILIKE $1) AND u.id <> $2
        AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE b.blocker_id=u.id AND b.blocked_id=$2)
      ORDER BY u.username LIMIT 10`, [`%${q.replace(/[%_]/g, '')}%`, req.user.id]);
  res.json({ users: rows });
}

async function refreshBlocks(userId) {
  const io = getIO(); if (!io) return;
  const set = new Set((await query('SELECT blocked_id FROM user_blocks WHERE blocker_id=$1', [userId])).rows.map((r) => r.blocked_id));
  for (const s of await io.in(`user:${userId}`).fetchSockets()) s.data.blocked = set;
}

export async function block(req, res) {
  if (req.params.id === req.user.id) throw new AppError(400, "You can't block yourself.");
  const t = await query('SELECT 1 FROM users WHERE id=$1', [req.params.id]);
  if (!t.rowCount) throw notFound('User');
  await query('INSERT INTO user_blocks(blocker_id,blocked_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.user.id, req.params.id]);
  await refreshBlocks(req.user.id);
  res.json({ blocked: true });
}
export async function unblock(req, res) {
  await query('DELETE FROM user_blocks WHERE blocker_id=$1 AND blocked_id=$2', [req.user.id, req.params.id]);
  await refreshBlocks(req.user.id);
  res.json({ blocked: false });
}
export async function listBlocks(req, res) {
  const { rows } = await query(
    `SELECT u.id,u.username,p.display_name,p.avatar_url FROM user_blocks b JOIN users u ON u.id=b.blocked_id
       JOIN profiles p ON p.user_id=u.id WHERE b.blocker_id=$1 ORDER BY b.created_at DESC`, [req.user.id]);
  res.json({ users: rows });
}

export async function dashboard(req, res) {
  const uid = req.user.id;
  const CARD = `c.id,c.title,c.category,c.level,c.session_type,c.starts_at,c.duration_min,c.status,c.max_participants,c.thumbnail_url,
      p.display_name AS host_name, u.username AS host_username, p.avatar_url AS host_avatar,
      (SELECT count(*)::int FROM class_enrollments e WHERE e.class_id=c.id) AS enrolled_count`;
  const FROM = `FROM classes c JOIN users u ON u.id=c.host_id JOIN profiles p ON p.user_id=u.id`;
  const [upcoming, groups, recent, recommended, counts] = await Promise.all([
    query(`SELECT ${CARD}, (c.host_id=$1) AS is_host ${FROM}
            WHERE c.status IN ('scheduled','live') AND (c.host_id=$1 OR EXISTS (SELECT 1 FROM class_enrollments e WHERE e.class_id=c.id AND e.user_id=$1))
            ORDER BY (c.status='live') DESC, c.starts_at ASC LIMIT 6`, [uid]),
    query(`SELECT g.id,g.name,g.category,g.is_private,(SELECT count(*)::int FROM group_members m WHERE m.group_id=g.id) AS member_count
             FROM group_members gm JOIN study_groups g ON g.id=gm.group_id WHERE gm.user_id=$1 ORDER BY gm.joined_at DESC LIMIT 6`, [uid]),
    query(`SELECT DISTINCT ON (c.id) ${CARD}, rp.joined_at AS last_joined ${FROM}
             JOIN rooms r ON r.class_id=c.id JOIN room_participants rp ON rp.room_id=r.id AND rp.user_id=$1
            ORDER BY c.id, rp.joined_at DESC LIMIT 20`, [uid]),
    query(`SELECT ${CARD} ${FROM}
            WHERE c.status='scheduled' AND c.starts_at > now() AND c.host_id<>$1 AND ${CLASS_VISIBLE_SQL}
              AND NOT EXISTS (SELECT 1 FROM class_enrollments e WHERE e.class_id=c.id AND e.user_id=$1)
            ORDER BY (c.category IN (SELECT s.category FROM user_skills us JOIN skills s ON s.id=us.skill_id WHERE us.user_id=$1)
                      OR c.category = ANY(COALESCE((SELECT interests FROM profiles WHERE user_id=$1), '{}'::text[]))) DESC, c.starts_at ASC LIMIT 6`, [uid]),
    query(`SELECT (SELECT count(*)::int FROM classes WHERE host_id=$1 AND status IN ('scheduled','live')) AS hosting,
                  (SELECT count(*)::int FROM class_enrollments e JOIN classes c ON c.id=e.class_id WHERE e.user_id=$1 AND c.status IN ('scheduled','live')) AS joined,
                  (SELECT count(*)::int FROM group_members WHERE user_id=$1) AS groups,
                  (SELECT count(*)::int FROM notifications WHERE user_id=$1 AND is_read=false) AS unread`, [uid]),
  ]);
  recent.rows.sort((a, b) => new Date(b.last_joined) - new Date(a.last_joined));
  res.json({ upcoming: upcoming.rows, groups: groups.rows, recent: recent.rows.slice(0, 5), recommended: recommended.rows, counts: counts.rows[0] });
}
