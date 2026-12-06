// Usage: npm run set-role -- you@example.com moderator   (roles: user | moderator | admin)
import { pool } from '../config/db.js';
const [email, role] = process.argv.slice(2);
if (!email || !['user', 'moderator', 'admin'].includes(role)) { console.error('Usage: npm run set-role -- <email> <user|moderator|admin>'); process.exit(1); }
const r = await pool.query('UPDATE users SET role=$2 WHERE email=lower($1) RETURNING username', [email, role]);
console.log(r.rowCount ? `${r.rows[0].username} is now ${role}` : 'No user with that email');
await pool.end();
