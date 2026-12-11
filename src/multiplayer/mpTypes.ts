export type AvatarPresetId =
  | 'heritage-explorer'
  | 'pilgrim-sari'
  | 'kurta-local'
  | 'daura-topi'
  | 'priest-uttariya'
  | 'mountain-guide';

export type PlayerSyncGait =
  | 'idle'
  | 'crouch'
  | 'walk'
  | 'run'
  | 'sprint'
  | 'jump'
  | 'fall'
  | 'land'
  | 'sit';

export type RoomVisibility = 'public' | 'private';

export interface AvatarPresetMeta {
  id: AvatarPresetId;
  label: string;
  subtitle: string;
  swatchHex: string;
  accentHex: string;
}

export const AVATAR_PRESETS: AvatarPresetMeta[] = [
  {
    id: 'heritage-explorer',
    label: 'Heritage Explorer',
    subtitle: 'Terracotta field coat & daypack',
    swatchHex: '#8e3b2e',
    accentHex: '#d4a23a',
  },
  {
    id: 'pilgrim-sari',
    label: 'Crimson Sari',
    subtitle: 'Marigold-bordered woven sari & shawl',
    swatchHex: '#a82b33',
    accentHex: '#e2a33a',
  },
  {
    id: 'kurta-local',
    label: 'Saffron Kurta',
    subtitle: 'Traditional Kathmandu valley kurta',
    swatchHex: '#c8732a',
    accentHex: '#ead6b3',
  },
  {
    id: 'daura-topi',
    label: 'Daura & Dhaka Topi',
    subtitle: 'Nepalese daura-suruwal & heritage cap',
    swatchHex: '#4f5a67',
    accentHex: '#7c1c1c',
  },
  {
    id: 'priest-uttariya',
    label: 'Temple Priest',
    subtitle: 'White dhoti, sacred thread & saffron shawl',
    swatchHex: '#efe9dc',
    accentHex: '#d87624',
  },
  {
    id: 'mountain-guide',
    label: 'Himalayan Guide',
    subtitle: 'Olive trek vest, sunhat & pack',
    swatchHex: '#3f5a4a',
    accentHex: '#cbb48c',
  },
];

export const VALID_AVATAR_IDS = new Set<string>(AVATAR_PRESETS.map((a) => a.id));

export const VALID_GAITS = new Set<string>([
  'idle',
  'crouch',
  'walk',
  'run',
  'sprint',
  'jump',
  'fall',
  'land',
  'sit',
]);

export const WORLD_BOUNDARIES = {
  minX: -214,
  maxX: 534,
  minZ: -304,
  maxZ: 274,
  minY: -8,
  maxY: 95,
} as const;

export const MAX_ROOM_CAPACITY = 12;
export const DEFAULT_PUBLIC_ROOM_ID = 'courtyard-commons';
export const PLAYER_SYNC_INTERVAL_MS = 85; // ~11.8 Hz throttled updates
export const REMOTE_AVATAR_VISIBILITY_RADIUS_M = 140;
export const PROXIMITY_VOICE_FULL_RANGE_M = 3.0;
export const PROXIMITY_VOICE_MAX_RANGE_M = 28.0;

export const VALID_BELL_LABELS: Record<string, string> = {
  'courtyard-north-bell': 'North Courtyard Bronze Bell',
  'courtyard-south-bell': 'South Courtyard Great Bell',
  'bhuwaneshwari-bell': 'Bhuwaneshwari Shrine Bell',
  'ram-mandir-bell': 'Pandra Shivalaya Terrace Bell',
  'goraknath-bell': 'Goraknath Hilltop Bell',
  'guhyeshwari-bell': 'Guhyeshwari Enclosure Bell',
};

export interface PlayerTransformPayload {
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  speed: number;
  gait: PlayerSyncGait;
}

export interface RemotePlayerState extends PlayerTransformPayload {
  id: string;
  displayName: string;
  avatarId: AvatarPresetId;
  updatedAtMs: number;
}

export interface RoomParticipant {
  id: string;
  displayName: string;
  avatarId: AvatarPresetId;
  isHost: boolean;
  connected: boolean;
  voiceJoined: boolean;
  voiceMuted: boolean;
  voiceSpeaking: boolean;
  joinedAtMs: number;
}

export interface CoopTourState {
  active: boolean;
  paused: boolean;
  stopIndex: number;
  startedById: string | null;
  startedByName: string | null;
  updatedAtMs: number;
}

export interface PublicRoomSummary {
  id: string;
  name: string;
  visibility: RoomVisibility;
  participantCount: number;
  maxCapacity: number;
  hostName: string;
  tourActive: boolean;
  voiceEnabled: boolean;
  createdAtMs: number;
}

export interface RoomStateSnapshot {
  id: string;
  name: string;
  visibility: RoomVisibility;
  code?: string;
  hostId: string;
  maxCapacity: number;
  voiceEnabled: boolean;
  participants: RoomParticipant[];
  players: RemotePlayerState[];
  coopTour: CoopTourState;
  createdAtMs: number;
}

