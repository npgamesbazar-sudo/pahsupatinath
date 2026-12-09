import { dampAngle, resolvePlayerNpcCollision, shortestAngleDiff } from '../npc/NPCNavigation';
import type { MovementGait, SurfaceKind, WorldCollider } from '../types/explorer';
import {
  bridgeDeckHeightAt,
  clamp,
  computeSlopeInfo,
  detectSurfaceAt,
  groundHeightAt,
  isPointOnStairs,
  resolveRiverAndSanctuaryBounds,
  resolveWorldCollision,
  SPAWN_POINT,
  type BoundaryBlockReason,
} from '../world/terrainMath';

export const PLAYER_RADIUS = 0.45;
export const PLAYER_GRAVITY = -18.0;
export const PLAYER_JUMP_VELOCITY = 6.6;
export const MAX_STEP_UP_HEIGHT = 0.62;
export const MAX_WALKABLE_SLOPE_DEG = 46;
export const COYOTE_TIME_SEC = 0.11;
export const JUMP_BUFFER_SEC = 0.12;

export const EYE_HEIGHT_STAND = 1.68;
export const EYE_HEIGHT_CROUCH = 1.08;
export const EYE_HEIGHT_SIT = 1.12;

export interface PlayerPhysicsState {
  x: number;
  y: number;
  z: number;
  visualY: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  characterYaw: number;
  isGrounded: boolean;
  wasGrounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  isCrouching: boolean;
  isSitting: boolean;
  seatX: number;
  seatZ: number;
  seatYaw: number;
  landTimer: number;
  impactSpeed: number;
  justJumped: boolean;
  justLanded: boolean;
  turningIntensity: number;
  planarSpeed: number;
  strideDist: number;
  stepAudioTriggered: boolean;
  gait: MovementGait;
  surface: SurfaceKind;
  slopeDeg: number;
  slopeRad: number;
  blockedReason: BoundaryBlockReason | null;
}

export interface PlayerPhysicsInput {
  moveForward: number;
  moveRight: number;
  walkModifier: boolean;
  sprintHeld: boolean;
  crouchTogglePressed: boolean;
  jumpPressed: boolean;
  yaw: number;
  moveSpeedSetting: number;
  dt: number;
  colliders: WorldCollider[];
  dynamicColliders?: ReadonlyArray<WorldCollider>;
  npcProxies?: ReadonlyArray<{ x: number; z: number; radius?: number }>;
  ignoreRestrictions?: boolean;
}

export function createInitialPlayerPhysicsState(
  x: number = SPAWN_POINT.x,
  z: number = SPAWN_POINT.z,
  yaw: number = SPAWN_POINT.yaw,
): PlayerPhysicsState {
  const gy = groundHeightAt(x, z);
  return {
    x,
    y: gy,
    z,
    visualY: gy,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw,
    characterYaw: yaw,
    isGrounded: true,
    wasGrounded: true,
    coyoteTimer: COYOTE_TIME_SEC,
    jumpBufferTimer: 0,
    isCrouching: false,
    isSitting: false,
    seatX: x,
    seatZ: z,
    seatYaw: yaw,
    landTimer: 0,
    impactSpeed: 0,
    justJumped: false,
    justLanded: false,
    turningIntensity: 0,
    planarSpeed: 0,
    strideDist: 0,
    stepAudioTriggered: false,
    gait: 'idle',
    surface: detectSurfaceAt(x, z),
    slopeDeg: 0,
    slopeRad: 0,
    blockedReason: null,
  };
}

export function teleportPhysicsState(
  state: PlayerPhysicsState,
  x: number,
  z: number,
  yaw?: number,
): void {
  const gy = groundHeightAt(x, z);
  state.x = x;
  state.y = gy;
  state.z = z;
  state.visualY = gy;
  state.vx = 0;
  state.vy = 0;
  state.vz = 0;
  if (yaw !== undefined) {
    state.yaw = yaw;
    state.characterYaw = yaw;
  }
  state.isGrounded = true;
  state.wasGrounded = true;
  state.coyoteTimer = COYOTE_TIME_SEC;
  state.jumpBufferTimer = 0;
  state.isCrouching = false;
  state.isSitting = false;
  state.landTimer = 0;
  state.impactSpeed = 0;
  state.justJumped = false;
  state.justLanded = false;
  state.turningIntensity = 0;
  state.planarSpeed = 0;
  state.strideDist = 0;
  state.stepAudioTriggered = false;
  state.gait = 'idle';
  state.surface = detectSurfaceAt(x, z);
  state.slopeDeg = 0;
  state.slopeRad = 0;
  state.blockedReason = null;
}

