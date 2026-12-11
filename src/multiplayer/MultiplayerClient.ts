import { io, type Socket } from 'socket.io-client';
import {
  PLAYER_SYNC_INTERVAL_MS,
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
} from './mpTypes';

export type MultiplayerConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'offline';

export interface MultiplayerClientHandlers {
  onStatusChange?: (status: MultiplayerConnectionStatus, reason?: string) => void;
  onWelcome?: (payload: {
    playerId: string;
    displayName: string;
    avatarId: AvatarPresetId;
    rooms: PublicRoomSummary[];
  }) => void;
  onRoomsList?: (rooms: PublicRoomSummary[]) => void;
  onRoomRoster?: (payload: {
    roomId: string;
    hostId: string;
    voiceEnabled: boolean;
    participants: RoomParticipant[];
    coopTour: CoopTourState;
  }) => void;
  onPlayerJoined?: (payload: {
    player: RemotePlayerState;
    participant?: RoomParticipant;
  }) => void;
  onPlayerLeft?: (payload: { playerId: string; displayName?: string | null }) => void;
  onPlayerState?: (state: RemotePlayerState) => void;
  onChatHistory?: (messages: MultiplayerChatMessage[]) => void;
  onChatMessage?: (message: MultiplayerChatMessage) => void;
  onCoopTourState?: (coopTour: CoopTourState) => void;
  onVoiceParticipant?: (participant: RoomParticipant) => void;
  onBellRang?: (event: BellRingEvent) => void;
  onPeerDiscovery?: (event: DiscoveryShareEvent) => void;
  onLatencyUpdate?: (latencyMs: number) => void;
  onWebRtcOffer?: (payload: { fromId: string; sdp: RTCSessionDescriptionInit }) => void;
  onWebRtcAnswer?: (payload: { fromId: string; sdp: RTCSessionDescriptionInit }) => void;
  onWebRtcIce?: (payload: { fromId: string; candidate: RTCIceCandidateInit }) => void;
}

export class MultiplayerClient {
  private socket: Socket | null = null;
  private readonly handlers: MultiplayerClientHandlers;
  private status: MultiplayerConnectionStatus = 'disconnected';
  private playerId: string | null = null;
  private pingTimer: number | null = null;

  private lastEmitMs = 0;
  private lastSent: PlayerTransformPayload | null = null;

  constructor(handlers: MultiplayerClientHandlers) {
    this.handlers = handlers;
  }

  public getStatus(): MultiplayerConnectionStatus {
    return this.status;
  }

  public getPlayerId(): string | null {
    return this.playerId;
  }

  private setStatus(next: MultiplayerConnectionStatus, reason?: string): void {
    this.status = next;
    this.handlers.onStatusChange?.(next, reason);
  }

