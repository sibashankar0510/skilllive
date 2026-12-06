import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query, tx } from '../config/db.js';
import { env } from '../config/env.js';
import { signToken } from '../middleware/auth.js';
import { AppError } from '../utils/http.js';
import { randomToken, sha256 } from '../utils/crypto.js';
import { sendMail } from '../services/mail.js';

export const schemas = {
  register: z.object({
    username: z.string().regex(/^[a-zA-Z0-9_]{3,30}$/, '3–30 letters, numbers or underscores'),
    email: z.string().trim().toLowerCase().pipe(z.email('Enter a valid email')),
    password: z.string().min(8, 'Use at least 8 characters').max(100),
    displayName: z.string().trim().min(1).max(60).optional(),
    avatarUrl: z.string().max(80000).regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/).optional(),
  }),
  login: z.object({ identifier: z.string().trim().min(1), password: z.string().min(1).max(100), mode: z.enum(['student','faculty']).default('student') }),
  forgot: z.object({ email: z.string().trim().toLowerCase().pipe(z.email()) }),
  reset: z.object({ token: z.string().min(20).max(200), password: z.string().min(8).max(100) }),
  change: z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(8).max(100) }),
};

const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);
const publicUser = (u) => ({ id: u.id, username: u.username, email: u.email, role: u.role, displayName: u.display_name, avatarUrl: u.avatar_url });

export async function register(req, res) {
  const { username, email, password, displayName, avatarUrl } = req.valid.body;
  const hash = await bcrypt.hash(password, 12);
  const user = await tx(async (c) => {
    const dupe = await c.query('SELECT username, email FROM users WHERE lower(username)=lower($1) OR email=$2', [username, email]);
    if (dupe.rowCount) throw new AppError(409, dupe.rows[0].email === email ? 'An account with this email already exists.' : 'That username is taken.');
    const u = (await c.query(`INSERT INTO users(username,email,password_hash) VALUES ($1,$2,$3) RETURNING *`, [username, email, hash])).rows[0];
    const p = (await c.query(`INSERT INTO profiles(user_id,display_name,avatar_url) VALUES ($1,$2,$3) RETURNING *`, [u.id, displayName || username, avatarUrl || null])).rows[0];
    return { ...u, display_name: p.display_name, avatar_url: p.avatar_url };
  });
  res.status(201).json({ token: signToken(user), user: publicUser(user) });
}

export async function login(req, res) {
  const { identifier, password, mode } = req.valid.body;
  const { rows } = await query(
    `SELECT u.*, p.display_name, p.avatar_url FROM users u JOIN profiles p ON p.user_id=u.id
      WHERE lower(u.username)=lower($1) OR u.email=lower($1)`, [identifier]);
  const u = rows[0];
  const ok = await bcrypt.compare(password, u?.password_hash || DUMMY_HASH);
  if (!u || !ok) throw new AppError(401, 'Incorrect email/username or password.');
  if (u.is_suspended) throw new AppError(403, 'This account has been suspended by a moderator.');
  if (mode === 'faculty' && !['faculty','admin'].includes(u.role)) throw new AppError(403, 'Faculty access requires approval. Sign in as a student and submit a faculty application first.');
  res.json({ token: signToken(u), user: publicUser(u) });
}

export async function me(req, res) {
  const { rows } = await query('SELECT blocked_id AS user_id FROM user_blocks WHERE blocker_id=$1', [req.user.id]);
  res.json({ user: publicUser(req.user), blockedIds: rows.map((r) => r.user_id) });
}

export async function forgotPassword(req, res) {
  const { email } = req.valid.body;
  const u = (await query('SELECT id FROM users WHERE email=$1', [email])).rows[0];
  if (u) {
    const token = randomToken(32);
    await query(`UPDATE users SET reset_token_hash=$2, reset_token_expires=now()+interval '1 hour' WHERE id=$1`, [u.id, sha256(token)]);
    const link = `${env.clientUrls[0]}/reset-password?token=${token}`;
    await sendMail({ to: email, subject: 'Reset your SkillLive password', text: `Use this link within 1 hour to choose a new password:\n\n${link}\n\nIf you didn't ask for this, ignore this email.` }).catch((e) => console.error('[mail] failed', e.message));
  }
  // Same response either way so emails can't be enumerated.
  res.json({ message: 'If that email has an account, a reset link is on its way.' });
}

export async function resetPassword(req, res) {
  const { token, password } = req.valid.body;
  const { rows } = await query('SELECT id FROM users WHERE reset_token_hash=$1 AND reset_token_expires > now()', [sha256(token)]);
  if (!rows[0]) throw new AppError(400, 'This reset link is invalid or has expired.');
  await query('UPDATE users SET password_hash=$2, reset_token_hash=NULL, reset_token_expires=NULL WHERE id=$1', [rows[0].id, await bcrypt.hash(password, 12)]);
  res.json({ message: 'Password updated. You can log in now.' });
}

export async function changePassword(req, res) {
  const { currentPassword, newPassword } = req.valid.body;
  const { rows } = await query('SELECT password_hash FROM users WHERE id=$1', [req.user.id]);
  if (!(await bcrypt.compare(currentPassword, rows[0].password_hash))) throw new AppError(400, 'Current password is incorrect.');
  await query('UPDATE users SET password_hash=$2 WHERE id=$1', [req.user.id, await bcrypt.hash(newPassword, 12)]);
  res.json({ message: 'Password changed.' });
}