export type ChatMessageKind = 'chat' | 'system' | 'discovery' | 'interaction';

export interface MultiplayerChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  text: string;
  kind: ChatMessageKind;
  timestampMs: number;
}

export interface BellRingEvent {
  roomId: string;
  bellId: string;
  bellTitle: string;
  actorId: string;
  actorName: string;
  timestampMs: number;
}

export interface DiscoveryShareEvent {
  roomId: string;
  actorId: string;
  actorName: string;
  landmarkId: string;
  landmarkName: string;
  timestampMs: number;
}

export interface VoicePeerSignalPayload {
  targetId: string;
  fromId?: string;
  sdp?: unknown;
  candidate?: unknown;
}

export interface VoiceStateUpdate {
  voiceJoined: boolean;
  voiceMuted: boolean;
  voiceSpeaking: boolean;
}

export interface RoomActionAck {
  ok: boolean;
  error?: string;
  room?: RoomStateSnapshot;
  playerId?: string;
}

export function stripControlAndHtml(raw: string): string {
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function sanitizeDisplayName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Guest Pilgrim';
  const cleaned = stripControlAndHtml(raw).slice(0, 24);
  return cleaned.length >= 2 ? cleaned : 'Guest Pilgrim';
}

export function sanitizeRoomName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Sanctuary Courtyard';
  const cleaned = stripControlAndHtml(raw).slice(0, 36);
  return cleaned.length >= 2 ? cleaned : 'Sanctuary Courtyard';
}

export function sanitizeChatMessage(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return stripControlAndHtml(raw).slice(0, 240);
}

export function sanitizeAvatarId(raw: unknown): AvatarPresetId {
  if (typeof raw === 'string' && VALID_AVATAR_IDS.has(raw)) {
    return raw as AvatarPresetId;
  }
  return 'heritage-explorer';
}

export function normalizeRoomCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
}

export function clampFiniteNumber(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

export function sanitizePlayerTransform(
  input: unknown,
  prev?: PlayerTransformPayload | null,
  dtSec = 0.25,
): PlayerTransformPayload {
  const src = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  let x = clampFiniteNumber(src.x, WORLD_BOUNDARIES.minX, WORLD_BOUNDARIES.maxX, prev?.x ?? -12.5);
  let y = clampFiniteNumber(src.y, WORLD_BOUNDARIES.minY, WORLD_BOUNDARIES.maxY, prev?.y ?? 0.2);
  let z = clampFiniteNumber(src.z, WORLD_BOUNDARIES.minZ, WORLD_BOUNDARIES.maxZ, prev?.z ?? -11.2);
  const yaw = clampFiniteNumber(src.yaw, -Math.PI * 64, Math.PI * 64, prev?.yaw ?? -2.21);
  const vx = clampFiniteNumber(src.vx, -18, 18, 0);
  const vz = clampFiniteNumber(src.vz, -18, 18, 0);
  const speed = clampFiniteNumber(src.speed, 0, 18, 0);
  const gait: PlayerSyncGait =
    typeof src.gait === 'string' && VALID_GAITS.has(src.gait)
      ? (src.gait as PlayerSyncGait)
      : 'idle';

  // Anti-cheat / speed guard: permit genuine teleport snaps to known landmarks (handled gently if reasonable)
  // while capping extreme continuous movement hacks when dt is small.
  if (prev && dtSec > 0 && dtSec < 0.8) {
    const dist = Math.hypot(x - prev.x, z - prev.z);
    // Genuine quick-teleports jump across landmarks (>28m in a single tick); smooth high-speed movement
    // caps around ~14 m/s so speed-hacked small steps get clamped back smoothly.
    const maxStep = Math.max(4.5, 16 * dtSec);
    if (dist > maxStep && dist < 26) {
      const ratio = maxStep / dist;
      x = prev.x + (x - prev.x) * ratio;
      z = prev.z + (z - prev.z) * ratio;
      y = clampFiniteNumber(y, prev.y - 6, prev.y + 8, prev.y);
    }
  }

  return { x, y, z, yaw, vx, vz, speed, gait };
}

/**
 * Computes normalized Web Audio proximity gain [0..1] based on 3D distance between listeners.
 */
export function computeProximityVoiceGain(
  distanceM: number,
  fullRangeM = PROXIMITY_VOICE_FULL_RANGE_M,
  maxRangeM = PROXIMITY_VOICE_MAX_RANGE_M,
): number {
  if (!Number.isFinite(distanceM) || distanceM < 0) return 0;
  if (distanceM <= fullRangeM) return 1;
  if (distanceM >= maxRangeM) return 0;
  const t = (distanceM - fullRangeM) / Math.max(0.01, maxRangeM - fullRangeM);
  // Smooth cosine/quadratic roll-off sounds natural across courtyard distances
  const linear = 1 - t;
  return Number((linear * linear).toFixed(4));
}

/**
 * Wraps angle difference into [-PI, PI] for shortest-arc yaw interpolation.
 */
export function shortestAngleDelta(fromRad: number, toRad: number): number {
  let diff = ((toRad - fromRad + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}
