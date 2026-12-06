import { z } from 'zod';
import { query, tx } from '../config/db.js';
import { env } from '../config/env.js';
import { AppError, forbidden, notFound } from '../utils/http.js';
import { randomToken, sha256 } from '../utils/crypto.js';
import { insertClass } from '../services/classes.js';
import { notify, notifyMany } from '../services/notifications.js';
import { postMessage } from '../services/messages.js';
import { emitToRoom } from '../services/realtime.js';

const httpsUrl = z.url().max(500).refine((u) => u.startsWith('https://'), 'Use an https:// link');
export const schemas = {
  create: z.object({
    name: z.string().trim().min(3).max(80), description: z.string().trim().max(600).default(''),
    category: z.string().trim().min(2).max(40).default('General'), isPrivate: z.boolean().default(false),
    maxMembers: z.coerce.number().int().min(2).max(500).default(50),
  }),
  resource: z.object({ title: z.string().trim().min(2).max(120), url: httpsUrl }),
  announcement: z.object({ body: z.string().trim().min(1).max(1000) }),
  invite: z.object({ maxUses: z.coerce.number().int().min(1).max(200).default(25), days: z.coerce.number().int().min(1).max(30).default(7) }),
};

const G_SELECT = `g.id,g.name,g.description,g.category,g.is_private,g.max_members,g.owner_id,g.created_at,
  (SELECT count(*)::int FROM group_members m WHERE m.group_id=g.id) AS member_count,
  (SELECT role FROM group_members m WHERE m.group_id=g.id AND m.user_id=$1) AS my_role`;

async function membership(userId, groupId) {
  return (await query('SELECT role FROM group_members WHERE group_id=$1 AND user_id=$2', [groupId, userId])).rows[0]?.role || null;
}
const isAdmin = (role) => role === 'owner' || role === 'admin';

export async function list(req, res) {
  const { q = '', category = '', mine = '' } = req.query;
  const params = [req.user.id];
  const where = [`(g.is_private=false OR EXISTS (SELECT 1 FROM group_members m WHERE m.group_id=g.id AND m.user_id=$1))`];
  if (q) { params.push(`%${String(q).replace(/[%_]/g, '')}%`); where.push(`(g.name ILIKE $${params.length} OR g.description ILIKE $${params.length})`); }
  if (category) { params.push(category); where.push(`g.category=$${params.length}`); }
  if (mine === 'true') where.push(`EXISTS (SELECT 1 FROM group_members m WHERE m.group_id=g.id AND m.user_id=$1)`);
  const { rows } = await query(`SELECT ${G_SELECT} FROM study_groups g WHERE ${where.join(' AND ')} ORDER BY g.created_at DESC LIMIT 60`, params);
  res.json({ groups: rows });
}