  public connect(displayName: string, avatarId: AvatarPresetId): void {
    if (this.socket) {
      if (!this.socket.connected) {
        this.socket.auth = { displayName, avatarId };
        this.setStatus('connecting');
        this.socket.connect();
      }
      return;
    }

    this.setStatus('connecting');
    const socket = io({
      path: '/socket.io',
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1200,
      reconnectionDelayMax: 6000,
      timeout: 6000,
      transports: ['websocket', 'polling'],
      auth: { displayName, avatarId },
    });
    this.socket = socket;

    socket.on('connect', () => {
      this.playerId = socket.id ?? null;
      this.setStatus('connected');
      this.startPingLoop();
    });

    socket.on('disconnect', (reason) => {
      this.stopPingLoop();
      if (reason === 'io client disconnect') {
        this.setStatus('disconnected');
      } else {
        this.setStatus('reconnecting', 'Connection interrupted, reconnecting...');
      }
    });

    socket.io.on('reconnect_attempt', () => {
      this.setStatus('reconnecting', 'Reconnecting to exploration server...');
    });

    socket.io.on('reconnect_failed', () => {
      this.setStatus('offline', 'Multiplayer server unreachable. Single-player mode active.');
    });

    socket.on('connect_error', () => {
      if (this.status !== 'connected') {
        this.setStatus('offline', 'Multiplayer server unavailable — single-player remains active.');
      }
    });

    socket.on('mp:welcome', (payload) => {
      this.playerId = payload.playerId;
      this.handlers.onWelcome?.(payload);
    });

    socket.on('mp:rooms-list', (rooms: PublicRoomSummary[]) => {
      this.handlers.onRoomsList?.(rooms);
    });

    socket.on('mp:room-roster', (payload) => {
      this.handlers.onRoomRoster?.(payload);
    });

    socket.on('mp:player-joined', (payload) => {
      this.handlers.onPlayerJoined?.(payload);
    });

    socket.on('mp:player-left', (payload) => {
      this.handlers.onPlayerLeft?.(payload);
    });

    socket.on('mp:player-state', (state: RemotePlayerState) => {
      this.handlers.onPlayerState?.(state);
    });

    socket.on('mp:chat-history', (messages: MultiplayerChatMessage[]) => {
      this.handlers.onChatHistory?.(messages);
    });

    socket.on('mp:chat-message', (message: MultiplayerChatMessage) => {
      this.handlers.onChatMessage?.(message);
    });

    socket.on('mp:coop-tour-state', (coopTour: CoopTourState) => {
      this.handlers.onCoopTourState?.(coopTour);
    });

    socket.on('mp:voice-participant', (participant: RoomParticipant) => {
      this.handlers.onVoiceParticipant?.(participant);
    });

    socket.on('mp:bell-rang', (event: BellRingEvent) => {
      this.handlers.onBellRang?.(event);
    });

    socket.on('mp:peer-discovery', (event: DiscoveryShareEvent) => {
      this.handlers.onPeerDiscovery?.(event);
    });

    socket.on('mp:webrtc-offer', (payload) => {
      this.handlers.onWebRtcOffer?.(payload);
    });

    socket.on('mp:webrtc-answer', (payload) => {
      this.handlers.onWebRtcAnswer?.(payload);
    });

    socket.on('mp:webrtc-ice', (payload) => {
      this.handlers.onWebRtcIce?.(payload);
    });
  }

  private startPingLoop(): void {
    this.stopPingLoop();
    const measure = () => {
      if (!this.socket?.connected) return;
      const sent = performance.now();
      this.socket.emit('mp:ping', Date.now(), () => {
        const rtt = Math.max(1, Math.round(performance.now() - sent));
        this.handlers.onLatencyUpdate?.(rtt);
      });
    };
    measure();
    this.pingTimer = window.setInterval(measure, 3500);
  }

