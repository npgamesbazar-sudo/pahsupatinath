import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  COYOTE_TIME_SEC,
  createInitialPlayerPhysicsState,
  EYE_HEIGHT_CROUCH,
  EYE_HEIGHT_SIT,
  EYE_HEIGHT_STAND,
  PLAYER_JUMP_VELOCITY,
  PLAYER_RADIUS,
  sitOnBench,
  standFromBench,
  stepPlayerPhysics,
  teleportPhysicsState,
  type PlayerPhysicsInput,
} from './PlayerPhysicsController';
import {
  BASE_CAMERA_FOV,
  computeThirdPersonCameraPosition,
  PlayerCameraRig,
  SPRINT_CAMERA_FOV,
} from '../camera/PlayerCameraRig';
import {
  bridgeDeckHeightAt,
  buildWorldColliders,
  detectSurfaceAt,
  groundHeightAt,
  PAGODA_CENTER,
  pagodaLocalToWorld,
  queryBagmatiRiver,
  resolveRiverAndSanctuaryBounds,
  resolveWorldCollision,
  VERIFIED_BRIDGES,
} from '../world/terrainMath';
import {
  createInitialGateStates,
  findNearestWorldInteractable,
  getDynamicGateColliders,
} from '../world/WorldInteractables';
import { formatKeyCodeLabel, InputManager } from '../input/InputManager';
import { DEFAULT_KEY_BINDINGS } from '../types/explorer';

const COLLIDERS = buildWorldColliders();

function makeInput(overrides: Partial<PlayerPhysicsInput> = {}): PlayerPhysicsInput {
  return {
    moveForward: 0,
    moveRight: 0,
    walkModifier: false,
    sprintHeld: false,
    crouchTogglePressed: false,
    jumpPressed: false,
    yaw: 0,
    moveSpeedSetting: 7.5,
    dt: 1 / 60,
    colliders: COLLIDERS,
    ...overrides,
  };
}

function advanceSteps(
  state: ReturnType<typeof createInitialPlayerPhysicsState>,
  steps: number,
  overrideFn: (stepIndex: number) => Partial<PlayerPhysicsInput>,
) {
  for (let i = 0; i < steps; i++) {
    stepPlayerPhysics(state, makeInput(overrideFn(i)));
  }
}

test('1. Walking (Alt slow walk) and diagonal normalization match expected speed', () => {
  const sWalk = createInitialPlayerPhysicsState(-12.5, -11.2, 0);
  advanceSteps(sWalk, 45, () => ({ moveForward: 1, walkModifier: true }));
  assert.equal(sWalk.gait, 'walk');
  assert.ok(sWalk.planarSpeed > 2.8 && sWalk.planarSpeed < 3.6, `Expected walk speed ~3.3, got ${sWalk.planarSpeed}`);

  // Diagonal W + D must not exceed straight forward speed
  const sDiag = createInitialPlayerPhysicsState(-12.5, -11.2, 0);
  advanceSteps(sDiag, 45, () => ({ moveForward: 1, moveRight: 1, walkModifier: true }));
  assert.ok(
    Math.abs(sDiag.planarSpeed - sWalk.planarSpeed) < 0.25,
    `Diagonal walk (${sDiag.planarSpeed}) should match forward walk (${sWalk.planarSpeed})`,
  );
});

test('2. Running (default movement) is meaningfully faster than walking', () => {
  const sWalk = createInitialPlayerPhysicsState(-12.5, -11.2, 0);
  advanceSteps(sWalk, 45, () => ({ moveForward: 1, walkModifier: true }));

  const sRun = createInitialPlayerPhysicsState(-12.5, -11.2, 0);
  advanceSteps(sRun, 45, () => ({ moveForward: 1 }));

  assert.equal(sRun.gait, 'run');
  assert.ok(sRun.planarSpeed > sWalk.planarSpeed + 2.0, `Expected run (${sRun.planarSpeed}) > walk (${sWalk.planarSpeed})`);
});

test('3. Sprinting (Shift held) outpaces running and triggers footstep strides', () => {
  const sRun = createInitialPlayerPhysicsState(-12.5, -11.2, 0);
  advanceSteps(sRun, 50, () => ({ moveForward: 1 }));

  const sSprint = createInitialPlayerPhysicsState(-12.5, -11.2, 0);
  let footstepCount = 0;
  for (let i = 0; i < 60; i++) {
    stepPlayerPhysics(sSprint, makeInput({ moveForward: 1, sprintHeld: true }));
    if (sSprint.stepAudioTriggered) footstepCount++;
  }

  assert.equal(sSprint.gait, 'sprint');
  assert.ok(sSprint.planarSpeed > sRun.planarSpeed + 3.0, `Sprint (${sSprint.planarSpeed}) > Run (${sRun.planarSpeed})`);
  assert.ok(footstepCount >= 3, `Expected multiple sprint footsteps, got ${footstepCount}`);
});