export function sitOnBench(
  state: PlayerPhysicsState,
  seatX: number,
  seatZ: number,
  seatYaw: number,
): void {
  const gy = groundHeightAt(seatX, seatZ);
  state.x = seatX;
  state.z = seatZ;
  state.y = gy;
  state.visualY = gy;
  state.vx = 0;
  state.vy = 0;
  state.vz = 0;
  state.isGrounded = true;
  state.isCrouching = false;
  state.isSitting = true;
  state.seatX = seatX;
  state.seatZ = seatZ;
  state.seatYaw = seatYaw;
  state.characterYaw = seatYaw;
  state.gait = 'sit';
  state.planarSpeed = 0;
}

export function standFromBench(state: PlayerPhysicsState): void {
  state.isSitting = false;
  state.gait = 'idle';
}

export function computeDesiredMovementSpeed(
  baseMoveSpeed: number,
  options: {
    isCrouching: boolean;
    walkModifier: boolean;
    sprintHeld: boolean;
    analogMag: number;
  },
): { speed: number; targetGait: MovementGait } {
  if (options.analogMag < 0.05) {
    return { speed: 0, targetGait: options.isCrouching ? 'crouch' : 'idle' };
  }
  if (options.isCrouching) {
    return { speed: baseMoveSpeed * 0.4 * options.analogMag, targetGait: 'crouch' };
  }
  if (options.walkModifier || options.analogMag < 0.52) {
    return { speed: baseMoveSpeed * 0.44 * Math.max(options.analogMag, 0.35), targetGait: 'walk' };
  }
  if (options.sprintHeld) {
    return { speed: baseMoveSpeed * 1.48 * options.analogMag, targetGait: 'sprint' };
  }
  return { speed: baseMoveSpeed * 0.85 * options.analogMag, targetGait: 'run' };
}

/**
 * Deterministic single-step physics update for walking, running, sprinting, crouching,
 * jumping, coyote time, stairs, steep-slope sliding, building/pillar/NPC/river collisions.
 */
