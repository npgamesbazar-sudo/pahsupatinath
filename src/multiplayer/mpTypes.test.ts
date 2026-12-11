import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeProximityVoiceGain,
  normalizeRoomCode,
  sanitizeAvatarId,
  sanitizeChatMessage,
  sanitizeDisplayName,
  sanitizePlayerTransform,
  shortestAngleDelta,
} from './mpTypes.ts';

test('sanitizes XSS/HTML and control characters in names and chat', () => {
  assert.equal(sanitizeDisplayName('<script>alert(1)</script>Aarav  '), 'alert(1)Aarav');
  assert.equal(sanitizeDisplayName('  '), 'Guest Pilgrim');
  assert.equal(sanitizeChatMessage('<b>Namaste</b>\x00 from Pashupati!'), 'Namaste from Pashupati!');
  assert.equal(sanitizeAvatarId('invalid-avatar'), 'heritage-explorer');
  assert.equal(sanitizeAvatarId('daura-topi'), 'daura-topi');
  assert.equal(normalizeRoomCode(' ab-12_cd '), 'AB12CD');
});

test('computes proximity voice gain with smooth quadratic falloff', () => {
  assert.equal(computeProximityVoiceGain(0), 1);
  assert.equal(computeProximityVoiceGain(3), 1);
  assert.equal(computeProximityVoiceGain(28), 0);
  assert.equal(computeProximityVoiceGain(45), 0);
  const mid = computeProximityVoiceGain(15.5);
  assert.ok(mid > 0.2 && mid < 0.35, `expected mid-range gain ~0.25, got ${mid}`);
});

test('shortestAngleDelta wraps correctly across PI/-PI boundary', () => {
  const diff = shortestAngleDelta(Math.PI - 0.1, -Math.PI + 0.1);
  assert.ok(Math.abs(diff - 0.2) < 1e-6);
  const diffNeg = shortestAngleDelta(-Math.PI + 0.1, Math.PI - 0.1);
  assert.ok(Math.abs(diffNeg + 0.2) < 1e-6);
});

test('sanitizePlayerTransform clamps world bounds and throttles excessive micro-step speed hacks', () => {
  const clamped = sanitizePlayerTransform({ x: 9999, y: 500, z: -9999, yaw: 0, gait: 'invalid' });
  assert.equal(clamped.x, 534);
  assert.equal(clamped.y, 95);
  assert.equal(clamped.z, -304);
  assert.equal(clamped.gait, 'idle');

  const prev = { x: 0, y: 0.2, z: 0, yaw: 0, vx: 0, vz: 0, speed: 0, gait: 'run' as const };
  const sped = sanitizePlayerTransform({ x: 18, y: 0.2, z: 0, yaw: 0, gait: 'sprint' }, prev, 0.1);
  assert.ok(sped.x < 10, `expected speed-hacked step to be clamped, got ${sped.x}`);
});