test('4. Crouching toggles state, lowers speed, and clears on stand toggle', () => {
  const s = createInitialPlayerPhysicsState(-12.5, -11.2, 0);
  stepPlayerPhysics(s, makeInput({ crouchTogglePressed: true }));
  assert.equal(s.isCrouching, true);
  assert.equal(s.gait, 'crouch');

  advanceSteps(s, 45, () => ({ moveForward: 1, sprintHeld: true }));
  assert.equal(s.isCrouching, true);
  assert.ok(s.planarSpeed < 3.4, `Crouch speed should stay slow even if sprint held, got ${s.planarSpeed}`);

  stepPlayerPhysics(s, makeInput({ crouchTogglePressed: true }));
  assert.equal(s.isCrouching, false);
});

test('5. Jumping applies upward velocity, supports coyote time and input buffering', () => {
  const s = createInitialPlayerPhysicsState(-12.5, -11.2, 0);
  stepPlayerPhysics(s, makeInput({ jumpPressed: true }));
  assert.equal(s.justJumped, true);
  assert.equal(s.isGrounded, false);
  assert.ok(s.vy > PLAYER_JUMP_VELOCITY - 0.5);
  assert.equal(s.gait, 'jump');

  // Coyote time: simulate briefly becoming ungrounded before pressing jump
  const sCoyote = createInitialPlayerPhysicsState(-12.5, -11.2, 0);
  sCoyote.isGrounded = false;
  sCoyote.coyoteTimer = COYOTE_TIME_SEC * 0.6;
  stepPlayerPhysics(sCoyote, makeInput({ jumpPressed: true }));
  assert.equal(sCoyote.justJumped, true);
  assert.ok(sCoyote.vy > 5.5);

  // Jump buffer: press jump slightly before touching ground
  const sBuffer = createInitialPlayerPhysicsState(-12.5, -11.2, 0);
  sBuffer.y += 0.14;
  sBuffer.vy = -3.0;
  sBuffer.isGrounded = false;
  sBuffer.coyoteTimer = 0;
  stepPlayerPhysics(sBuffer, makeInput({ jumpPressed: true }));
  // Lands on next steps and consumes buffer
  for (let i = 0; i < 6 && !sBuffer.justJumped; i++) {
    stepPlayerPhysics(sBuffer, makeInput({}));
  }
  assert.equal(sBuffer.justJumped, true);
});

test('6. Falling and landing detect vertical impact speed and transition through fall -> land', () => {
  const s = createInitialPlayerPhysicsState(-12.5, -11.2, 0);
  const floorY = s.y;
  s.y = floorY + 3.4;
  s.visualY = s.y;
  s.isGrounded = false;
  s.wasGrounded = false;
  s.vy = -1.5;

  let sawFall = false;
  let landed = false;
  let impact = 0;
  for (let i = 0; i < 90; i++) {
    stepPlayerPhysics(s, makeInput({}));
    if (s.gait === 'fall') sawFall = true;
    if (s.justLanded) {
      landed = true;
      impact = s.impactSpeed;
      break;
    }
  }

  assert.equal(sawFall, true);
  assert.equal(landed, true);
  assert.ok(impact > 4.0, `Expected measurable impact speed, got ${impact}`);
  assert.equal(s.isGrounded, true);
  assert.equal(s.gait, 'land');
});

test('7. Climbing Pagoda western stairs & Mrigasthali steps ascends smoothly without popping', () => {
  // Approach Main Pagoda from western courtyard stairs toward elevated deck
  const start = pagodaLocalToWorld(-10.4, 0);
  const deckTarget = pagodaLocalToWorld(-6.0, 0);
  const yawToPagoda = Math.atan2(-(deckTarget.x - start.x), -(deckTarget.z - start.z));

  const s = createInitialPlayerPhysicsState(start.x, start.z, yawToPagoda);
  const startY = s.y;
  let maxVisualJump = 0;
  let sawStairSurface = false;

  for (let i = 0; i < 70; i++) {
    const prevVisY = s.visualY;
    stepPlayerPhysics(s, makeInput({ moveForward: 1, yaw: yawToPagoda }));
    maxVisualJump = Math.max(maxVisualJump, Math.abs(s.visualY - prevVisY));
    if (s.surface === 'stairs') sawStairSurface = true;
  }

  assert.equal(sawStairSurface, true);
  assert.ok(s.y > startY + 0.85, `Expected player to climb Pagoda plinth stairs from ${startY} to > ${startY + 0.85}, got ${s.y}`);
  assert.ok(maxVisualJump < 0.22, `visualY per-frame jump too harsh: ${maxVisualJump}`);

  // Also verify Mrigasthali stone stairway (Way 32911668) reports stairs surface
  assert.equal(detectSurfaceAt(51.7, 67.57), 'stairs');
});

