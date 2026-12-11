import crypto from 'node:crypto';
import {
  DEFAULT_PUBLIC_ROOM_ID,
  MAX_ROOM_CAPACITY,
  VALID_BELL_LABELS,
  clampFiniteNumber,
  normalizeRoomCode,
  sanitizeAvatarId,
  sanitizeChatMessage,
  sanitizeDisplayName,
  sanitizePlayerTransform,
  sanitizeRoomName,
  type AvatarPresetId,
  type BellRingEvent,
  type CoopTourState,
  type DiscoveryShareEvent,
  type MultiplayerChatMessage,
  type PlayerTransformPayload,
  type PublicRoomSummary,
  type RemotePlayerState,
  type RoomActionAck,
  type RoomParticipant,
  type RoomStateSnapshot,
  type RoomVisibility,
  type VoiceStateUpdate,
} from '../multiplayer/mpTypes.ts';

interface InternalPlayerRecord {
  id: string;
  sessionToken: string;
  displayName: string;
  avatarId: AvatarPresetId;
  roomId: string | null;
  connected: boolean;
  voiceJoined: boolean;
  voiceMuted: boolean;
  voiceSpeaking: boolean;
  joinedAtMs: number;
  lastHeartbeatMs: number;
  transform: PlayerTransformPayload;
  transformUpdatedAtMs: number;
  chatTimestamps: number[];
  interactTimestamps: number[];
  signalTimestamps: number[];
}

interface InternalRoomRecord {
  id: string;
  name: string;
  visibility: RoomVisibility;
  code: string;
  hostId: string;
  maxCapacity: number;
  voiceEnabled: boolean;
  persistent: boolean;
  participantIds: string[];
  coopTour: CoopTourState;
  chatHistory: MultiplayerChatMessage[];
  bellCooldowns: Map<string, number>;
  createdAtMs: number;
}

const MAX_CHAT_HISTORY = 60;
const TOUR_STOP_COUNT = 8;

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(6);
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

