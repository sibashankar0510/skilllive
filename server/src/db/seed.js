// Development seed. NEVER used for production login: refuses to run in production unless ALLOW_SEED=true.
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { pool } from '../config/db.js';
import { migrate } from './migrate.js';

if (env.isProd && !env.allowSeedInProd) { console.error('Refusing to seed in production (set ALLOW_SEED=true to override).'); process.exit(1); }

const SKILLS = [['Python', 'Programming'], ['JavaScript', 'Programming'], ['Java', 'Programming'], ['React', 'Web Development'], ['Node.js', 'Web Development'],
  ['Ethical Hacking', 'Cybersecurity'], ['Data Structures', 'Computer Science'], ['Mathematics', 'Mathematics'], ['English Speaking', 'Languages'], ['UI Design', 'Design']];

await migrate();
for (const [name, category] of SKILLS) await pool.query('INSERT INTO skills(name,category) VALUES ($1,$2) ON CONFLICT (name) DO NOTHING', [name, category]);

const hash = await bcrypt.hash('SkillLive#123', 12);
const people = [['aarav', 'Aarav Mehta', 'Python', 'Final-year CS student. I love teaching Python from zero.'], ['diya', 'Diya Patel', 'Mathematics', 'Maths tutor & problem-solving nerd.'], ['kabir', 'Kabir Shah', 'Ethical Hacking', 'CTF player. Learning in public.'], ['meera', 'Meera Joshi', 'English Speaking', 'Hosting friendly English practice circles.']];
const ids = {};
for (const [username, display, skill, bio] of people) {
  const u = await pool.query(`INSERT INTO users(username,email,password_hash) VALUES ($1,$2,$3) ON CONFLICT (username) DO UPDATE SET username=EXCLUDED.username RETURNING id`, [username, `${username}@example.test`, hash]);
  ids[username] = u.rows[0].id;
  await pool.query('INSERT INTO profiles(user_id,display_name,bio,interests) VALUES ($1,$2,$3,$4) ON CONFLICT (user_id) DO NOTHING', [ids[username], display, bio, ['Programming', 'Study groups']]);
  await pool.query('INSERT INTO user_skills(user_id,skill_id) SELECT $1, id FROM skills WHERE name=$2 ON CONFLICT DO NOTHING', [ids[username], skill]);
}
await pool.query(`UPDATE users SET role='moderator' WHERE username='diya'`);

const exists = (await pool.query('SELECT count(*)::int AS n FROM classes')).rows[0].n;
if (!exists) {
  const mk = async (host, title, desc, category, level, type, hoursFromNow, max) => {
    const c = await pool.query(`INSERT INTO classes(host_id,title,description,category,level,session_type,starts_at,duration_min,max_participants) VALUES ($1,$2,$3,$4,$5,$6, now() + ($7 || ' hours')::interval, 60, $8) RETURNING id`, [ids[host], title, desc, category, level, type, String(hoursFromNow), max]);
    await pool.query(`INSERT INTO rooms(kind,class_id) VALUES ('class',$1)`, [c.rows[0].id]);
  };
  await mk('aarav', 'Python from zero: variables to functions', 'A gentle, hands-on intro. Bring a laptop with Python installed.', 'Programming', 'beginner', 'instructor_led', 24, 20);
  await mk('diya', 'Calculus problem-solving circle', 'Bring a problem you are stuck on and we solve it together.', 'Mathematics', 'intermediate', 'practice', 30, 12);
  await mk('kabir', 'Intro to web security (legal lab only)', 'OWASP top 10 explained on intentionally vulnerable practice apps.', 'Cybersecurity', 'beginner', 'discussion', 48, 25);
  await mk('meera', 'English speaking club: daily life topics', 'Casual speaking practice, everyone talks.', 'Languages', 'beginner', 'collaborative', 26, 15);
}
const g = await pool.query('SELECT count(*)::int AS n FROM study_groups');
if (!g.rows[0].n) {
  for (const [owner, name, desc, cat] of [['aarav', 'Python Beginners', 'Weekly practice and Q&A for new Python learners.', 'Programming'], ['kabir', 'Ethical Hacking Learners', 'Legal labs, CTF write-ups, and study notes.', 'Cybersecurity'], ['meera', 'English Speaking Club', 'Speak, listen, improve. No judgement.', 'Languages']]) {
    const r = await pool.query(`INSERT INTO study_groups(name,description,category,owner_id) VALUES ($1,$2,$3,$4) RETURNING id`, [name, desc, cat, ids[owner]]);
    await pool.query(`INSERT INTO group_members(group_id,user_id,role) VALUES ($1,$2,'owner')`, [r.rows[0].id, ids[owner]]);
    await pool.query(`INSERT INTO rooms(kind,group_id) VALUES ('group',$1)`, [r.rows[0].id]);
  }
}
console.log('[seed] done. Dev logins: aarav / diya (moderator) / kabir / meera, password: SkillLive#123');
await pool.end();