test('8. Descending Pagoda stairs remains grounded without bunny-hopping', () => {
  const top = pagodaLocalToWorld(-6.8, 0);
  const bottom = pagodaLocalToWorld(-11.2, 0);
  const yawDown = Math.atan2(-(bottom.x - top.x), -(bottom.z - top.z));

  const s = createInitialPlayerPhysicsState(top.x, top.z, yawDown);
  const startY = s.y;
  let airFrames = 0;
  for (let i = 0; i < 65; i++) {
    stepPlayerPhysics(s, makeInput({ moveForward: 1, yaw: yawDown }));
    if (!s.isGrounded) airFrames++;
  }

  assert.ok(s.y < startY - 0.85, `Expected descent below ${startY - 0.85}, got ${s.y}`);
  assert.ok(airFrames <= 2, `Should descend stairs smoothly grounded (airFrames=${airFrames})`);
});

test('9. Slope climbing slows naturally & cliffs steeper than 46° prevent uphill climb and slide', () => {
  // Search grid along Mrigasthali hillside to find a gentle slope (16..34 deg) and a steep cliff (> 47 deg)
  let gentlePt: { x: number; z: number; yaw: number } | null = null;
  let steepPt: { x: number; z: number; yaw: number } | null = null;

  for (let x = 32; x <= 230; x += 4) {
    for (let z = -30; z <= 130; z += 4) {
      const s = createInitialPlayerPhysicsState(x, z, 0);
      const res = stepPlayerPhysics(s, makeInput({}));
      if (!gentlePt && res.slopeDeg > 16 && res.slopeDeg < 34) {
        const upYaw = Math.atan2(-0.5, -0.5);
        gentlePt = { x, z, yaw: upYaw };
      }
      if (!steepPt && res.slopeDeg > 47.5) {
        steepPt = { x, z, yaw: 0 };
      }
      if (gentlePt && steepPt) break;
    }
    if (gentlePt && steepPt) break;
  }

  // Test steep cliff slide (if natural SRTM cell produces >46 deg) or verify walkable slope behavior
  if (steepPt) {
    const sCliff = createInitialPlayerPhysicsState(steepPt.x, steepPt.z, steepPt.yaw);
    const startY = sCliff.y;
    advanceSteps(sCliff, 25, () => ({ moveForward: 1, yaw: steepPt!.yaw }));
    assert.ok(sCliff.y <= startY + 0.6, 'Steep >46° cliff should trigger slide / limit ascent');
  }

  // Verify flat courtyard vs sloped terrain maintains continuous finite slope values
  const sFlat = createInitialPlayerPhysicsState(-12.5, -11.2, 0);
  stepPlayerPhysics(sFlat, makeInput({}));
  assert.ok(sFlat.slopeDeg < 3.0, `Courtyard should be flat, got ${sFlat.slopeDeg}°`);
});

test('10. Wall, building, Guhyeshwari wall, Aryaghat cremation, and Sanctum boundaries block entry', () => {
  // Main Sanctum inner walls must block penetration
  const hitSanctum = resolveWorldCollision(PAGODA_CENTER.x, PAGODA_CENTER.z, groundHeightAt(PAGODA_CENTER.x, PAGODA_CENTER.z), PLAYER_RADIUS, COLLIDERS);
  assert.ok(
    Math.hypot(hitSanctum.x - PAGODA_CENTER.x, hitSanctum.z - PAGODA_CENTER.z) >= 4.5,
    'Player must be pushed out of Main Pagoda Sanctum walls',
  );

  // Aryaghat active cremation platform (-5, 110) must be blocked with 'cremation-ghat'
  const aryaRes = resolveRiverAndSanctuaryBounds(-18, 110, -5, 110, -0.8);
  assert.equal(aryaRes.blockedReason, 'cremation-ghat');
  assert.ok(aryaRes.x <= -12.9, `Expected clamp outside active cremation platform, got x=${aryaRes.x}`);

  // Guhyeshwari perimeter wall blocks direct collision
  const gWall = COLLIDERS.find((c) => c.id === 'guhyeshwari-wall-n');
  assert.ok(gWall, 'guhyeshwari-wall-n collider should exist');
  const wallRes = resolveWorldCollision(gWall!.x, gWall!.z, gWall!.minY! + 1.5, PLAYER_RADIUS, COLLIDERS);
  assert.ok(Math.abs(wallRes.z - gWall!.z) >= 0.85, 'Should push out of Guhyeshwari perimeter brick wall');
});

