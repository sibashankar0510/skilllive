// End-to-end smoke test against a running server + database. Usage: API=http://localhost:4000 node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { io } from 'socket.io-client';

const API = process.env.API || 'http://localhost:4000';
const sfx = Date.now().toString(36);
const call = async (method, path, body, token) => {
  const r = await fetch(`${API}/api${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const state = {};

test('register two users on "different devices", login, wrong password rejected', async () => {
  for (const n of ['a', 'b']) {
    const r = await call('POST', '/auth/register', { username: `t${n}_${sfx}`, email: `t${n}_${sfx}@example.test`, password: 'Passw0rd!x' });
    assert.equal(r.status, 201); state[n] = r.body;
  }
  assert.equal((await call('POST', '/auth/register', { username: `ta_${sfx}`, email: 'x@example.test', password: 'Passw0rd!x' })).status, 409);
  assert.equal((await call('POST', '/auth/login', { identifier: `ta_${sfx}`, password: 'nope' })).status, 401);
  const l = await call('POST', '/auth/login', { identifier: `tb_${sfx}@example.test`, password: 'Passw0rd!x' });
  assert.equal(l.status, 200); state.b.token = l.body.token;
  assert.equal((await call('GET', '/auth/me')).status, 401);
  const me = await call('GET', '/auth/me', null, state.b.token);
  assert.equal(me.status, 200); assert.equal(me.body.user.username, `tb_${sfx}`); assert.ok(Array.isArray(me.body.blockedIds));
});

test('class: A creates, B sees it, B joins, count updates, capacity enforced', async () => {
  const c = await call('POST', '/classes', { title: `Test class ${sfx}`, description: 'x', category: 'Programming', level: 'beginner', sessionType: 'instructor_led', startsAt: new Date(Date.now() + 3600e3).toISOString(), durationMin: 60, maxParticipants: 2 }, state.a.token);
  assert.equal(c.status, 201); state.classId = c.body.class.id;
  const list = await call('GET', `/classes?q=${encodeURIComponent('Test class ' + sfx)}`, null, state.b.token);
  assert.equal(list.body.classes.length, 1);
  assert.equal((await call('POST', `/classes/${state.classId}/enroll`, null, state.b.token)).status, 200);
  const d = await call('GET', `/classes/${state.classId}`, null, state.b.token);
  assert.equal(d.body.class.enrolled_count, 1); assert.equal(d.body.class.is_enrolled, true); state.roomId = d.body.roomId;
  assert.equal((await call('POST', `/classes/${state.classId}/enroll`, null, state.a.token)).status, 400); // host cannot enroll
  const n = await call('GET', '/notifications', null, state.a.token);
  assert.ok(n.body.notifications.some((x) => x.type === 'class_new_student'));
});

test('classroom join: blocked until live; host-only start; token requires LiveKit config', async () => {
  assert.equal((await call('POST', `/classes/${state.classId}/start`, null, state.b.token)).status, 403);
  assert.equal((await call('POST', `/rooms/class/${state.classId}/join`, null, state.b.token)).status, 409);
  assert.equal((await call('POST', `/classes/${state.classId}/start`, null, state.a.token)).status, 200);
  const j = await call('POST', `/rooms/class/${state.classId}/join`, null, state.b.token);
  console.log('   classroom join without LiveKit keys →', j.status, j.body.error || 'token issued');
  assert.ok([200, 503].includes(j.status));
});

test('realtime chat between two users + membership enforcement + history', async () => {
  const mk = (token) => io(API, { auth: { token }, transports: ['websocket'] });
  const sa = mk(state.a.token), sb = mk(state.b.token);
  await Promise.all([sa, sb].map((s) => new Promise((res, rej) => { s.on('connect', res); s.on('connect_error', rej); })));
  const ack = (s, ev, p) => new Promise((res) => s.emit(ev, p, res));
  assert.equal((await ack(sa, 'room:join', { roomId: state.roomId })).ok, true);
  assert.equal((await ack(sb, 'room:join', { roomId: state.roomId })).ok, true);
  const got = new Promise((res) => sb.on('message:new', res));
  assert.equal((await ack(sa, 'message:send', { roomId: state.roomId, body: 'hello from A' })).ok, true);
  const m = await got; assert.equal(m.body, 'hello from A'); assert.equal(m.badge, 'Host');
  const h = await call('GET', `/messages/room/${state.roomId}`, null, state.b.token);
  assert.equal(h.body.messages.length, 1);
  const outsider = await call('POST', '/auth/register', { username: `tc_${sfx}`, email: `tc_${sfx}@example.test`, password: 'Passw0rd!x' });
  assert.equal((await call('GET', `/messages/room/${state.roomId}`, null, outsider.body.token)).status, 403);
  const sc = mk(outsider.body.token); await new Promise((r) => sc.on('connect', r));
  assert.equal((await ack(sc, 'room:join', { roomId: state.roomId })).ok, false);
  [sa, sb, sc].forEach((s) => s.close());
});

test('host controls require host; end class → feedback flow', async () => {
  assert.equal((await call('POST', `/participants/${state.classId}/${state.a.user.id}/remove`, null, state.b.token)).status, 403);
  assert.equal((await call('POST', `/classes/${state.classId}/end`, null, state.a.token)).status, 200);
  const f = await call('POST', '/feedback', { classId: state.classId, rating: 5, comment: 'great' }, state.b.token);
  assert.equal(f.status, 201);
  assert.equal((await call('POST', '/feedback', { classId: state.classId, rating: 5 }, state.a.token)).status, 403);
});

test('groups: create, join, invite link, private visibility, announcement notifies members', async () => {
  const g = await call('POST', '/groups', { name: `Private club ${sfx}`, isPrivate: true }, state.a.token);
  assert.equal(g.status, 201); const gid = g.body.group.id;
  assert.equal((await call('GET', `/groups/${gid}`, null, state.b.token)).status, 404);
  assert.equal((await call('POST', `/groups/${gid}/join`, null, state.b.token)).status, 404);
  const inv = await call('POST', `/groups/${gid}/invites`, {}, state.a.token);
  const token = inv.body.link.split('/invite/')[1];
  assert.equal((await call('POST', `/groups/invite/${token}/accept`, null, state.b.token)).status, 200);
  assert.equal((await call('GET', `/groups/${gid}`, null, state.b.token)).body.members.length, 2);
  assert.equal((await call('POST', `/groups/${gid}/announcements`, { body: 'Hello all' }, state.b.token)).status, 403);
  assert.equal((await call('POST', `/groups/${gid}/announcements`, { body: 'Hello all' }, state.a.token)).status, 201);
  const n = await call('GET', '/notifications', null, state.b.token);
  assert.ok(n.body.notifications.some((x) => x.type === 'group_announcement'));
  assert.equal((await call('POST', `/groups/${gid}/sessions`, null, state.b.token)).status, 201);
});

test('reports + blocking + moderator queue access control', async () => {
  const r = await call('POST', '/reports', { targetType: 'user', targetId: state.a.user.id, reason: 'spam' }, state.b.token);
  assert.equal(r.status, 201);
  assert.equal((await call('GET', '/reports/queue', null, state.b.token)).status, 403);
  assert.equal((await call('POST', `/users/${state.a.user.id}/block`, null, state.b.token)).status, 200);
  assert.equal((await call('GET', '/users/me/dashboard', null, state.b.token)).status, 200);
});
