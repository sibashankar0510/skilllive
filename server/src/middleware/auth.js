import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { query } from '../config/db.js';
import { AppError } from '../utils/http.js';

export const signToken = (user) => jwt.sign({ sub: user.id }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });

export async function userFromToken(token) {
  let payload;
  try { payload = jwt.verify(token, env.jwtSecret); } catch { throw new AppError(401, 'Your session has expired. Please log in again.'); }
  const { rows } = await query(
    `SELECT u.id, u.username, u.email, u.role, u.is_suspended, p.display_name, p.avatar_url
       FROM users u JOIN profiles p ON p.user_id = u.id WHERE u.id = $1`, [payload.sub]);
  const user = rows[0];
  if (!user) throw new AppError(401, 'Account not found.');
  if (user.is_suspended) throw new AppError(403, 'This account has been suspended by a moderator.');
  return user;
}

export async function requireAuth(req, _res, next) {
  try {
    const h = req.headers.authorization || '';
    if (!h.startsWith('Bearer ')) throw new AppError(401, 'Please log in to continue.');
    req.user = await userFromToken(h.slice(7));
    next();
  } catch (e) { next(e); }
}

export const requireRole = (...roles) => (req, _res, next) =>
  roles.includes(req.user?.role) ? next() : next(new AppError(403, roles.join(' or ') + ' access required.'));