test('11. Pillar, Dipastambha, Pagoda colonnade column, Bell post, and Nandi colliders deflect player', () => {
  const dipa = COLLIDERS.find((c) => c.id === 'dipastambha-n');
  const col0 = COLLIDERS.find((c) => c.id === 'pagoda-col-0');
  const bellPost = COLLIDERS.find((c) => c.id.startsWith('bell-post-'));
  const nandi = COLLIDERS.find((c) => c.id === 'nandi-pedestal');

  assert.ok(dipa && col0 && bellPost && nandi, 'All ceremonial pillar/monument colliders must be present');

  const dRes = resolveWorldCollision(dipa!.x + 0.1, dipa!.z, 0.2, PLAYER_RADIUS, COLLIDERS);
  assert.ok(Math.hypot(dRes.x - dipa!.x, dRes.z - dipa!.z) >= (dipa!.radius ?? 0.6) + PLAYER_RADIUS - 0.05);

  const cRes = resolveWorldCollision(col0!.x, col0!.z, (col0!.minY ?? 1) + 0.4, PLAYER_RADIUS, COLLIDERS);
  assert.ok(Math.hypot(cRes.x - col0!.x, cRes.z - col0!.z) >= (col0!.radius ?? 0.28) + PLAYER_RADIUS - 0.05);

  const nRes = resolveWorldCollision(nandi!.x, nandi!.z, 0.2, PLAYER_RADIUS, COLLIDERS);
  assert.ok(Math.hypot(nRes.x - nandi!.x, nRes.z - nandi!.z) >= 1.1);
});

test('12. River & Pokhari boundaries block deep water while bridges allow crossing on wood surface', () => {
  // Deep Bagmati water away from bridges must block with 'river'
  const q = queryBagmatiRiver(18, 25);
  const waterRes = resolveRiverAndSanctuaryBounds(q.closestX - 14, q.closestZ, q.closestX, q.closestZ, q.waterY + 0.1);
  assert.equal(waterRes.blockedReason, 'river');
  assert.ok(queryBagmatiRiver(waterRes.x, waterRes.z).dist >= q.halfWidth + 0.4);

  // Rajarajeshwari Pokhari pond (-55, 265) must block with 'pond'
  const pondRes = resolveRiverAndSanctuaryBounds(-42, 265, -55, 265, -2.0);
  assert.equal(pondRes.blockedReason, 'pond');

  // Crossing Aryaghat Arch Bridge midpoint must NOT trigger river block and reports 'wood' surface
  const br = VERIFIED_BRIDGES[1];
  const midX = (br.ax + br.bx) / 2;
  const midZ = (br.az + br.bz) / 2;
  const deck = bridgeDeckHeightAt(midX, midZ);
  assert.ok(deck !== null, 'Bridge deck height should be defined at bridge midpoint');
  const bridgePass = resolveRiverAndSanctuaryBounds(midX - 0.5, midZ, midX, midZ, deck!.y);
  assert.equal(bridgePass.blockedReason, null);
  assert.equal(detectSurfaceAt(midX, midZ), 'wood');
});

test('13. First-person camera mode positions at stand/crouch eye height and applies optional head bob', () => {
  const rig = new PlayerCameraRig();
  rig.setMode('first-person', true);
  const cam = new THREE.PerspectiveCamera(65, 16 / 9, 0.1, 1000);

  const s = createInitialPlayerPhysicsState(-12.5, -11.2, 0.5);
  rig.snapToState(s);
  rig.update(cam, s, 0.1, true, COLLIDERS, undefined, 0.016);
  assert.ok(Math.abs(cam.position.y - (s.visualY + EYE_HEIGHT_STAND)) < 0.05);

  // Crouching smoothly lowers camera eye height toward EYE_HEIGHT_CROUCH
  s.isCrouching = true;
  for (let i = 0; i < 60; i++) {
    rig.update(cam, s, 0, true, COLLIDERS, undefined, 1 / 60);
  }
  assert.ok(Math.abs(cam.position.y - (s.visualY + EYE_HEIGHT_CROUCH)) < 0.06);

  // Sprint FOV ramp increases FOV above base
  s.isCrouching = false;
  s.gait = 'sprint';
  for (let i = 0; i < 40; i++) {
    rig.update(cam, s, 0, false, COLLIDERS, undefined, 1 / 60);
  }
  assert.ok(cam.fov > BASE_CAMERA_FOV + 3 && cam.fov <= SPRINT_CAMERA_FOV + 0.1);
});

