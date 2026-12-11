import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_PUBLIC_ROOM_ID,
  MAX_ROOM_CAPACITY,
  computeProximityVoiceGain,
  sanitizeChatMessage,
  sanitizeDisplayName,
  sanitizePlayerTransform,
  shortestAngleDelta,
} from '../multiplayer/mpTypes.ts';
import { MultiplayerWorldService } from './MultiplayerWorldService.ts';

test('sanitizes display names, chat XSS payloads, and invalid characters', () => {
  assert.equal(sanitizeDisplayName('<script>alert(1)</script>Aarav'), 'alert(1)Aarav');
  assert.equal(sanitizeDisplayName('  '), 'Guest Pilgrim');
  assert.equal(sanitizeChatMessage('<b>Namaste</b> from Aryaghat!\u0007'), 'Namaste from Aryaghat!');
  assert.equal(sanitizeChatMessage('   '), '');
});

test('computes natural proximity voice gain attenuation and shortest angle delta', () => {
  assert.equal(computeProximityVoiceGain(0), 1);
  assert.equal(computeProximityVoiceGain(2.9), 1);
  assert.equal(computeProximityVoiceGain(28), 0);
  assert.equal(computeProximityVoiceGain(40), 0);
  const mid = computeProximityVoiceGain(15.5);
  assert.ok(mid > 0.1 && mid < 0.5);

  const delta = shortestAngleDelta(Math.PI - 0.1, -Math.PI + 0.1);
  assert.ok(Math.abs(delta - 0.2) < 1e-6);
});

test('enforces private room invite codes, capacity, host transfer, and empty cleanup', () => {
  const svc = new MultiplayerWorldService(1000);
  svc.registerClient('s1', { displayName: 'Aarav', avatarId: 'daura-topi' }, 1000);
  svc.registerClient('s2', { displayName: 'Sita', avatarId: 'pilgrim-sari' }, 1000);

  const created = svc.createRoom('s1', {
    name: 'Morning Heritage Walk',
    visibility: 'private',
    maxCapacity: 2,
  });
  assert.equal(created.ack.ok, true);
  assert.ok(created.ack.room?.code);
  const roomId = created.ack.room!.id;
  const code = created.ack.room!.code!;

  // Private room is hidden from public listing
  const publicRooms = svc.getPublicRoomSummaries();
  assert.equal(publicRooms.some((r) => r.id === roomId), false);
  assert.equal(publicRooms.some((r) => r.id === DEFAULT_PUBLIC_ROOM_ID), true);

  // Joining private room without code or wrong code fails
  const wrongJoin = svc.joinRoom('s2', { roomId, code: 'WRONG1' }, 1100);
  assert.equal(wrongJoin.ack.ok, false);

  // Valid code succeeds
  const validJoin = svc.joinRoom('s2', { code }, 1200);
  assert.equal(validJoin.ack.ok, true);
  assert.equal(validJoin.ack.room?.participants.length, 2);

  // Capacity check rejects 3rd user
  svc.registerClient('s3', { displayName: 'Bikram' }, 1250);
  const capFail = svc.joinRoom('s3', { code }, 1260);
  assert.equal(capFail.ack.ok, false);
  assert.ok(MAX_ROOM_CAPACITY >= 2);

  // Host leave transfers host to Sita
  const leave1 = svc.leaveCurrentRoom('s1', 1300);
  assert.equal(leave1.leftRoomId, roomId);
  assert.equal(leave1.newHostId, 's2');
  assert.equal(leave1.roomDeleted, false);

  // Last player leave deletes non-persistent room
  const leave2 = svc.leaveCurrentRoom('s2', 1400);
  assert.equal(leave2.roomDeleted, true);
  assert.equal(svc.getRoomSnapshot(roomId), null);
});

test('enforces host-only cooperative tour control, bell cooldowns, and chat rate limit', () => {
  const svc = new MultiplayerWorldService(1000);
  svc.registerClient('host', { displayName: 'Guide' }, 1000);
  svc.registerClient('guest', { displayName: 'Visitor' }, 1000);

  const created = svc.createRoom('host', { name: 'Commons', visibility: 'public' }, 1000);
  const roomId = created.ack.room!.id;
  svc.joinRoom('guest', { roomId }, 1050);

  // Guest cannot control shared tour
  const guestTourFail = svc.controlCoopTour('guest', { action: 'start', stopIndex: 1 }, 1100);
  assert.equal(guestTourFail.ok, false);

  // Host can start and advance shared tour
  const hostTourStart = svc.controlCoopTour('host', { action: 'start', stopIndex: 2 }, 1150);
  assert.equal(hostTourStart.ok, true);
  assert.equal(hostTourStart.coopTour?.active, true);
  assert.equal(hostTourStart.coopTour?.stopIndex, 2);

  // Temple bell validation & cooldown
  const badBell = svc.triggerBell('guest', 'nonexistent-bell', 1200);
  assert.equal(badBell.ok, false);
  const bell1 = svc.triggerBell('guest', 'courtyard-north-bell', 1200);
  assert.equal(bell1.ok, true);
  const bellCooldown = svc.triggerBell('host', 'courtyard-north-bell', 1500);
  assert.equal(bellCooldown.ok, false);

  // Chat rate limit blocks bursts > 5 messages in 6s
  for (let i = 0; i < 5; i++) {
    const r = svc.sendChatMessage('guest', `Message ${i}`, 2000 + i * 100);
    assert.equal(r.ok, true);
  }
  const blockedChat = svc.sendChatMessage('guest', 'Too fast', 2600);
  assert.equal(blockedChat.ok, false);

  // WebRTC signaling allowed only between peers in same room with voice enabled
  assert.equal(svc.canRelayVoiceSignal('host', 'guest', 2700).ok, true);
  assert.equal(svc.canRelayVoiceSignal('host', 'host', 2700).ok, false);
  svc.setRoomVoiceEnabled('host', false, 2800);
  assert.equal(svc.canRelayVoiceSignal('host', 'guest', 2900).ok, false);
});

test('clamps out-of-bounds coordinates and limits continuous speed exploits', () => {
  const clamped = sanitizePlayerTransform({ x: 9999, y: -500, z: -9999, yaw: 1.2, speed: 5, gait: 'walk' });
  assert.equal(clamped.x, 534);
  assert.equal(clamped.y, -8);
  assert.equal(clamped.z, -304);

  const prev = sanitizePlayerTransform({ x: 0, y: 0.2, z: 0, yaw: 0, speed: 5, gait: 'run' });
  const sped = sanitizePlayerTransform({ x: 18, y: 0.2, z: 0, yaw: 0, speed: 5, gait: 'run' }, prev, 0.1);
  assert.ok(sped.x < 6);
});
