import { AccessToken, RoomServiceClient } from 'livekit-server-sdk';

export function getLiveKitConfig() {
  const url = String(process.env.LIVEKIT_URL || '').trim();
  const apiKey = String(process.env.LIVEKIT_API_KEY || '').trim();
  const apiSecret = String(process.env.LIVEKIT_API_SECRET || '').trim();
  const defaultHlsUrl = String(process.env.HLS_DEFAULT_PLAYBACK_URL || '').trim();
  const configured = Boolean(url && apiKey && apiSecret);
  return {
    configured,
    url,
    httpUrl: url.replace(/^wss:/i, 'https:').replace(/^ws:/i, 'http:'),
    apiKey,
    apiSecret,
    defaultHlsUrl
  };
}

export function isLiveKitConfigured() {
  return getLiveKitConfig().configured;
}

export function getLiveKitRoomName(sessionId) {
  return `riseher-live-${sessionId}`;
}

export function getMediaCapabilities() {
  const cfg = getLiveKitConfig();
  return {
    sfuConfigured: cfg.configured,
    sfuProvider: cfg.configured ? 'livekit' : 'p2p-adaptive',
    hlsSupported: true,
    defaultHlsConfigured: Boolean(cfg.defaultHlsUrl),
    recommendedCapacity: {
      INTERACTIVE: cfg.configured ? '50–150+ users (LiveKit SFU)' : '6–12 users (P2P Mesh)',
      WEBINAR: cfg.configured ? '150–500+ viewers (LiveKit SFU Stage)' : '15–25 viewers (Host-Star P2P)',
      HLS: '500–1,000+ viewers (HLS Broadcast + Live Chat)'
    }
  };
}

export async function createLiveKitToken({
  sessionId,
  user,
  isHost = false,
  canPublish = true,
  broadcastMode = 'INTERACTIVE'
}) {
  const cfg = getLiveKitConfig();
  if (!cfg.configured) return null;

  const roomName = getLiveKitRoomName(sessionId);
  const at = new AccessToken(cfg.apiKey, cfg.apiSecret, {
    identity: String(user.id),
    name: String(user.name || 'Member'),
    ttl: '6h',
    metadata: JSON.stringify({
      userId: user.id,
      role: user.role,
      isHost: Boolean(isHost),
      initials: user.initials || String(user.name || 'M').slice(0, 2).toUpperCase(),
      avatarUrl: user.avatarUrl || null,
      broadcastMode
    })
  });

  at.addGrant({
    room: roomName,
    roomJoin: true,
    canSubscribe: true,
    canPublish: Boolean(canPublish),
    canPublishData: true,
    roomAdmin: Boolean(isHost)
  });

  const token = await at.toJwt();
  return {
    livekitUrl: cfg.url,
    roomName,
    token,
    canPublish: Boolean(canPublish)
  };
}

export async function updateLiveKitParticipantPermissions({
  sessionId,
  identity,
  canPublish = false
}) {
  const cfg = getLiveKitConfig();
  if (!cfg.configured || !identity) return { updated: false };

  try {
    const client = new RoomServiceClient(cfg.httpUrl, cfg.apiKey, cfg.apiSecret);
    await client.updateParticipant(getLiveKitRoomName(sessionId), String(identity), {
      permission: {
        canSubscribe: true,
        canPublish: Boolean(canPublish),
        canPublishData: true
      }
    });
    return { updated: true };
  } catch (err) {
    // Participant may not yet be connected to SFU room (e.g., watching HLS)
    return { updated: false, reason: err?.message || 'Participant not in SFU room' };
  }
}

export function normalizeBroadcastMode(raw) {
  const upper = String(raw || '').trim().toUpperCase();
  if (upper === 'WEBINAR' || upper === 'HLS') return upper;
  return 'INTERACTIVE';
}

export function sanitizeHlsUrl(raw) {
  const str = String(raw || '').trim();
  if (!str) return null;
  try {
    const parsed = new URL(str);
    if (!['http:', 'https:'].includes(parsed.protocol)) return null;
    return parsed.href;
  } catch {
    return null;
  }
}

export function parseStageSpeakerIds(rawJson) {
  if (!rawJson) return [];
  if (Array.isArray(rawJson)) return rawJson.filter(Boolean);
  try {
    const parsed = JSON.parse(rawJson);
    return Array.isArray(parsed) ? [...new Set(parsed.filter((id) => typeof id === 'string' && id.trim()))] : [];
  } catch {
    return [];
  }
}