export async function create(req, res) {
  const d = req.valid.body;
  const g = await tx(async (c) => {
    const row = (await c.query(`INSERT INTO study_groups(name,description,category,is_private,owner_id,max_members) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [d.name, d.description, d.category, d.isPrivate, req.user.id, d.maxMembers])).rows[0];
    await c.query(`INSERT INTO group_members(group_id,user_id,role) VALUES ($1,$2,'owner')`, [row.id, req.user.id]);
    await c.query(`INSERT INTO rooms(kind,group_id) VALUES ('group',$1)`, [row.id]);
    return row;
  });
  res.status(201).json({ group: g });
}

export async function get(req, res) {
  const { rows } = await query(`SELECT ${G_SELECT} FROM study_groups g WHERE g.id=$2`, [req.user.id, req.params.id]);
  const g = rows[0];
  if (!g || (g.is_private && !g.my_role)) throw notFound('Group');
  const member = !!g.my_role;
  const roomId = member ? (await query('SELECT id FROM rooms WHERE group_id=$1', [g.id])).rows[0]?.id : null;
  const members = member ? (await query(
    `SELECT u.id,u.username,p.display_name,p.avatar_url,gm.role,gm.joined_at FROM group_members gm JOIN users u ON u.id=gm.user_id JOIN profiles p ON p.user_id=u.id
      WHERE gm.group_id=$1 ORDER BY (gm.role='owner') DESC, gm.joined_at`, [g.id])).rows : [];
  const sessions = (await query(
    `SELECT c.id,c.title,c.starts_at,c.status,c.session_type,c.duration_min,(SELECT count(*)::int FROM class_enrollments e WHERE e.class_id=c.id) AS enrolled_count
       FROM classes c WHERE c.group_id=$1 AND c.status IN ('scheduled','live') ORDER BY c.starts_at`, [g.id])).rows;
  const resources = member ? (await query(
    `SELECT r.id,r.title,r.url,r.created_at,r.user_id,p.display_name FROM group_resources r JOIN profiles p ON p.user_id=r.user_id WHERE r.group_id=$1 ORDER BY r.created_at DESC LIMIT 50`, [g.id])).rows : [];
  res.json({ group: g, roomId, members, sessions, resources });
}

export async function join(req, res) {
  await tx(async (c) => {
    const g = (await c.query('SELECT * FROM study_groups WHERE id=$1 FOR UPDATE', [req.params.id])).rows[0];
    if (!g || g.is_private) throw notFound('Group');
    if ((await c.query('SELECT 1 FROM group_members WHERE group_id=$1 AND user_id=$2', [g.id, req.user.id])).rowCount) return;
    const n = (await c.query('SELECT count(*)::int AS n FROM group_members WHERE group_id=$1', [g.id])).rows[0].n;
    if (n >= g.max_members) throw new AppError(409, 'This group is full.');
    await c.query(`INSERT INTO group_members(group_id,user_id) VALUES ($1,$2)`, [g.id, req.user.id]);
    await notify(g.owner_id, { type: 'group_member', title: `${req.user.display_name} joined ${g.name}`, link: `/groups/${g.id}` }, c);
  });
  res.json({ joined: true });
}

export async function leave(req, res) {
  const role = await membership(req.user.id, req.params.id);
  if (!role) return res.json({ left: true });
  if (role === 'owner') {
    const others = (await query('SELECT count(*)::int AS n FROM group_members WHERE group_id=$1 AND user_id<>$2', [req.params.id, req.user.id])).rows[0].n;
    if (others > 0) throw new AppError(409, 'You own this group. Delete it, or remove the other members first.');
    await query('DELETE FROM study_groups WHERE id=$1', [req.params.id]);
    return res.json({ left: true, deleted: true });
  }
  await query('DELETE FROM group_members WHERE group_id=$1 AND user_id=$2', [req.params.id, req.user.id]);
  res.json({ left: true });
}

export async function destroy(req, res) {
  if ((await membership(req.user.id, req.params.id)) !== 'owner') throw forbidden('Only the owner can delete this group.');
  await query('DELETE FROM study_groups WHERE id=$1', [req.params.id]);
  res.json({ deleted: true });
}

export async function kick(req, res) {
  const myRole = await membership(req.user.id, req.params.id);
  if (!isAdmin(myRole)) throw forbidden();
  const target = await membership(req.params.userId, req.params.id);
  if (!target) throw notFound('Member');
  if (target === 'owner' || (target === 'admin' && myRole !== 'owner')) throw forbidden("You can't remove this member.");
  await query('DELETE FROM group_members WHERE group_id=$1 AND user_id=$2', [req.params.id, req.params.userId]);
  await notify(req.params.userId, { type: 'moderation', title: 'You were removed from a study group', body: 'A group admin removed you.' });
  res.json({ removed: true });
}

export async function createInvite(req, res) {
  if (!isAdmin(await membership(req.user.id, req.params.id))) throw forbidden('Only group admins can create invite links.');
  const { maxUses, days } = req.valid.body;
  const token = randomToken(24);
  await query(`INSERT INTO invitations(group_id,created_by,token_hash,max_uses,expires_at) VALUES ($1,$2,$3,$4, now() + ($5 || ' days')::interval)`,
    [req.params.id, req.user.id, sha256(token), maxUses, String(days)]);
  res.status(201).json({ link: `${env.clientUrls[0]}/invite/${token}`, expiresInDays: days, maxUses });
}

async function findInvite(token) {
  const { rows } = await query(
    `SELECT i.*, g.name, g.description,
        (SELECT count(*)::int FROM group_members m WHERE m.group_id=g.id) AS member_count
       FROM invitations i JOIN study_groups g ON g.id=i.group_id WHERE i.token_hash=$1`, [sha256(token)]);
  const inv = rows[0];
  if (!inv || inv.revoked || new Date(inv.expires_at) < new Date() || inv.uses >= inv.max_uses) throw new AppError(410, 'This invite link is invalid, expired, or already used up.');
  return inv;
}

export async function previewInvite(req, res) {
  const inv = await findInvite(req.params.token);
  res.json({ group: { id: inv.group_id, name: inv.name, description: inv.description, member_count: inv.member_count }, alreadyMember: !!(await membership(req.user.id, inv.group_id)) });
}

export async function acceptInvite(req, res) {
  const inv = await findInvite(req.params.token);
  await tx(async (c) => {
    const g = (await c.query('SELECT * FROM study_groups WHERE id=$1 FOR UPDATE', [inv.group_id])).rows[0];
    if ((await c.query('SELECT 1 FROM group_members WHERE group_id=$1 AND user_id=$2', [g.id, req.user.id])).rowCount) return;
    const n = (await c.query('SELECT count(*)::int AS n FROM group_members WHERE group_id=$1', [g.id])).rows[0].n;
    if (n >= g.max_members) throw new AppError(409, 'This group is full.');
    await c.query('INSERT INTO group_members(group_id,user_id) VALUES ($1,$2)', [g.id, req.user.id]);
    await c.query('UPDATE invitations SET uses=uses+1 WHERE id=$1', [inv.id]);
    await notify(g.owner_id, { type: 'group_member', title: `${req.user.display_name} joined ${g.name} via invite`, link: `/groups/${g.id}` }, c);
  });
  res.json({ groupId: inv.group_id });
}

export async function addResource(req, res) {
  if (!(await membership(req.user.id, req.params.id))) throw forbidden('Join the group to share resources.');
  const { rows } = await query('INSERT INTO group_resources(group_id,user_id,title,url) VALUES ($1,$2,$3,$4) RETURNING *', [req.params.id, req.user.id, req.valid.body.title, req.valid.body.url]);
  res.status(201).json({ resource: { ...rows[0], display_name: req.user.display_name } });
}

export async function deleteResource(req, res) {
  const role = await membership(req.user.id, req.params.id);
  const r = (await query('SELECT user_id FROM group_resources WHERE id=$1 AND group_id=$2', [req.params.resourceId, req.params.id])).rows[0];
  if (!r) throw notFound('Resource');
  if (r.user_id !== req.user.id && !isAdmin(role)) throw forbidden();
  await query('DELETE FROM group_resources WHERE id=$1', [req.params.resourceId]);
  res.json({ deleted: true });
}

export async function announce(req, res) {
  if (!isAdmin(await membership(req.user.id, req.params.id))) throw forbidden('Only group admins can post announcements.');
  const g = (await query('SELECT id,name FROM study_groups WHERE id=$1', [req.params.id])).rows[0];
  const roomId = (await query('SELECT id FROM rooms WHERE group_id=$1', [g.id])).rows[0].id;
  const msg = await postMessage(req.user, roomId, req.valid.body.body, 'announcement');
  emitToRoom(roomId, 'message:new', msg);
  const members = await query('SELECT user_id FROM group_members WHERE group_id=$1 AND user_id<>$2', [g.id, req.user.id]);
  await notifyMany(members.rows.map((r) => r.user_id), { type: 'group_announcement', title: `${g.name}: announcement`, body: req.valid.body.body.slice(0, 160), link: `/groups/${g.id}` });
  res.status(201).json({ message: msg });
}

/** Start a live study session for the group right now. */
export async function startSession(req, res) {
  if (!(await membership(req.user.id, req.params.id))) throw forbidden('Join the group first.');
  const g = (await query('SELECT * FROM study_groups WHERE id=$1', [req.params.id])).rows[0];
  const cls = await tx((c) => insertClass(c, req.user.id, {
    groupId: g.id, title: `${g.name} · study session`, description: `Live study session for ${g.name}.`, category: g.category,
    level: 'beginner', sessionType: 'collaborative', startsAt: new Date(), durationMin: 90, maxParticipants: Math.min(100, Math.max(2, g.max_members)),
  }, { live: true }));
  const members = await query('SELECT user_id FROM group_members WHERE group_id=$1 AND user_id<>$2', [g.id, req.user.id]);
  await notifyMany(members.rows.map((r) => r.user_id), { type: 'class_live', title: `${g.name} started a study session`, body: `${req.user.display_name} is live. Join now.`, link: `/classes/${cls.id}` });
  res.status(201).json({ class: cls });
}
