import { Server } from 'socket.io';
import { z } from 'zod';
import { env } from '../config/env.js';
import { query } from '../config/db.js';
import { userFromToken } from '../middleware/auth.js';
import { getRoomAccess } from '../services/access.js';
import { postMessage } from '../services/messages.js';
import { setIO } from '../services/realtime.js';

const ALLOWED_EMOJI = ['👍', '❤️', '👏', '🔥', '😂', '😮', '🎉', '💡'];
const presence = new Map(); // roomId -> Map(userId -> {count, user})

const presenceList = (roomId) => [...(presence.get(roomId)?.values() || [])].map((v) => v.user);

function addPresence(roomId, user) {
  if (!presence.has(roomId)) presence.set(roomId, new Map());
  const m = presence.get(roomId);
  const cur = m.get(user.id);
  m.set(user.id, { count: (cur?.count || 0) + 1, user });
}
function removePresence(roomId, userId) {
  const m = presence.get(roomId); const cur = m?.get(userId);
  if (!cur) return;
  if (cur.count <= 1) m.delete(userId); else cur.count -= 1;
  if (!m.size) presence.delete(roomId);
}

export function initSockets(httpServer) {
  const io = new Server(httpServer, { cors: { origin: env.clientUrls, credentials: false }, maxHttpBufferSize: 1e5 });
  setIO(io);

  io.use(async (socket, next) => {
    try {
      const user = await userFromToken(socket.handshake.auth?.token || '');
      socket.data.user = user;
      const blocked = (await query('SELECT blocked_id FROM user_blocks WHERE blocker_id=$1', [user.id])).rows;
      socket.data.blocked = new Set(blocked.map((r) => r.blocked_id));
      socket.data.rooms = new Set();
      socket.data.bucket = { tokens: 6, last: Date.now() };
      next();
    } catch (e) { next(new Error(e.message || 'unauthorized')); }
  });

  const allow = (socket) => { // token bucket: ~3 msgs/sec, burst 6
    const b = socket.data.bucket; const now = Date.now();
    b.tokens = Math.min(6, b.tokens + ((now - b.last) / 1000) * 3); b.last = now;
    if (b.tokens < 1) return false; b.tokens -= 1; return true;
  };

  io.on('connection', (socket) => {
    const me = socket.data.user;
    const brief = { id: me.id, username: me.username, display_name: me.display_name, avatar_url: me.avatar_url };
    socket.join(`user:${me.id}`);

    socket.on('room:join', async ({ roomId } = {}, ack) => {
      try {
        const access = await getRoomAccess(me.id, roomId);
        if (!access.ok) return ack?.({ ok: false, error: 'No access to this room' });
        if (!socket.data.rooms.has(roomId)) {
          socket.data.rooms.add(roomId); socket.join(`room:${roomId}`); addPresence(roomId, brief);
        }
        io.to(`room:${roomId}`).emit('presence:update', { roomId, users: presenceList(roomId) });
        ack?.({ ok: true, role: access.role, users: presenceList(roomId) });
      } catch { ack?.({ ok: false, error: 'Could not join room' }); }
    });

    const leaveRoom = (roomId) => {
      if (!socket.data.rooms.delete(roomId)) return;
      socket.leave(`room:${roomId}`); removePresence(roomId, me.id);
      io.to(`room:${roomId}`).emit('presence:update', { roomId, users: presenceList(roomId) });
    };
    socket.on('room:leave', ({ roomId } = {}) => leaveRoom(roomId));

    socket.on('message:send', async ({ roomId, body } = {}, ack) => {
      if (!socket.data.rooms.has(roomId)) return ack?.({ ok: false, error: 'Join the room first' });
      if (!allow(socket)) return ack?.({ ok: false, error: 'You are sending messages too fast' });
      try {
        const msg = await postMessage(me, roomId, body);
        const sockets = await io.in(`room:${roomId}`).fetchSockets();
        for (const s of sockets) if (!s.data.blocked?.has(me.id)) s.emit('message:new', msg);
        ack?.({ ok: true });
      } catch (e) { ack?.({ ok: false, error: e.message }); }
    });

    socket.on('typing', ({ roomId, isTyping } = {}) => {
      if (!socket.data.rooms.has(roomId)) return;
      socket.to(`room:${roomId}`).emit('typing', { roomId, user: brief, isTyping: !!isTyping });
    });

    socket.on('reaction:send', ({ roomId, emoji } = {}) => {
      if (!socket.data.rooms.has(roomId) || !ALLOWED_EMOJI.includes(emoji) || !allow(socket)) return;
      io.to(`room:${roomId}`).emit('reaction:new', { roomId, emoji, user: brief, at: Date.now() });
    });

    socket.on('disconnect', () => { for (const roomId of [...socket.data.rooms]) leaveRoom(roomId); });
  });
  return io;
}
