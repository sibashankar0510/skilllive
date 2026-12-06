import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { authLimiter, writeLimiter } from '../middleware/rateLimit.js';
import { ah } from '../utils/http.js';
import * as auth from '../controllers/auth.js';
import * as users from '../controllers/users.js';
import * as classes from '../controllers/classes.js';
import * as groups from '../controllers/groups.js';
import * as rooms from '../controllers/rooms.js';
import * as participants from '../controllers/participants.js';
import * as messages from '../controllers/messages.js';
import * as notifications from '../controllers/notifications.js';
import * as feedback from '../controllers/feedback.js';
import * as reports from '../controllers/reports.js';
import * as faculty from '../controllers/faculty.js';
import * as moderators from '../controllers/moderators.js';

const api = Router();

// ── /api/auth
const a = Router();
a.post('/register', authLimiter, validate(auth.schemas.register), ah(auth.register));
a.post('/login', authLimiter, validate(auth.schemas.login), ah(auth.login));
a.post('/forgot-password', authLimiter, validate(auth.schemas.forgot), ah(auth.forgotPassword));
a.post('/reset-password', authLimiter, validate(auth.schemas.reset), ah(auth.resetPassword));
a.get('/me', requireAuth, ah(auth.me));
a.post('/change-password', requireAuth, authLimiter, validate(auth.schemas.change), ah(auth.changePassword));
api.use('/auth', a);

// ── /api/faculty (application and admin approval)
const f = Router();
f.use(requireAuth);
f.get('/application', ah(faculty.mine));
f.post('/applications', writeLimiter, validate(faculty.schemas.apply), ah(faculty.apply));
f.get('/applications', requireRole('moderator','admin'), ah(faculty.queue));
f.patch('/applications/:id', requireRole('moderator','admin'), writeLimiter, validate(faculty.schemas.review), ah(faculty.review));
api.use('/faculty', f);

const admin = Router();
admin.use(requireAuth, requireRole('admin'));
admin.get('/moderators', ah(moderators.list));
admin.post('/moderators', writeLimiter, validate(moderators.schemas.grant), ah(moderators.grant));
admin.delete('/moderators/:id', writeLimiter, ah(moderators.remove));
api.use('/admin', admin);

// ── /api/users
const u = Router();
u.use(requireAuth);
u.get('/me/dashboard', ah(users.dashboard));
u.patch('/me', writeLimiter, validate(users.schemas.update), ah(users.updateMe));
u.get('/me/blocks', ah(users.listBlocks));
u.get('/search', ah(users.searchUsers));
u.get('/by-username/:username', ah(users.getByUsername));
u.post('/:id/block', writeLimiter, ah(users.block));
u.delete('/:id/block', writeLimiter, ah(users.unblock));
api.use('/users', u);

// ── /api/classes
const c = Router();
c.use(requireAuth);
c.get('/', ah(classes.list));
c.get('/mine', ah(classes.mine));
c.post('/', requireRole('faculty','admin'), writeLimiter, validate(classes.schemas.create), ah(classes.create));
c.get('/:id', ah(classes.get));
c.patch('/:id', writeLimiter, validate(classes.schemas.update), ah(classes.update));
c.post('/:id/enroll', writeLimiter, ah(classes.enroll));
c.delete('/:id/enroll', writeLimiter, ah(classes.unenroll));
c.post('/:id/start', writeLimiter, ah(classes.start));
c.post('/:id/end', writeLimiter, ah(classes.end));
c.post('/:id/cancel', writeLimiter, ah(classes.cancel));
api.use('/classes', c);

// ── /api/groups
const g = Router();
g.use(requireAuth);
g.get('/', ah(groups.list));
g.post('/', writeLimiter, validate(groups.schemas.create), ah(groups.create));
g.get('/invite/:token', ah(groups.previewInvite));
g.post('/invite/:token/accept', writeLimiter, ah(groups.acceptInvite));
g.get('/:id', ah(groups.get));
g.delete('/:id', writeLimiter, ah(groups.destroy));
g.post('/:id/join', writeLimiter, ah(groups.join));
g.post('/:id/leave', writeLimiter, ah(groups.leave));
g.delete('/:id/members/:userId', writeLimiter, ah(groups.kick));
g.post('/:id/invites', writeLimiter, validate(groups.schemas.invite), ah(groups.createInvite));
g.post('/:id/resources', writeLimiter, validate(groups.schemas.resource), ah(groups.addResource));
g.delete('/:id/resources/:resourceId', writeLimiter, ah(groups.deleteResource));
g.post('/:id/announcements', writeLimiter, validate(groups.schemas.announcement), ah(groups.announce));
g.post('/:id/sessions', writeLimiter, ah(groups.startSession));
api.use('/groups', g);

// ── /api/rooms (join a live classroom, get LiveKit token)
const r = Router();
r.use(requireAuth);
r.post('/class/:classId/join', writeLimiter, ah(rooms.join));
r.post('/class/:classId/leave', ah(rooms.leave));
r.get('/:roomId', ah(rooms.getRoom));
api.use('/rooms', r);

// ── /api/participants (host controls)
const p = Router();
p.use(requireAuth);
p.get('/:classId', ah(participants.list));
p.post('/:classId/:userId/mute', writeLimiter, ah(participants.mute));
p.post('/:classId/:userId/remove', writeLimiter, ah(participants.remove));
p.post('/:classId/:userId/restore', writeLimiter, ah(participants.restore));
p.patch('/:classId/:userId/permissions', writeLimiter, validate(participants.schemas.perms), ah(participants.setPermissions));
api.use('/participants', p);

// ── /api/messages
const m = Router();
m.use(requireAuth);
m.get('/room/:roomId', ah(messages.list));
m.post('/room/:roomId', writeLimiter, validate(messages.schemas.send), ah(messages.send));
m.delete('/:id', writeLimiter, ah(messages.remove));
api.use('/messages', m);

// ── /api/notifications
const n = Router();
n.use(requireAuth);
n.get('/', ah(notifications.list));
n.post('/read-all', ah(notifications.markAllRead));
n.post('/:id/read', ah(notifications.markRead));
api.use('/notifications', n);

// ── /api/feedback
const fb = Router();  // FIXED: Changed 'f' to 'fb' here
fb.use(requireAuth);
fb.post('/', writeLimiter, validate(feedback.schemas.create), ah(feedback.create));
fb.get('/class/:classId', ah(feedback.forClass));
api.use('/feedback', fb);

// ── /api/reports
const rp = Router();
rp.use(requireAuth);
rp.post('/', writeLimiter, validate(reports.schemas.create), ah(reports.create));
rp.get('/mine', ah(reports.mine));
rp.get('/queue', requireRole('moderator', 'admin'), ah(reports.queue));
rp.patch('/:id', requireRole('moderator', 'admin'), validate(reports.schemas.review), ah(reports.review));
api.use('/reports', rp);

export default api;