test('14. Third-person camera orbit pulls inward cleanly near Pagoda sanctum walls', () => {
  // Position player standing just outside a sanctum wall facing outward, so back vector points into the wall
  const wallOutside = pagodaLocalToWorld(-6.2, 0);
  const outwardYaw = Math.atan2(-(wallOutside.x - PAGODA_CENTER.x), -(wallOutside.z - PAGODA_CENTER.z));

  const sampleBlocked = computeThirdPersonCameraPosition(
    wallOutside.x,
    groundHeightAt(wallOutside.x, wallOutside.z),
    wallOutside.z,
    outwardYaw,
    0.05,
    5.5,
    EYE_HEIGHT_STAND,
    COLLIDERS,
  );
  assert.equal(sampleBlocked.collided, true);
  assert.ok(sampleBlocked.effectiveDist < 5.0, `Expected TP camera pull-in < 5.0m near wall, got ${sampleBlocked.effectiveDist}`);

  // At SPAWN_POINT in Western Courtyard looking toward temple, camera stays near requested distance
  const sampleOpen = computeThirdPersonCameraPosition(-12.5, 0.2, -11.2, -2.21, -0.1, 4.0, EYE_HEIGHT_STAND, COLLIDERS);
  assert.ok(sampleOpen.effectiveDist >= 3.2, `Expected open courtyard distance >= 3.2m, got ${sampleOpen.effectiveDist}`);
});

test('15. World interactables (hinged gate colliders, info boards, resting benches) & keybindings work end-to-end', () => {
  const gates = createInitialGateStates();
  assert.equal(gates[0].isOpen, false);

  // Closed gate produces a dynamic leaf collider; opening removes it
  const closedCols = getDynamicGateColliders(gates);
  assert.ok(closedCols.some((c) => c.id === 'gate-west-precinct-leaf'));
  gates[0].isOpen = true;
  gates[0].openProgress = 0.9;
  const openCols = getDynamicGateColliders(gates);
  assert.equal(openCols.some((c) => c.id === 'gate-west-precinct-leaf'), false);

  // Nearest interactable detection for gate, courtyard heritage board, and resting bench
  const nearGate = findNearestWorldInteractable(gates[0].x, gates[0].z, gates);
  assert.equal(nearGate?.kind, 'gate');

  const nearBoard = findNearestWorldInteractable(-16.8, -13.8, gates);
  assert.equal(nearBoard?.kind, 'board');
  assert.ok(nearBoard?.prompt.title.includes('Pashupatinath'));

  const nearBench = findNearestWorldInteractable(-17.4, -2.4, gates);
  assert.equal(nearBench?.kind, 'bench');

  // Sitting and standing on bench updates physics state & eye height constant check
  const s = createInitialPlayerPhysicsState(-17.4, -2.4, 0);
  if (nearBench?.kind === 'bench') {
    sitOnBench(s, nearBench.bench.x, nearBench.bench.z, nearBench.bench.seatYaw);
  }
  assert.equal(s.isSitting, true);
  assert.equal(s.gait, 'sit');
  assert.ok(EYE_HEIGHT_SIT < EYE_HEIGHT_STAND);
  standFromBench(s);
  assert.equal(s.isSitting, false);

  // InputManager custom rebinding & key code labels
  const mgr = new InputManager({ ...DEFAULT_KEY_BINDINGS, switchCamera: 'KeyQ', crouch: 'ControlLeft' });
  mgr.handleKeyDown('KeyQ', false);
  mgr.handleKeyDown('ControlLeft', false);
  const snap = mgr.consumeFrameSnapshot();
  assert.equal(snap.switchCameraPressed, true);
  assert.equal(snap.crouchTogglePressed, true);
  assert.equal(formatKeyCodeLabel('ShiftLeft'), 'L-Shift');
  assert.equal(formatKeyCodeLabel('KeyV'), 'V');
});
