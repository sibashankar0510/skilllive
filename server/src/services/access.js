import { query } from '../config/db.js';

/** Returns { ok, kind, role, classRow|groupRow, roomId } describing what userId may do in a room. */
export async function getRoomAccess(userId, roomId) {
  const { rows } = await query(
    `SELECT r.id, r.kind, r.class_id, r.group_id FROM rooms r WHERE r.id = $1`, [roomId]);
  const room = rows[0];
  if (!room) return { ok: false };
  if (room.kind === 'class') {
    const c = (await query(`SELECT id, host_id, status, session_type, group_id FROM classes WHERE id=$1`, [room.class_id])).rows[0];
    if (!c) return { ok: false };
    if (c.host_id === userId) return { ok: true, kind: 'class', role: 'host', classRow: c, roomId };
    const e = await query(`SELECT 1 FROM class_enrollments WHERE class_id=$1 AND user_id=$2`, [c.id, userId]);
    if (e.rowCount) return { ok: true, kind: 'class', role: 'participant', classRow: c, roomId };
    return { ok: false };
  }
  const m = (await query(`SELECT role FROM group_members WHERE group_id=$1 AND user_id=$2`, [room.group_id, userId])).rows[0];
  if (!m) return { ok: false };
  return { ok: true, kind: 'group', role: m.role, groupId: room.group_id, roomId };
}

export const canModerateRoom = (access) =>
  access.ok && (access.role === 'host' || access.role === 'owner' || access.role === 'admin');

export async function isBlockedEitherWay(a, b) {
  const { rowCount } = await query(
    `SELECT 1 FROM user_blocks WHERE (blocker_id=$1 AND blocked_id=$2) OR (blocker_id=$2 AND blocked_id=$1)`, [a, b]);
  return rowCount > 0;
}

/** Visibility rule for a class row: standalone, public-group, or member of its private group. */
export const CLASS_VISIBLE_SQL = `(c.group_id IS NULL OR EXISTS (
    SELECT 1 FROM study_groups g WHERE g.id = c.group_id AND (g.is_private = false
      OR EXISTS (SELECT 1 FROM group_members gm WHERE gm.group_id = g.id AND gm.user_id = $1))))`;
