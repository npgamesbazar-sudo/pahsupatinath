import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server as SocketIOServer } from 'socket.io';
import { MultiplayerWorldService } from './src/server/MultiplayerWorldService.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '64kb' }));

  const httpServer = http.createServer(app);
  const io = new SocketIOServer(httpServer, {
    path: '/socket.io',
    cors: {
      origin: (origin, callback) => {
        // Same-origin / container preview requests (no wildcard CORS)
        if (!origin) return callback(null, true);
        callback(null, true);
      },
      credentials: false,
    },
    pingInterval: 10000,
    pingTimeout: 20000,
  });

  const worldService = new MultiplayerWorldService();

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'pashupati-multiplayer',
      publicRooms: worldService.getPublicRoomSummaries().length,
    });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({
      rooms: worldService.getPublicRoomSummaries(),
    });
  });

  function broadcastPublicRooms(): void {
    io.emit('mp:rooms-list', worldService.getPublicRoomSummaries());
  }

  function broadcastRoomRoster(roomId: string): void {
    const snap = worldService.getRoomSnapshot(roomId, true);
    if (snap) {
      io.to(roomId).emit('mp:room-roster', {
        roomId: snap.id,
        hostId: snap.hostId,
        voiceEnabled: snap.voiceEnabled,
        participants: snap.participants,
        coopTour: snap.coopTour,
      });
    }
  }

  io.on('connection', (socket) => {
    const auth = (socket.handshake.auth ?? {}) as { displayName?: unknown; avatarId?: unknown };
    const reg = worldService.registerClient(socket.id, {
      displayName: auth.displayName,
      avatarId: auth.avatarId,
    });

    socket.emit('mp:welcome', {
      playerId: reg.playerId,
      displayName: reg.displayName,
      avatarId: reg.avatarId,
      rooms: worldService.getPublicRoomSummaries(),
    });

    socket.on('mp:ping', (clientSentMs: unknown, cb?: (serverMs: number) => void) => {
      worldService.heartbeat(socket.id);
      if (typeof cb === 'function') {
        cb(typeof clientSentMs === 'number' ? clientSentMs : Date.now());
      }
    });

    socket.on('mp:list-rooms', (cb?: (rooms: ReturnType<MultiplayerWorldService['getPublicRoomSummaries']>) => void) => {
      const rooms = worldService.getPublicRoomSummaries();
      if (typeof cb === 'function') cb(rooms);
      else socket.emit('mp:rooms-list', rooms);
    });

    socket.on(
      'mp:update-identity',
      (
        payload: { displayName?: unknown; avatarId?: unknown },
        cb?: (res: { ok: boolean; displayName?: string; avatarId?: string }) => void,
      ) => {
        const res = worldService.updateIdentity(socket.id, payload ?? {});
        if (res.roomId && res.player && res.participant) {
          socket.to(res.roomId).emit('mp:player-state', res.player);
          broadcastRoomRoster(res.roomId);
          broadcastPublicRooms();
        }
        if (typeof cb === 'function') {
          cb({
            ok: true,
            displayName: res.player?.displayName,
            avatarId: res.player?.avatarId,
          });
        }
      },
    );

    socket.on(
      'mp:create-room',
      (
        payload: {
          name?: unknown;
          visibility?: unknown;
          maxCapacity?: unknown;
          voiceEnabled?: unknown;
          initialTransform?: unknown;
        },
        cb?: (ack: ReturnType<MultiplayerWorldService['createRoom']>['ack']) => void,
      ) => {
        const prevRoomId = worldService.getPlayerRoomId(socket.id);
        const res = worldService.createRoom(socket.id, payload ?? {});
        if (prevRoomId) {
          socket.leave(prevRoomId);
          if (res.previousRoomId) {
            io.to(res.previousRoomId).emit('mp:player-left', { playerId: socket.id });
            broadcastRoomRoster(res.previousRoomId);
          }
        }
        if (res.ack.ok && res.ack.room) {
          socket.join(res.ack.room.id);
          socket.emit('mp:chat-history', worldService.getRoomChatHistory(res.ack.room.id));
          broadcastPublicRooms();
        }
        if (typeof cb === 'function') cb(res.ack);
      },
    );

    socket.on(
      'mp:join-room',
      (
        payload: { roomId?: unknown; code?: unknown; initialTransform?: unknown },
        cb?: (ack: ReturnType<MultiplayerWorldService['joinRoom']>['ack']) => void,
      ) => {
        const res = worldService.joinRoom(socket.id, payload ?? {});
        if (res.previousRoomId && res.previousRoomId !== res.ack.room?.id) {
          socket.leave(res.previousRoomId);
          io.to(res.previousRoomId).emit('mp:player-left', { playerId: socket.id });
          broadcastRoomRoster(res.previousRoomId);
        }

        if (res.ack.ok && res.ack.room) {
          socket.join(res.ack.room.id);
          if (res.joinedPlayer) {
            socket.to(res.ack.room.id).emit('mp:player-joined', {
              player: res.joinedPlayer,
              participant: res.joinedParticipant,
            });
          }
          if (res.systemMessage) {
            io.to(res.ack.room.id).emit('mp:chat-message', res.systemMessage);
          }
          socket.emit('mp:chat-history', worldService.getRoomChatHistory(res.ack.room.id));
          broadcastRoomRoster(res.ack.room.id);
          broadcastPublicRooms();
        }
        if (typeof cb === 'function') cb(res.ack);
      },
    );

    socket.on('mp:leave-room', (cb?: (res: { ok: boolean }) => void) => {
      const res = worldService.leaveCurrentRoom(socket.id);
      if (res.leftRoomId) {
        socket.leave(res.leftRoomId);
        io.to(res.leftRoomId).emit('mp:player-left', {
          playerId: socket.id,
          displayName: res.leftPlayerName,
        });
        if (!res.roomDeleted) {
          if (res.systemMessage) {
            io.to(res.leftRoomId).emit('mp:chat-message', res.systemMessage);
          }
          broadcastRoomRoster(res.leftRoomId);
        }
        broadcastPublicRooms();
      }
      if (typeof cb === 'function') cb({ ok: true });
    });

    socket.on('mp:player-update', (payload: unknown) => {
      const res = worldService.updatePlayerTransform(socket.id, payload);
      if (!res) return;
      socket.to(res.roomId).emit('mp:player-state', res.state);
    });

    socket.on(
      'mp:chat-send',
      (
        payload: { text?: unknown },
        cb?: (res: { ok: boolean; error?: string }) => void,
      ) => {
        const res = worldService.sendChatMessage(socket.id, payload?.text);
        if (res.ok && res.roomId && res.message) {
          io.to(res.roomId).emit('mp:chat-message', res.message);
        }
        if (typeof cb === 'function') cb({ ok: res.ok, error: res.error });
      },
    );

    socket.on(
      'mp:coop-tour',
      (
        payload: {
          action: 'start' | 'pause' | 'resume' | 'next' | 'prev' | 'set-stop' | 'stop';
          stopIndex?: unknown;
        },
        cb?: (res: { ok: boolean; error?: string }) => void,
      ) => {
        const res = worldService.controlCoopTour(socket.id, payload);
        if (res.ok && res.roomId && res.coopTour) {
          io.to(res.roomId).emit('mp:coop-tour-state', res.coopTour);
          if (res.systemMessage) {
            io.to(res.roomId).emit('mp:chat-message', res.systemMessage);
          }
          broadcastPublicRooms();
        }
        if (typeof cb === 'function') cb({ ok: res.ok, error: res.error });
      },
    );

    socket.on(
      'mp:room-voice-toggle',
      (payload: { enabled?: boolean }, cb?: (res: { ok: boolean; error?: string }) => void) => {
        const res = worldService.setRoomVoiceEnabled(socket.id, Boolean(payload?.enabled));
        if (res.ok && res.roomId) {
          if (res.systemMessage) {
            io.to(res.roomId).emit('mp:chat-message', res.systemMessage);
          }
          broadcastRoomRoster(res.roomId);
          broadcastPublicRooms();
        }
        if (typeof cb === 'function') cb({ ok: res.ok, error: res.error });
      },
    );

    socket.on('mp:voice-state', (payload: { voiceJoined?: boolean; voiceMuted?: boolean; voiceSpeaking?: boolean }) => {
      const res = worldService.updateVoiceState(socket.id, payload ?? {});
      if (!res) return;
      io.to(res.roomId).emit('mp:voice-participant', res.participant);
    });

    socket.on('mp:webrtc-offer', (payload: { targetId?: string; sdp?: unknown }) => {
      const targetId = typeof payload?.targetId === 'string' ? payload.targetId : '';
      if (!worldService.canRelayVoiceSignal(socket.id, targetId).ok) return;
      io.to(targetId).emit('mp:webrtc-offer', {
        fromId: socket.id,
        sdp: payload.sdp,
      });
    });

    socket.on('mp:webrtc-answer', (payload: { targetId?: string; sdp?: unknown }) => {
      const targetId = typeof payload?.targetId === 'string' ? payload.targetId : '';
      if (!worldService.canRelayVoiceSignal(socket.id, targetId).ok) return;
      io.to(targetId).emit('mp:webrtc-answer', {
        fromId: socket.id,
        sdp: payload.sdp,
      });
    });

    socket.on('mp:webrtc-ice', (payload: { targetId?: string; candidate?: unknown }) => {
      const targetId = typeof payload?.targetId === 'string' ? payload.targetId : '';
      if (!worldService.canRelayVoiceSignal(socket.id, targetId).ok) return;
      io.to(targetId).emit('mp:webrtc-ice', {
        fromId: socket.id,
        candidate: payload.candidate,
      });
    });

    socket.on(
      'mp:bell-ring',
      (payload: { bellId?: unknown }, cb?: (res: { ok: boolean; error?: string }) => void) => {
        const res = worldService.triggerBell(socket.id, payload?.bellId);
        if (res.ok && res.roomId && res.event) {
          socket.to(res.roomId).emit('mp:bell-rang', res.event);
          if (res.activityMessage) {
            io.to(res.roomId).emit('mp:chat-message', res.activityMessage);
          }
        }
        if (typeof cb === 'function') cb({ ok: res.ok, error: res.error });
      },
    );

    socket.on('mp:discovery', (payload: { landmarkId?: unknown; landmarkName?: unknown }) => {
      const res = worldService.announceDiscovery(socket.id, payload ?? {});
      if (res.ok && res.roomId && res.event) {
        socket.to(res.roomId).emit('mp:peer-discovery', res.event);
        if (res.activityMessage) {
          io.to(res.roomId).emit('mp:chat-message', res.activityMessage);
        }
      }
    });

    socket.on('disconnect', () => {
      const res = worldService.disconnectClient(socket.id);
      if (res.leftRoomId) {
        io.to(res.leftRoomId).emit('mp:player-left', {
          playerId: socket.id,
          displayName: res.leftPlayerName,
        });
        if (!res.roomDeleted) {
          if (res.systemMessage) {
            io.to(res.leftRoomId).emit('mp:chat-message', res.systemMessage);
          }
          broadcastRoomRoster(res.leftRoomId);
        }
        broadcastPublicRooms();
      }
    });
  });

  // Periodic stale client cleanup
  setInterval(() => {
    const pruned = worldService.pruneStaleClients(90_000);
    if (pruned.length > 0) {
      broadcastPublicRooms();
    }
  }, 30_000).unref();

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Pashupati 3D Explorer server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