  private stopPingLoop(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  public refreshRooms(): Promise<PublicRoomSummary[]> {
    return new Promise((resolve) => {
      if (!this.socket?.connected) {
        resolve([]);
        return;
      }
      this.socket.emit('mp:list-rooms', (rooms: PublicRoomSummary[]) => {
        resolve(Array.isArray(rooms) ? rooms : []);
      });
    });
  }

  public updateIdentity(
    displayName: string,
    avatarId: AvatarPresetId,
  ): Promise<{ ok: boolean; displayName?: string; avatarId?: AvatarPresetId }> {
    return new Promise((resolve) => {
      if (!this.socket?.connected) {
        resolve({ ok: false });
        return;
      }
      this.socket.emit('mp:update-identity', { displayName, avatarId }, (res: { ok: boolean }) => {
        resolve(res ?? { ok: false });
      });
    });
  }

  public createRoom(params: {
    name: string;
    visibility: RoomVisibility;
    maxCapacity: number;
    voiceEnabled: boolean;
    initialTransform?: PlayerTransformPayload;
  }): Promise<RoomActionAck> {
    return new Promise((resolve) => {
      if (!this.socket?.connected) {
        resolve({ ok: false, error: 'Not connected to multiplayer server.' });
        return;
      }
      this.socket.emit('mp:create-room', params, (ack: RoomActionAck) => {
        resolve(ack ?? { ok: false, error: 'Failed to create room.' });
      });
    });
  }

  public joinRoom(params: {
    roomId?: string;
    code?: string;
    initialTransform?: PlayerTransformPayload;
  }): Promise<RoomActionAck> {
    return new Promise((resolve) => {
      if (!this.socket?.connected) {
        resolve({ ok: false, error: 'Not connected to multiplayer server.' });
        return;
      }
      this.socket.emit('mp:join-room', params, (ack: RoomActionAck) => {
        resolve(ack ?? { ok: false, error: 'Failed to join room.' });
      });
    });
  }

  public leaveRoom(): Promise<void> {
    return new Promise((resolve) => {
      if (!this.socket?.connected) {
        resolve();
        return;
      }
      this.socket.emit('mp:leave-room', () => resolve());
    });
  }

  public maybeEmitPlayerTransform(next: PlayerTransformPayload, force = false): void {
    if (!this.socket?.connected) return;
    const now = performance.now();
    if (!force && now - this.lastEmitMs < PLAYER_SYNC_INTERVAL_MS) return;

    const prev = this.lastSent;
    const changed =
      force ||
      !prev ||
      now - this.lastEmitMs > 1100 ||
      Math.hypot(next.x - prev.x, next.z - prev.z) > 0.03 ||
      Math.abs(next.y - prev.y) > 0.03 ||
      Math.abs(next.yaw - prev.yaw) > 0.025 ||
      next.gait !== prev.gait;

    if (!changed) return;

    this.lastEmitMs = now;
    this.lastSent = { ...next };
    this.socket.emit('mp:player-update', next);
  }

  public sendChat(text: string): Promise<{ ok: boolean; error?: string }> {
    return new Promise((resolve) => {
      if (!this.socket?.connected) {
        resolve({ ok: false, error: 'Offline — reconnect to send chat.' });
        return;
      }
      this.socket.emit('mp:chat-send', { text }, (res: { ok: boolean; error?: string }) => {
        resolve(res ?? { ok: false });
      });
    });
  }

  public controlCoopTour(
    action: 'start' | 'pause' | 'resume' | 'next' | 'prev' | 'set-stop' | 'stop',
    stopIndex?: number,
  ): Promise<{ ok: boolean; error?: string }> {
    return new Promise((resolve) => {
      if (!this.socket?.connected) {
        resolve({ ok: false, error: 'Offline.' });
        return;
      }
      this.socket.emit(
        'mp:coop-tour',
        { action, stopIndex },
        (res: { ok: boolean; error?: string }) => resolve(res ?? { ok: false }),
      );
    });
  }

  public toggleRoomVoice(enabled: boolean): Promise<{ ok: boolean; error?: string }> {
    return new Promise((resolve) => {
      if (!this.socket?.connected) {
        resolve({ ok: false, error: 'Offline.' });
        return;
      }
      this.socket.emit(
        'mp:room-voice-toggle',
        { enabled },
        (res: { ok: boolean; error?: string }) => resolve(res ?? { ok: false }),
      );
    });
  }

  public emitVoiceState(state: {
    voiceJoined: boolean;
    voiceMuted: boolean;
    voiceSpeaking: boolean;
  }): void {
    this.socket?.emit('mp:voice-state', state);
  }

  public emitWebRtcOffer(targetId: string, sdp: RTCSessionDescriptionInit): void {
    this.socket?.emit('mp:webrtc-offer', { targetId, sdp });
  }

  public emitWebRtcAnswer(targetId: string, sdp: RTCSessionDescriptionInit): void {
    this.socket?.emit('mp:webrtc-answer', { targetId, sdp });
  }

  public emitWebRtcIce(targetId: string, candidate: RTCIceCandidateInit): void {
    this.socket?.emit('mp:webrtc-ice', { targetId, candidate });
  }

  public emitBellRing(bellId: string): void {
    if (!this.socket?.connected) return;
    this.socket.emit('mp:bell-ring', { bellId });
  }

  public emitLandmarkDiscovery(landmarkId: string, landmarkName: string): void {
    if (!this.socket?.connected) return;
    this.socket.emit('mp:discovery', { landmarkId, landmarkName });
  }

  public disconnect(): void {
    this.stopPingLoop();
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
    this.playerId = null;
    this.lastSent = null;
    this.setStatus('disconnected');
  }
}

export type { RoomStateSnapshot };