function generateId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(6).toString('hex')}`;
}

function allowRateLimitedAction(
  timestamps: number[],
  nowMs: number,
  windowMs: number,
  maxEvents: number,
): boolean {
  while (timestamps.length > 0 && nowMs - timestamps[0] > windowMs) {
    timestamps.shift();
  }
  if (timestamps.length >= maxEvents) {
    return false;
  }
  timestamps.push(nowMs);
  return true;
}

export class MultiplayerWorldService {
  private readonly players = new Map<string, InternalPlayerRecord>();
  private readonly rooms = new Map<string, InternalRoomRecord>();

  constructor(nowMs = Date.now()) {
    // Seed one persistent public courtyard sanctuary room so explorers always see an inviting space
    this.rooms.set(DEFAULT_PUBLIC_ROOM_ID, {
      id: DEFAULT_PUBLIC_ROOM_ID,
      name: 'Pashupatinath Courtyard Commons',
      visibility: 'public',
      code: 'PASHU1',
      hostId: '',
      maxCapacity: MAX_ROOM_CAPACITY,
      voiceEnabled: true,
      persistent: true,
      participantIds: [],
      coopTour: {
        active: false,
        paused: false,
        stopIndex: 0,
        startedById: null,
        startedByName: null,
        updatedAtMs: nowMs,
      },
      chatHistory: [],
      bellCooldowns: new Map(),
      createdAtMs: nowMs,
    });
  }

  public registerClient(
    socketId: string,
    payload: { displayName?: unknown; avatarId?: unknown } = {},
    nowMs = Date.now(),
  ): { playerId: string; displayName: string; avatarId: AvatarPresetId } {
    const existing = this.players.get(socketId);
    const displayName = sanitizeDisplayName(payload.displayName);
    const avatarId = sanitizeAvatarId(payload.avatarId);

    if (existing) {
      existing.displayName = displayName;
      existing.avatarId = avatarId;
      existing.connected = true;
      existing.lastHeartbeatMs = nowMs;
      return { playerId: existing.id, displayName, avatarId };
    }

    const record: InternalPlayerRecord = {
      id: socketId,
      sessionToken: generateId('sess'),
      displayName,
      avatarId,
      roomId: null,
      connected: true,
      voiceJoined: false,
      voiceMuted: true,
      voiceSpeaking: false,
      joinedAtMs: nowMs,
      lastHeartbeatMs: nowMs,
      transform: {
        x: -12.5,
        y: 0.2,
        z: -11.2,
        yaw: -2.21,
        vx: 0,
        vz: 0,
        speed: 0,
        gait: 'idle',
      },
      transformUpdatedAtMs: nowMs,
      chatTimestamps: [],
      interactTimestamps: [],
      signalTimestamps: [],
    };
    this.players.set(socketId, record);
    return { playerId: record.id, displayName, avatarId };
  }

  public updateIdentity(
    socketId: string,
    payload: { displayName?: unknown; avatarId?: unknown },
  ): {
    changed: boolean;
    roomId: string | null;
    player?: RemotePlayerState;
    participant?: RoomParticipant;
  } {
    const player = this.players.get(socketId);
    if (!player) return { changed: false, roomId: null };

    const nextName =
      payload.displayName !== undefined
        ? sanitizeDisplayName(payload.displayName)
        : player.displayName;
    const nextAvatar =
      payload.avatarId !== undefined ? sanitizeAvatarId(payload.avatarId) : player.avatarId;

    const changed = nextName !== player.displayName || nextAvatar !== player.avatarId;
    player.displayName = nextName;
    player.avatarId = nextAvatar;

    const room = player.roomId ? this.rooms.get(player.roomId) : undefined;
    return {
      changed,
      roomId: player.roomId,
      player: this.toRemotePlayerState(player),
      participant: room ? this.toParticipant(player, room) : undefined,
    };
  }

  public heartbeat(socketId: string, nowMs = Date.now()): boolean {
    const p = this.players.get(socketId);
    if (!p) return false;
    p.lastHeartbeatMs = nowMs;
    return true;
  }

  public getPublicRoomSummaries(): PublicRoomSummary[] {
    const list: PublicRoomSummary[] = [];
    for (const room of this.rooms.values()) {
      if (room.visibility !== 'public') continue;
      const host = room.hostId ? this.players.get(room.hostId) : undefined;
      list.push({
        id: room.id,
        name: room.name,
        visibility: room.visibility,
        participantCount: room.participantIds.length,
        maxCapacity: room.maxCapacity,
        hostName: host?.displayName ?? (room.persistent ? 'Open Sanctuary' : 'Host'),
        tourActive: room.coopTour.active,
        voiceEnabled: room.voiceEnabled,
        createdAtMs: room.createdAtMs,
      });
    }
    return list.sort((a, b) => b.participantCount - a.participantCount || a.createdAtMs - b.createdAtMs);
  }

  public getRoomSnapshot(roomId: string, includeCode = false): RoomStateSnapshot | null {
    const room = this.rooms.get(roomId);
    if (!room) return null;

    const participants: RoomParticipant[] = [];
    const players: RemotePlayerState[] = [];
    for (const pid of room.participantIds) {
      const p = this.players.get(pid);
      if (!p) continue;
      participants.push(this.toParticipant(p, room));
      players.push(this.toRemotePlayerState(p));
    }

    return {
      id: room.id,
      name: room.name,
      visibility: room.visibility,
      code: includeCode ? room.code : undefined,
      hostId: room.hostId,
      maxCapacity: room.maxCapacity,
      voiceEnabled: room.voiceEnabled,
      participants,
      players,
      coopTour: { ...room.coopTour },
      createdAtMs: room.createdAtMs,
    };
  }

  public getRoomChatHistory(roomId: string): MultiplayerChatMessage[] {
    const room = this.rooms.get(roomId);
    if (!room) return [];
    return room.chatHistory.slice();
  }

  public getPlayerRoomId(socketId: string): string | null {
    return this.players.get(socketId)?.roomId ?? null;
  }

  public createRoom(
    socketId: string,
    payload: {
      name?: unknown;
      visibility?: unknown;
      maxCapacity?: unknown;
      voiceEnabled?: unknown;
      initialTransform?: unknown;
    },
    nowMs = Date.now(),
  ): { ack: RoomActionAck; previousRoomId: string | null; previousRoomHostId: string | null } {
    const player = this.players.get(socketId);
    if (!player) {
      return {
        ack: { ok: false, error: 'Session not registered.' },
        previousRoomId: null,
        previousRoomHostId: null,
      };
    }

    const leaveRes = this.leaveCurrentRoom(socketId, nowMs);

    const visibility: RoomVisibility = payload.visibility === 'private' ? 'private' : 'public';
    const maxCapacity = Math.round(
      clampFiniteNumber(payload.maxCapacity, 2, MAX_ROOM_CAPACITY, MAX_ROOM_CAPACITY),
    );
    const voiceEnabled = payload.voiceEnabled !== false;
    const roomId = generateId('room');
    let code = generateRoomCode();
    while (this.findRoomByCode(code)) {
      code = generateRoomCode();
    }

    if (payload.initialTransform) {
      player.transform = sanitizePlayerTransform(payload.initialTransform, player.transform, 1);
      player.transformUpdatedAtMs = nowMs;
    }

    player.voiceJoined = false;
    player.voiceMuted = true;
    player.voiceSpeaking = false;
    player.roomId = roomId;

    const room: InternalRoomRecord = {
      id: roomId,
      name: sanitizeRoomName(payload.name),
      visibility,
      code,
      hostId: player.id,
      maxCapacity,
      voiceEnabled,
      persistent: false,
      participantIds: [player.id],
      coopTour: {
        active: false,
        paused: false,
        stopIndex: 0,
        startedById: null,
        startedByName: null,
        updatedAtMs: nowMs,
      },
      chatHistory: [],
      bellCooldowns: new Map(),
      createdAtMs: nowMs,
    };

    this.rooms.set(roomId, room);
    this.appendSystemMessage(room, `${player.displayName} opened the ${visibility} room.`, nowMs);

    return {
      ack: {
        ok: true,
        playerId: player.id,
        room: this.getRoomSnapshot(room.id, true) ?? undefined,
      },
      previousRoomId: leaveRes.leftRoomId,
      previousRoomHostId: leaveRes.newHostId,
    };
  }

  public joinRoom(
    socketId: string,
    payload: {
      roomId?: unknown;
      code?: unknown;
      initialTransform?: unknown;
    },
    nowMs = Date.now(),
  ): {
    ack: RoomActionAck;
    previousRoomId: string | null;
    previousRoomHostId: string | null;
    joinedParticipant?: RoomParticipant;
    joinedPlayer?: RemotePlayerState;
    systemMessage?: MultiplayerChatMessage;
  } {
    const player = this.players.get(socketId);
    if (!player) {
      return {
        ack: { ok: false, error: 'Session not registered.' },
        previousRoomId: null,
        previousRoomHostId: null,
      };
    }

    let targetRoom: InternalRoomRecord | undefined;
    const code = normalizeRoomCode(payload.code);
    if (typeof payload.roomId === 'string' && payload.roomId.trim()) {
      targetRoom = this.rooms.get(payload.roomId.trim());
    } else if (code) {
      targetRoom = this.findRoomByCode(code);
    }

    if (!targetRoom) {
      return {
        ack: { ok: false, error: 'Exploration room not found or invalid room code.' },
        previousRoomId: null,
        previousRoomHostId: null,
      };
    }

    // Strict server authorization check for private rooms
    if (targetRoom.visibility === 'private') {
      const alreadyIn = targetRoom.participantIds.includes(player.id);
      if (!alreadyIn && (!code || code !== targetRoom.code)) {
        return {
          ack: { ok: false, error: 'Valid invite code required to join this private room.' },
          previousRoomId: null,
          previousRoomHostId: null,
        };
      }
    }

    const alreadyInTarget = targetRoom.participantIds.includes(player.id);
    if (!alreadyInTarget && targetRoom.participantIds.length >= targetRoom.maxCapacity) {
      return {
        ack: { ok: false, error: `Room is at maximum capacity (${targetRoom.maxCapacity} explorers).` },
        previousRoomId: null,
        previousRoomHostId: null,
      };
    }

    let previousRoomId: string | null = null;
    let previousRoomHostId: string | null = null;
    if (player.roomId && player.roomId !== targetRoom.id) {
      const leaveRes = this.leaveCurrentRoom(socketId, nowMs);
      previousRoomId = leaveRes.leftRoomId;
      previousRoomHostId = leaveRes.newHostId;
    }

    if (payload.initialTransform) {
      player.transform = sanitizePlayerTransform(payload.initialTransform, player.transform, 1);
      player.transformUpdatedAtMs = nowMs;
    }

    player.roomId = targetRoom.id;
    player.voiceJoined = false;
    player.voiceMuted = true;
    player.voiceSpeaking = false;

    if (!targetRoom.participantIds.includes(player.id)) {
      targetRoom.participantIds.push(player.id);
    }
    if (!targetRoom.hostId || !targetRoom.participantIds.includes(targetRoom.hostId)) {
      targetRoom.hostId = player.id;
    }

    const sysMsg = this.appendSystemMessage(
      targetRoom,
      `${player.displayName} entered the sanctuary room.`,
      nowMs,
    );

    return {
      ack: {
        ok: true,
        playerId: player.id,
        room: this.getRoomSnapshot(targetRoom.id, true) ?? undefined,
      },
      previousRoomId,
      previousRoomHostId,
      joinedParticipant: this.toParticipant(player, targetRoom),
      joinedPlayer: this.toRemotePlayerState(player),
      systemMessage: sysMsg,
    };
  }

  public leaveCurrentRoom(
    socketId: string,
    nowMs = Date.now(),
  ): {
    leftRoomId: string | null;
    leftPlayerName: string | null;
    newHostId: string | null;
    newHostName: string | null;
    roomDeleted: boolean;
    systemMessage?: MultiplayerChatMessage;
  } {
    const player = this.players.get(socketId);
    if (!player || !player.roomId) {
      return {
        leftRoomId: null,
        leftPlayerName: null,
        newHostId: null,
        newHostName: null,
        roomDeleted: false,
      };
    }

    const roomId = player.roomId;
    const room = this.rooms.get(roomId);
    player.roomId = null;
    player.voiceJoined = false;
    player.voiceMuted = true;
    player.voiceSpeaking = false;

    if (!room) {
      return {
        leftRoomId: roomId,
        leftPlayerName: player.displayName,
        newHostId: null,
        newHostName: null,
        roomDeleted: false,
      };
    }

    room.participantIds = room.participantIds.filter((id) => id !== socketId);

    // Automatic cleanup when empty (unless seeded public commons)
    if (room.participantIds.length === 0) {
      room.hostId = '';
      room.coopTour = {
        active: false,
        paused: false,
        stopIndex: 0,
        startedById: null,
        startedByName: null,
        updatedAtMs: nowMs,
      };
      let roomDeleted = false;
      if (!room.persistent) {
        this.rooms.delete(roomId);
        roomDeleted = true;
      }
      return {
        leftRoomId: roomId,
        leftPlayerName: player.displayName,
        newHostId: null,
        newHostName: null,
        roomDeleted,
      };
    }

    let newHostId: string | null = null;
    let newHostName: string | null = null;
    if (room.hostId === socketId) {
      const nextHost = this.players.get(room.participantIds[0]);
      if (nextHost) {
        room.hostId = nextHost.id;
        newHostId = nextHost.id;
        newHostName = nextHost.displayName;
      }
    }

    const leaveNote = newHostName
      ? `${player.displayName} left the room. ${newHostName} is now the room host.`
      : `${player.displayName} left the room.`;
    const sysMsg = this.appendSystemMessage(room, leaveNote, nowMs);

    return {
      leftRoomId: roomId,
      leftPlayerName: player.displayName,
      newHostId,
      newHostName,
      roomDeleted: false,
      systemMessage: sysMsg,
    };
  }

  public disconnectClient(socketId: string, nowMs = Date.now()) {
    const leaveRes = this.leaveCurrentRoom(socketId, nowMs);
    this.players.delete(socketId);
    return leaveRes;
  }

  public updatePlayerTransform(
    socketId: string,
    payload: unknown,
    nowMs = Date.now(),
  ): { roomId: string; state: RemotePlayerState } | null {
    const player = this.players.get(socketId);
    if (!player || !player.roomId) return null;

    const dtSec = Math.max(0.016, (nowMs - player.transformUpdatedAtMs) / 1000);
    player.transform = sanitizePlayerTransform(payload, player.transform, dtSec);
    player.transformUpdatedAtMs = nowMs;
    player.lastHeartbeatMs = nowMs;

    return {
      roomId: player.roomId,
      state: this.toRemotePlayerState(player),
    };
  }

  public sendChatMessage(
    socketId: string,
    rawText: unknown,
    nowMs = Date.now(),
  ): { ok: boolean; error?: string; roomId?: string; message?: MultiplayerChatMessage } {
    const player = this.players.get(socketId);
    if (!player || !player.roomId) {
      return { ok: false, error: 'Join an exploration room before chatting.' };
    }
    const room = this.rooms.get(player.roomId);
    if (!room) {
      return { ok: false, error: 'Room unavailable.' };
    }

    if (!allowRateLimitedAction(player.chatTimestamps, nowMs, 6000, 5)) {
      return { ok: false, error: 'Please wait a moment before sending another message.' };
    }

    const cleaned = sanitizeChatMessage(rawText);
    if (!cleaned) {
      return { ok: false, error: 'Message cannot be empty.' };
    }

    const message: MultiplayerChatMessage = {
      id: generateId('msg'),
      roomId: room.id,
      senderId: player.id,
      senderName: player.displayName,
      text: cleaned,
      kind: 'chat',
      timestampMs: nowMs,
    };
    room.chatHistory.push(message);
    if (room.chatHistory.length > MAX_CHAT_HISTORY) {
      room.chatHistory.shift();
    }

    return { ok: true, roomId: room.id, message };
  }

  public controlCoopTour(
    socketId: string,
    command: {
      action: 'start' | 'pause' | 'resume' | 'next' | 'prev' | 'set-stop' | 'stop';
      stopIndex?: unknown;
    },
    nowMs = Date.now(),
  ): {
    ok: boolean;
    error?: string;
    roomId?: string;
    coopTour?: CoopTourState;
    systemMessage?: MultiplayerChatMessage;
  } {
    const player = this.players.get(socketId);
    if (!player || !player.roomId) {
      return { ok: false, error: 'Not in an active room.' };
    }
    const room = this.rooms.get(player.roomId);
    if (!room) return { ok: false, error: 'Room unavailable.' };

    // Only the authoritative room host controls cooperative guided tours
    if (room.hostId !== player.id) {
      return { ok: false, error: 'Only the room host can guide the shared tour.' };
    }

    const tour = room.coopTour;
    let noticeText = '';

    switch (command.action) {
      case 'start': {
        const idx = Math.round(clampFiniteNumber(command.stopIndex, 0, TOUR_STOP_COUNT - 1, 0));
        tour.active = true;
        tour.paused = false;
        tour.stopIndex = idx;
        tour.startedById = player.id;
        tour.startedByName = player.displayName;
        tour.updatedAtMs = nowMs;
        noticeText = `${player.displayName} started a cooperative guided tour (Stop ${idx + 1}/${TOUR_STOP_COUNT}).`;
        break;
      }
      case 'pause': {
        if (!tour.active) return { ok: false, error: 'No shared tour is active.' };
        tour.paused = true;
        tour.updatedAtMs = nowMs;
        noticeText = `${player.displayName} paused the shared tour for free exploration.`;
        break;
      }
      case 'resume': {
        if (!tour.active) return { ok: false, error: 'No shared tour is active.' };
        tour.paused = false;
        tour.updatedAtMs = nowMs;
        noticeText = `${player.displayName} resumed the shared tour.`;
        break;
      }
      case 'next': {
        tour.active = true;
        tour.paused = false;
        tour.stopIndex = Math.min(TOUR_STOP_COUNT - 1, tour.stopIndex + 1);
        tour.updatedAtMs = nowMs;
        noticeText = `${player.displayName} advanced the group to Stop ${tour.stopIndex + 1}/${TOUR_STOP_COUNT}.`;
        break;
      }
      case 'prev': {
        tour.active = true;
        tour.paused = false;
        tour.stopIndex = Math.max(0, tour.stopIndex - 1);
        tour.updatedAtMs = nowMs;
        noticeText = `${player.displayName} returned the group to Stop ${tour.stopIndex + 1}/${TOUR_STOP_COUNT}.`;
        break;
      }
      case 'set-stop': {
        const idx = Math.round(clampFiniteNumber(command.stopIndex, 0, TOUR_STOP_COUNT - 1, 0));
        tour.active = true;
        tour.paused = false;
        tour.stopIndex = idx;
        tour.updatedAtMs = nowMs;
        noticeText = `${player.displayName} selected Stop ${idx + 1}/${TOUR_STOP_COUNT} for the group.`;
        break;
      }
      case 'stop': {
        tour.active = false;
        tour.paused = false;
        tour.updatedAtMs = nowMs;
        noticeText = `${player.displayName} concluded the shared guided tour.`;
        break;
      }
      default:
        return { ok: false, error: 'Unsupported tour command.' };
    }

    const systemMessage = noticeText
      ? this.appendSystemMessage(room, noticeText, nowMs)
      : undefined;

    return {
      ok: true,
      roomId: room.id,
      coopTour: { ...tour },
      systemMessage,
    };
  }

  public setRoomVoiceEnabled(
    socketId: string,
    enabled: boolean,
    nowMs = Date.now(),
  ): {
    ok: boolean;
    error?: string;
    roomId?: string;
    voiceEnabled?: boolean;
    systemMessage?: MultiplayerChatMessage;
  } {
    const player = this.players.get(socketId);
    if (!player || !player.roomId) return { ok: false, error: 'Not in a room.' };
    const room = this.rooms.get(player.roomId);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.hostId !== player.id) {
      return { ok: false, error: 'Only the room host can toggle room voice chat.' };
    }

    room.voiceEnabled = Boolean(enabled);
    if (!room.voiceEnabled) {
      for (const pid of room.participantIds) {
        const peer = this.players.get(pid);
        if (peer) {
          peer.voiceJoined = false;
          peer.voiceMuted = true;
          peer.voiceSpeaking = false;
        }
      }
    }

    const msg = this.appendSystemMessage(
      room,
      room.voiceEnabled
        ? `${player.displayName} enabled proximity voice chat for this room.`
        : `${player.displayName} disabled room voice chat.`,
      nowMs,
    );

    return {
      ok: true,
      roomId: room.id,
      voiceEnabled: room.voiceEnabled,
      systemMessage: msg,
    };
  }

  public updateVoiceState(
    socketId: string,
    state: Partial<VoiceStateUpdate>,
  ): { roomId: string; participant: RoomParticipant } | null {
    const player = this.players.get(socketId);
    if (!player || !player.roomId) return null;
    const room = this.rooms.get(player.roomId);
    if (!room) return null;

    if (!room.voiceEnabled) {
      player.voiceJoined = false;
      player.voiceMuted = true;
      player.voiceSpeaking = false;
    } else {
      if (state.voiceJoined !== undefined) player.voiceJoined = Boolean(state.voiceJoined);
      if (state.voiceMuted !== undefined) player.voiceMuted = Boolean(state.voiceMuted);
      if (state.voiceSpeaking !== undefined) {
        player.voiceSpeaking = player.voiceJoined && !player.voiceMuted && Boolean(state.voiceSpeaking);
      }
    }

    return {
      roomId: room.id,
      participant: this.toParticipant(player, room),
    };
  }

  public triggerBell(
    socketId: string,
    bellIdRaw: unknown,
    nowMs = Date.now(),
  ): {
    ok: boolean;
    error?: string;
    roomId?: string;
    event?: BellRingEvent;
    activityMessage?: MultiplayerChatMessage;
  } {
    const player = this.players.get(socketId);
    if (!player || !player.roomId) return { ok: false, error: 'Not in a room.' };
    const room = this.rooms.get(player.roomId);
    if (!room) return { ok: false, error: 'Room unavailable.' };

    const bellId = typeof bellIdRaw === 'string' ? bellIdRaw.trim() : '';
    const bellTitle = VALID_BELL_LABELS[bellId];
    if (!bellTitle) {
      return { ok: false, error: 'Unknown temple bell.' };
    }

    if (!allowRateLimitedAction(player.interactTimestamps, nowMs, 4000, 4)) {
      return { ok: false, error: 'Bell interaction rate limit reached.' };
    }

    const lastBellAt = room.bellCooldowns.get(bellId) ?? 0;
    if (nowMs - lastBellAt < 1100) {
      return { ok: false, error: 'Bell is still resonating.' };
    }
    room.bellCooldowns.set(bellId, nowMs);

    const event: BellRingEvent = {
      roomId: room.id,
      bellId,
      bellTitle,
      actorId: player.id,
      actorName: player.displayName,
      timestampMs: nowMs,
    };

    const activityMessage = this.appendSystemMessage(
      room,
      `${player.displayName} rang the ${bellTitle}.`,
      nowMs,
      'interaction',
    );

    return { ok: true, roomId: room.id, event, activityMessage };
  }

  public announceDiscovery(
    socketId: string,
    payload: { landmarkId?: unknown; landmarkName?: unknown },
    nowMs = Date.now(),
  ): {
    ok: boolean;
    roomId?: string;
    event?: DiscoveryShareEvent;
    activityMessage?: MultiplayerChatMessage;
  } {
    const player = this.players.get(socketId);
    if (!player || !player.roomId) return { ok: false };
    const room = this.rooms.get(player.roomId);
    if (!room) return { ok: false };

    if (!allowRateLimitedAction(player.interactTimestamps, nowMs, 5000, 4)) {
      return { ok: false };
    }

    const landmarkId =
      typeof payload.landmarkId === 'string'
        ? payload.landmarkId.replace(/[^a-z0-9-]/gi, '').slice(0, 48)
        : '';
    const landmarkName = sanitizeRoomName(payload.landmarkName);
    if (!landmarkId) return { ok: false };

    const event: DiscoveryShareEvent = {
      roomId: room.id,
      actorId: player.id,
      actorName: player.displayName,
      landmarkId,
      landmarkName,
      timestampMs: nowMs,
    };

    const activityMessage = this.appendSystemMessage(
      room,
      `${player.displayName} reached ${landmarkName}.`,
      nowMs,
      'discovery',
    );

    return { ok: true, roomId: room.id, event, activityMessage };
  }

  public canRelayVoiceSignal(
    fromId: string,
    targetId: string,
    nowMs = Date.now(),
  ): { ok: boolean; roomId?: string } {
    const fromPlayer = this.players.get(fromId);
    const targetPlayer = this.players.get(targetId);
    if (!fromPlayer || !targetPlayer) return { ok: false };
    if (!fromPlayer.roomId || fromPlayer.roomId !== targetPlayer.roomId) return { ok: false };
    if (fromId === targetId) return { ok: false };

    const room = this.rooms.get(fromPlayer.roomId);
    if (!room || !room.voiceEnabled) return { ok: false };
    if (!allowRateLimitedAction(fromPlayer.signalTimestamps, nowMs, 4000, 80)) {
      return { ok: false };
    }
    return { ok: true, roomId: room.id };
  }

  public pruneStaleClients(maxIdleMs = 60_000, nowMs = Date.now()): string[] {
    const removedIds: string[] = [];
    for (const [id, p] of this.players.entries()) {
      if (nowMs - p.lastHeartbeatMs > maxIdleMs) {
        this.disconnectClient(id, nowMs);
        removedIds.push(id);
      }
    }
    return removedIds;
  }

  private findRoomByCode(code: string): InternalRoomRecord | undefined {
    for (const room of this.rooms.values()) {
      if (room.code === code) return room;
    }
    return undefined;
  }

  private toRemotePlayerState(p: InternalPlayerRecord): RemotePlayerState {
    return {
      id: p.id,
      displayName: p.displayName,
      avatarId: p.avatarId,
      ...p.transform,
      updatedAtMs: p.transformUpdatedAtMs,
    };
  }

  private toParticipant(p: InternalPlayerRecord, room: InternalRoomRecord): RoomParticipant {
    return {
      id: p.id,
      displayName: p.displayName,
      avatarId: p.avatarId,
      isHost: room.hostId === p.id,
      connected: p.connected,
      voiceJoined: p.voiceJoined,
      voiceMuted: p.voiceMuted,
      voiceSpeaking: p.voiceSpeaking,
      joinedAtMs: p.joinedAtMs,
    };
  }

  private appendSystemMessage(
    room: InternalRoomRecord,
    text: string,
    timestampMs: number,
    kind: MultiplayerChatMessage['kind'] = 'system',
  ): MultiplayerChatMessage {
    const msg: MultiplayerChatMessage = {
      id: generateId('sys'),
      roomId: room.id,
      senderId: 'system',
      senderName: 'Sanctuary Guide',
      text,
      kind,
      timestampMs,
    };
    room.chatHistory.push(msg);
    if (room.chatHistory.length > MAX_CHAT_HISTORY) {
      room.chatHistory.shift();
    }
    return msg;
  }
}
