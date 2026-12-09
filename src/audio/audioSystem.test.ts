import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_AUDIO_SETTINGS,
  clampAudioVolume,
  computeBellActivity,
  computeDistanceGain,
  computeFootstepProfile,
  computeWildlifeActivity,
  loadStoredAudioSettings,
  normalizeAudioSettings,
  resetStoredAudioSettings,
  saveAudioSettings,
  shouldSourceBeActive,
} from './audioSettings';
import { PASHUPATI_LANDMARKS } from '../geo/pashupatiData';
import { queryBagmatiRiver } from '../world/terrainMath';

test('audio volume clamping & normalization rejects invalid/out-of-range values', () => {
  assert.equal(clampAudioVolume(-0.4), 0);
  assert.equal(clampAudioVolume(1.9), 1);
  assert.equal(clampAudioVolume(Number.NaN, 0.72), 0.72);

  const normalized = normalizeAudioSettings({
    masterVolume: 2.5,
    riverVolume: -1,
    spatialAudioEnabled: false,
    audioMuted: true,
  });

  assert.equal(normalized.masterVolume, 1);
  assert.equal(normalized.riverVolume, 0);
  assert.equal(normalized.spatialAudioEnabled, false);
  assert.equal(normalized.audioMuted, true);
  assert.equal(normalized.templeBellVolume, DEFAULT_AUDIO_SETTINGS.templeBellVolume);
});

test('audio settings persist to and reset from mocked localStorage', () => {
  const store = new Map<string, string>();
  const prevWindow = (globalThis as { window?: unknown }).window;

  (globalThis as { window: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    },
  };

  try {
    saveAudioSettings({
      ...DEFAULT_AUDIO_SETTINGS,
      masterVolume: 0.42,
      riverVolume: 0.94,
      audioMuted: true,
    });
    const loaded = loadStoredAudioSettings();
    assert.equal(loaded.masterVolume, 0.42);
    assert.equal(loaded.riverVolume, 0.94);
    assert.equal(loaded.audioMuted, true);

    const reset = resetStoredAudioSettings();
    assert.deepEqual(reset, DEFAULT_AUDIO_SETTINGS);
    assert.deepEqual(loadStoredAudioSettings(), DEFAULT_AUDIO_SETTINGS);
  } finally {
    (globalThis as { window?: unknown }).window = prevWindow;
  }
});

test('spatial distance rolloff & hysteresis activation prevent boundary thrashing', () => {
  const near = computeDistanceGain(4, 8, 120, 1.1);
  const mid = computeDistanceGain(32, 8, 120, 1.1);
  const far = computeDistanceGain(125, 8, 120, 1.1);

  assert.equal(near, 1);
  assert.ok(mid > 0.1 && mid < 0.4);
  assert.equal(far, 0);

  // Hysteresis keeps already-active source running slightly past maxDistance
  assert.equal(shouldSourceBeActive(118, 120, false, 8), true);
  assert.equal(shouldSourceBeActive(124, 120, false, 8), false);
  assert.equal(shouldSourceBeActive(124, 120, true, 8), true);
  assert.equal(shouldSourceBeActive(131, 120, true, 8), false);
});

test('Bagmati River proximity gain is significantly stronger at Aryaghat than Goraknath hilltop', () => {
  const aryaghat = PASHUPATI_LANDMARKS.find((l) => l.id === 'aryaghat')!;
  const goraknath = PASHUPATI_LANDMARKS.find((l) => l.id === 'goraknath')!;

  const qAryaghat = queryBagmatiRiver(aryaghat.spawnX, aryaghat.spawnZ);
  const qGoraknath = queryBagmatiRiver(goraknath.spawnX, goraknath.spawnZ);

  const gAryaghat = computeDistanceGain(qAryaghat.dist, 9, 175, 1.05);
  const gGoraknath = computeDistanceGain(qGoraknath.dist, 9, 175, 1.05);

  assert.ok(gAryaghat > 0.45, `Expected strong Aryaghat river gain, got ${gAryaghat}`);
  assert.ok(gGoraknath < 0.1, `Expected weak hilltop river gain, got ${gGoraknath}`);
});

test('wildlife and bell controllers shift realistically across Kathmandu hours & rain', () => {
  const morningDry = computeWildlifeActivity(
    { hours: 6.7, daylightFactor: 0.72, nightFactor: 0.08 },
    { rainRate: 0, cloudDarkness: 0.1 },
  );
  const nightDry = computeWildlifeActivity(
    { hours: 22.5, daylightFactor: 0, nightFactor: 1 },
    { rainRate: 0, cloudDarkness: 0.1 },
  );
  const morningStorm = computeWildlifeActivity(
    { hours: 6.7, daylightFactor: 0.72, nightFactor: 0.08 },
    { rainRate: 0.9, cloudDarkness: 0.85 },
  );

  assert.ok(morningDry.birdActivity > 0.75);
  assert.equal(nightDry.birdActivity, 0);
  assert.ok(nightDry.cricketActivity > 0.8);
  assert.ok(morningStorm.birdActivity < 0.05);

  const aartiBell = computeBellActivity(18.7, 0);
  const nightBell = computeBellActivity(1.5, 0);
  assert.ok(aartiBell > 0.9);
  assert.ok(nightBell < 0.1);
});

test('footstep acoustics strictly gate idle/airborne states and adapt to gait, surface, & rain wetness', () => {
  assert.equal(computeFootstepProfile('stone', 'idle', true, 0, 0), null);
  assert.equal(computeFootstepProfile('stone', 'walk', false, 3.8, 0), null);
  assert.equal(computeFootstepProfile('stone', 'walk', true, 0.1, 0), null);
  assert.equal(computeFootstepProfile('wood', 'sit', true, 0, 0), null);

  const dryCrouchGrass = computeFootstepProfile('grass', 'crouch', true, 1.6, 0.1)!;
  const dryWalkStone = computeFootstepProfile('stone', 'walk', true, 3.4, 0.1)!;
  const wetSprintStone = computeFootstepProfile('stone', 'sprint', true, 7.6, 0.85)!;
  const wetWalkWood = computeFootstepProfile('wood', 'walk', true, 3.2, 0.85)!;

  assert.ok(dryWalkStone.gain > dryCrouchGrass.gain);
  assert.ok(wetSprintStone.gain > dryWalkStone.gain);
  assert.equal(dryWalkStone.wetSplashGain, 0);
  assert.ok(wetSprintStone.wetSplashGain > 0.3);
  assert.equal(wetWalkWood.wetSplashGain, 0);
});
