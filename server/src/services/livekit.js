import { AccessToken, RoomServiceClient, TrackSource, TrackType } from 'livekit-server-sdk';
import { env, livekitConfigured } from '../config/env.js';
import { AppError } from '../utils/http.js';

const assertConfigured = () => {
  if (!livekitConfigured()) throw new AppError(503, 'Live video is not configured on the server (missing LIVEKIT_* variables).');
};
const httpUrl = () => env.livekit.url.replace(/^wss:/, 'https:').replace(/^ws:/, 'http:');
const roomService = () => new RoomServiceClient(httpUrl(), env.livekit.apiKey, env.livekit.apiSecret);

export const livekitRoomName = (classId) => `class-${classId}`;

/** can: { publish: bool, screen: bool, isHost: bool } */
export async function createJoinToken({ classId, userId, name, can }) {
  assertConfigured();
  const sources = [];
  if (can.publish) sources.push(TrackSource.MICROPHONE, TrackSource.CAMERA);
  if (can.screen) sources.push(TrackSource.SCREEN_SHARE, TrackSource.SCREEN_SHARE_AUDIO);
  const at = new AccessToken(env.livekit.apiKey, env.livekit.apiSecret, {
    identity: userId, name, ttl: '2h',
    metadata: JSON.stringify({ host: !!can.isHost }),
  });
  at.addGrant({
    room: livekitRoomName(classId), roomJoin: true,
    canSubscribe: true, canPublishData: true,
    canPublish: sources.length > 0, canPublishSources: sources,
    roomAdmin: false,
  });
  return { token: await at.toJwt(), url: env.livekit.url };
}

export async function setParticipantPermissions(classId, identity, { publish, screen }) {
  assertConfigured();
  const sources = [];
  if (publish) sources.push(TrackSource.MICROPHONE, TrackSource.CAMERA);
  if (screen) sources.push(TrackSource.SCREEN_SHARE, TrackSource.SCREEN_SHARE_AUDIO);
  await roomService().updateParticipant(livekitRoomName(classId), identity, undefined, {
    canSubscribe: true, canPublish: sources.length > 0, canPublishData: true, canPublishSources: sources,
  });
}

export async function muteParticipant(classId, identity) {
  assertConfigured();
  const svc = roomService();
  const room = livekitRoomName(classId);
  const p = await svc.getParticipant(room, identity);
  await Promise.all((p.tracks || [])
    .filter((t) => t.type === TrackType.AUDIO && !t.muted)
    .map((t) => svc.mutePublishedTrack(room, identity, t.sid, true)));
}

export async function removeParticipant(classId, identity) {
  assertConfigured();
  await roomService().removeParticipant(livekitRoomName(classId), identity).catch(() => {});
}

export async function closeRoom(classId) {
  if (!livekitConfigured()) return;
  await roomService().deleteRoom(livekitRoomName(classId)).catch(() => {});
}
