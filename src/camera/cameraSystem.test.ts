import assert from 'node:assert/strict';
import test from 'node:test';
import { PASHUPATI_BOUNDS } from '../geo/pashupatiData';
import { buildWorldColliders, groundHeightAt, PAGODA_CENTER } from '../world/terrainMath';
import { resolveFreeCameraCollision } from './AdvancedCameraController';
import {
  CINEMATIC_PATHS,
  CINEMATIC_PRESETS,
  evaluateCinematicPath,
} from './CameraPresets';
import {
  clampOpticalSettings,
  computeCaptureDimensions,
  fStopToBokehParams,
  verticalFovToFocalLengthMm,
} from './CameraSettingsTypes';
import {
  CinematicReplayBuffer,
  REPLAY_SAMPLE_INTERVAL_SEC,
  sampleReplayFramesAt,
  type ReplayFrame,
} from './CinematicReplayBuffer';

test('Cinematic presets lie inside world bounds and above ground surface', () => {
  assert.ok(CINEMATIC_PRESETS.length >= 6);
  for (const preset of CINEMATIC_PRESETS) {
    assert.ok(
      preset.camX >= PASHUPATI_BOUNDS.minX && preset.camX <= PASHUPATI_BOUNDS.maxX,
      `${preset.id} camX out of bounds`,
    );
    assert.ok(
      preset.camZ >= PASHUPATI_BOUNDS.minZ && preset.camZ <= PASHUPATI_BOUNDS.maxZ,
      `${preset.id} camZ out of bounds`,
    );
    const groundY = groundHeightAt(preset.camX, preset.camZ);
    assert.ok(
      preset.camY >= groundY + 1.0,
      `${preset.id} camY (${preset.camY}) below ground (${groundY})`,
    );
    assert.ok(preset.fov >= 30 && preset.fov <= 90);
  }
});

test('Cinematic spline paths evaluate smoothly, respect terrain clearance, and honor duration', () => {
  for (const path of CINEMATIC_PATHS) {
    let prevProgress = -1;
    const customDuration = 20;
    for (let i = 0; i <= 10; i++) {
      const elapsed = (i / 10) * customDuration;
      const sample = evaluateCinematicPath(path, elapsed, customDuration);
      assert.ok(sample.progress01 >= prevProgress);
      prevProgress = sample.progress01;
      const floor = groundHeightAt(sample.camX, sample.camZ);
      assert.ok(
        sample.camY >= floor + 1.2,
        `${path.id} clipped terrain at t=${elapsed}: camY=${sample.camY}, floor=${floor}`,
      );
      if (i === 10) {
        assert.equal(sample.finished, true);
        assert.equal(sample.progress01, 1);
      } else {
        assert.equal(sample.finished, false);
      }
    }
  }
});

test('CinematicReplayBuffer enforces sampling rate, rolling eviction, and angle wraparound', () => {
  const buf = new CinematicReplayBuffer(15);
  assert.equal(buf.getMaxDurationSec(), 15);

  const mkFrame = (timeSec: number, x: number, yaw: number): ReplayFrame => ({
    timeSec,
    x,
    y: 0.2,
    z: 0,
    visualY: 0.2,
    yaw,
    characterYaw: yaw,
    gait: 'walk',
    planarSpeed: 2.4,
    camX: x,
    camY: 1.8,
    camZ: 2.0,
    camPitch: -0.05,
    fov: 65,
  });

  // Record 25 seconds at 20Hz -> only ~15s rolling window should remain
  for (let i = 0; i <= 500; i++) {
    buf.recordSample(mkFrame(i * 0.05, i * 0.1, 0));
  }

  const range = buf.getTimeRange();
  assert.ok(range.durationSec <= 15.1, `Recorded duration exceeded cap: ${range.durationSec}`);
  assert.ok(range.durationSec >= 14.5, `Recorded duration too short: ${range.durationSec}`);
  assert.ok(
    buf.getFrameCount() <= Math.ceil(15 / REPLAY_SAMPLE_INTERVAL_SEC) + 16,
    'Replay buffer exceeded bounded frame limit',
  );

  // Angle interpolation across -PI/+PI boundary should take shortest path
  const fA = mkFrame(0, 0, Math.PI - 0.1);
  const fB = mkFrame(1, 10, -Math.PI + 0.1);
  const mid = sampleReplayFramesAt([fA, fB], 0.5);
  assert.ok(mid !== null);
  assert.ok(Math.abs(mid.x - 5) < 1e-6);
  // Midpoint between +174 deg and -174 deg should be close to +/-180 deg, not 0 deg
  assert.ok(Math.abs(Math.abs(mid.yaw) - Math.PI) < 0.05, `Expected near PI, got ${mid.yaw}`);
});

test('Optical clamps, bokeh f-stop mapping, 35mm equivalent, and capture dimensions preserve aspect', () => {
  const clamped = clampOpticalSettings({
    fov: 5,
    exposureBias: 4.5,
    focusDistance: -2,
    apertureFStop: 0.5,
    freeMoveSpeed: 99,
  });
  assert.equal(clamped.fov, 24);
  assert.equal(clamped.exposureBias, 1.85);
  assert.equal(clamped.focusDistance, 1.5);
  assert.equal(clamped.apertureFStop, 1.4);
  assert.equal(clamped.freeMoveSpeed, 28);

  const wideOpen = fStopToBokehParams(1.4);
  const stoppedDown = fStopToBokehParams(11);
  assert.ok(wideOpen.aperture > stoppedDown.aperture);
  assert.ok(wideOpen.maxblur > stoppedDown.maxblur);

  assert.ok(verticalFovToFocalLengthMm(28, 16 / 9) > verticalFovToFocalLengthMm(75, 16 / 9));

  const dims1080 = computeCaptureDimensions(1440, 900, '1080p', 4096);
  assert.ok(Math.abs(dims1080.width / dims1080.height - 1440 / 900) < 0.02);
  assert.equal(dims1080.height, 1080);

  const dims4kCapped = computeCaptureDimensions(1920, 1080, '4k', 2048);
  assert.ok(dims4kCapped.width <= 2048 && dims4kCapped.height <= 2048);
});

test('resolveFreeCameraCollision blocks underground clipping and pagoda collider penetration', () => {
  const colliders = buildWorldColliders();
  const groundCheck = resolveFreeCameraCollision(0, 2, 0, 0, -50, 0, colliders);
  assert.ok(groundCheck.y >= groundHeightAt(0, 0) + 0.44);

  const pagodaFloor = groundHeightAt(PAGODA_CENTER.x, PAGODA_CENTER.z);
  const blocked = resolveFreeCameraCollision(
    PAGODA_CENTER.x - 10,
    pagodaFloor + 2,
    PAGODA_CENTER.z,
    PAGODA_CENTER.x,
    pagodaFloor + 2,
    PAGODA_CENTER.z,
    colliders,
  );
  const distFromCenter = Math.hypot(blocked.x - PAGODA_CENTER.x, blocked.z - PAGODA_CENTER.z);
  assert.ok(distFromCenter > 1.5, 'Free camera should not sit at exact Sanctum interior core');
});