export function stepPlayerPhysics(
  state: PlayerPhysicsState,
  input: PlayerPhysicsInput,
): PlayerPhysicsState {
  const dt = clamp(input.dt, 0.0001, 0.05);
  state.yaw = input.yaw;
  state.wasGrounded = state.isGrounded;
  state.justJumped = false;
  state.justLanded = false;
  state.stepAudioTriggered = false;
  state.blockedReason = null;

  if (state.landTimer > 0) {
    state.landTimer = Math.max(0, state.landTimer - dt);
  }

  // Handle sitting state on resting stone/timber benches
  if (state.isSitting) {
    if (input.crouchTogglePressed || input.jumpPressed) {
      standFromBench(state);
    } else {
      state.x = state.seatX;
      state.z = state.seatZ;
      state.y = groundHeightAt(state.seatX, state.seatZ);
      state.visualY = state.visualY + (state.y - state.visualY) * (1 - Math.exp(-24 * dt));
      state.vx = 0;
      state.vy = 0;
      state.vz = 0;
      state.planarSpeed = 0;
      state.characterYaw = dampAngle(state.characterYaw, state.seatYaw, 14, dt);
      state.gait = 'sit';
      state.surface = detectSurfaceAt(state.x, state.z);
      return state;
    }
  }

  if (input.crouchTogglePressed) {
    state.isCrouching = !state.isCrouching;
  }

  if (input.jumpPressed) {
    state.jumpBufferTimer = JUMP_BUFFER_SEC;
    if (state.isCrouching && state.isGrounded) {
      state.isCrouching = false;
    }
  } else if (state.jumpBufferTimer > 0) {
    state.jumpBufferTimer = Math.max(0, state.jumpBufferTimer - dt);
  }

  if (state.isGrounded) {
    state.coyoteTimer = COYOTE_TIME_SEC;
  } else if (state.coyoteTimer > 0) {
    state.coyoteTimer = Math.max(0, state.coyoteTimer - dt);
  }

  // Normalize horizontal input vector (prevents faster diagonal movement)
  let inFwd = input.moveForward;
  let inRight = input.moveRight;
  const rawMag = Math.hypot(inFwd, inRight);
  const analogMag = Math.min(1, rawMag);
  if (rawMag > 1) {
    inFwd /= rawMag;
    inRight /= rawMag;
  }

  const fwdX = -Math.sin(input.yaw);
  const fwdZ = -Math.cos(input.yaw);
  const rightX = Math.cos(input.yaw);
  const rightZ = -Math.sin(input.yaw);

  let wishDirX = fwdX * inFwd + rightX * inRight;
  let wishDirZ = fwdZ * inFwd + rightZ * inRight;
  const wishLen = Math.hypot(wishDirX, wishDirZ);
  if (wishLen > 1e-4) {
    wishDirX /= wishLen;
    wishDirZ /= wishLen;
  }

  // Query terrain slope & stair status at current position
  const slopeInfo = computeSlopeInfo(state.x, state.z, state.y);
  state.slopeRad = slopeInfo.slopeRad;
  state.slopeDeg = slopeInfo.slopeDeg;
  const onStairs = isPointOnStairs(state.x, state.z);
  const onBridge = bridgeDeckHeightAt(state.x, state.z) !== null;
  const isSteepSlope = !onStairs && !onBridge && slopeInfo.slopeDeg > MAX_WALKABLE_SLOPE_DEG;

  const { speed: desiredSpeed, targetGait } = computeDesiredMovementSpeed(input.moveSpeedSetting, {
    isCrouching: state.isCrouching,
    walkModifier: input.walkModifier,
    sprintHeld: input.sprintHeld && !isSteepSlope,
    analogMag,
  });

  // Natural slight slowdown when climbing steep natural dirt/grass hillsides (stairs stay brisk)
  let slopeSpeedScale = 1.0;
  if (!onStairs && !onBridge && slopeInfo.slopeDeg > 14 && wishLen > 1e-4) {
    const uphillDot = wishDirX * slopeInfo.gradX + wishDirZ * slopeInfo.gradZ;
    if (uphillDot > 0) {
      slopeSpeedScale = clamp(1 - (slopeInfo.slopeDeg - 14) * 0.008 * uphillDot, 0.72, 1.0);
    }
  }

  let wishVx = wishDirX * desiredSpeed * slopeSpeedScale;
  let wishVz = wishDirZ * desiredSpeed * slopeSpeedScale;

  // Prevent climbing uphill on cliffs > 46° and add downhill slide force
  if (state.isGrounded && isSteepSlope) {
    const uphillDot = wishVx * slopeInfo.gradX + wishVz * slopeInfo.gradZ;
    if (uphillDot > 0) {
      wishVx -= slopeInfo.gradX * uphillDot;
      wishVz -= slopeInfo.gradZ * uphillDot;
    }
    const slideStrength = 14.5 * Math.sin(slopeInfo.slopeRad);
    state.vx -= slopeInfo.gradX * slideStrength * dt;
    state.vz -= slopeInfo.gradZ * slideStrength * dt;
  }

  // Smooth horizontal acceleration & ground/air friction
  if (state.isGrounded) {
    const rate = wishLen > 1e-4 ? 26.0 : 18.0;
    const blend = 1 - Math.exp(-rate * dt);
    state.vx += (wishVx - state.vx) * blend;
    state.vz += (wishVz - state.vz) * blend;
  } else {
    const airAccel = wishLen > 1e-4 ? 9.5 : 2.2;
    const blend = 1 - Math.exp(-airAccel * dt);
    state.vx += (wishVx - state.vx) * blend;
    state.vz += (wishVz - state.vz) * blend;
  }

  // Clamp stray tiny residual velocity
  if (wishLen <= 1e-4 && Math.hypot(state.vx, state.vz) < 0.025) {
    state.vx = 0;
    state.vz = 0;
  }

  // Execute Jump (with input buffer + coyote time)
  if (state.jumpBufferTimer > 0 && state.coyoteTimer > 0) {
    state.vy = PLAYER_JUMP_VELOCITY;
    state.isGrounded = false;
    state.coyoteTimer = 0;
    state.jumpBufferTimer = 0;
    state.justJumped = true;
  }

  // Horizontal integration & multi-pass solid collision resolution
  const prevX = state.x;
  const prevZ = state.z;
  const prevFloorY = groundHeightAt(prevX, prevZ, state.y);

  const candX = prevX + state.vx * dt;
  const candZ = prevZ + state.vz * dt;

  // Prevent stepping vertically into elevated stone walls/ledges taller than MAX_STEP_UP_HEIGHT
  let stepCheckedX = candX;
  let stepCheckedZ = candZ;
  if (state.isGrounded) {
    const nextTerrainY = groundHeightAt(candX, candZ, state.y);
    if (nextTerrainY - state.y > MAX_STEP_UP_HEIGHT && !isPointOnStairs(candX, candZ)) {
      const onlyX = groundHeightAt(candX, prevZ, state.y);
      const onlyZ = groundHeightAt(prevX, candZ, state.y);
      stepCheckedX = onlyX - state.y <= MAX_STEP_UP_HEIGHT ? candX : prevX;
      stepCheckedZ = onlyZ - state.y <= MAX_STEP_UP_HEIGHT ? candZ : prevZ;
    }
  }

  let resolved = resolveWorldCollision(
    stepCheckedX,
    stepCheckedZ,
    state.y,
    PLAYER_RADIUS,
    input.colliders,
    input.dynamicColliders,
  );

  if (input.npcProxies && input.npcProxies.length > 0) {
    const npcPush = resolvePlayerNpcCollision(
      resolved.x,
      resolved.z,
      PLAYER_RADIUS,
      input.npcProxies,
    );
    resolved = resolveWorldCollision(
      npcPush.x,
      npcPush.z,
      state.y,
      PLAYER_RADIUS,
      input.colliders,
      input.dynamicColliders,
    );
  }

  if (!input.ignoreRestrictions) {
    const boundsRes = resolveRiverAndSanctuaryBounds(
      prevX,
      prevZ,
      resolved.x,
      resolved.z,
      state.y,
    );
    resolved.x = boundsRes.x;
    resolved.z = boundsRes.z;
    state.blockedReason = boundsRes.blockedReason;
  }

  const dxStep = resolved.x - prevX;
  const dzStep = resolved.z - prevZ;
  state.x = resolved.x;
  state.z = resolved.z;

  // Dampen velocity along blocked wall normals
  if (Math.abs(candX - state.x) > 0.002 && Math.sign(state.vx) === Math.sign(candX - state.x)) {
    state.vx *= 0.25;
  }
  if (Math.abs(candZ - state.z) > 0.002 && Math.sign(state.vz) === Math.sign(candZ - state.z)) {
    state.vz *= 0.25;
  }

  // Gravity & Vertical ground / stair step snapping
  const prevVy = state.vy;
  state.vy += PLAYER_GRAVITY * dt;
  state.y += state.vy * dt;

  const floorY = groundHeightAt(state.x, state.z, state.y);

  if (state.y <= floorY) {
    if (!state.wasGrounded && prevVy < -2.0) {
      state.impactSpeed = Math.abs(prevVy);
      state.justLanded = true;
      state.landTimer = Math.min(0.26, state.impactSpeed * 0.025);
    }
    state.y = floorY;
    state.vy = 0;
    state.isGrounded = true;
  } else if (
    state.wasGrounded &&
    state.vy <= 0 &&
    floorY < state.y &&
    state.y - floorY <= 0.56 &&
    (onStairs || prevFloorY - floorY <= 0.56)
  ) {
    // Smooth descent on stairs & gentle slopes without bunny-hopping off step risers
    state.y = floorY;
    state.vy = 0;
    state.isGrounded = true;
  } else if (state.y - floorY > 0.16) {
    state.isGrounded = false;
  }

  // Visual Y smoothing eliminates sudden vertical popping when climbing stepped risers
  const stepJump = Math.abs(state.y - state.visualY);
  const yLambda = onStairs || stepJump < 0.65 ? 20.0 : 38.0;
  state.visualY = state.visualY + (state.y - state.visualY) * (1 - Math.exp(-yLambda * dt));
  if (Math.abs(state.y - state.visualY) < 0.002) {
    state.visualY = state.y;
  }

  // Planar displacement speed & character orientation
  const stepDist = Math.hypot(dxStep, dzStep);
  state.planarSpeed = dt > 1e-5 ? stepDist / dt : 0;

  if (state.planarSpeed > 0.18) {
    const moveYaw = Math.atan2(-dxStep, -dzStep);
    const turnDiff = Math.abs(shortestAngleDiff(state.characterYaw, moveYaw));
    state.turningIntensity = clamp(turnDiff / Math.PI, 0, 1);
    state.characterYaw = dampAngle(state.characterYaw, moveYaw, 13.5, dt);
  } else {
    state.turningIntensity = Math.max(0, state.turningIntensity - dt * 5);
  }

  state.surface = detectSurfaceAt(state.x, state.z);

  // Stride distance & synced footstep trigger
  if (state.isGrounded && state.planarSpeed > 0.35) {
    state.strideDist += stepDist;
    const strideThreshold =
      targetGait === 'sprint'
        ? 1.92
        : targetGait === 'run'
          ? 1.52
          : targetGait === 'crouch'
            ? 1.05
            : 1.24;
    if (state.strideDist >= strideThreshold) {
      state.strideDist -= strideThreshold;
      state.stepAudioTriggered = true;
    }
  } else if (state.planarSpeed <= 0.1) {
    state.strideDist = 0;
  }

  // Classify gait strictly from physics velocity & ground contact
  if (!state.isGrounded) {
    state.gait = state.vy > 0.5 ? 'jump' : 'fall';
  } else if (state.landTimer > 0 && state.planarSpeed < 0.8) {
    state.gait = 'land';
  } else if (state.isCrouching) {
    state.gait = 'crouch';
  } else if (state.planarSpeed < 0.28) {
    state.gait = 'idle';
  } else if (state.planarSpeed < input.moveSpeedSetting * 0.56) {
    state.gait = 'walk';
  } else if (state.planarSpeed < input.moveSpeedSetting * 1.12) {
    state.gait = 'run';
  } else {
    state.gait = 'sprint';
  }

  return state;
}
