import * as THREE from 'three';
import {
  EYE_HEIGHT_CROUCH,
  EYE_HEIGHT_SIT,
  EYE_HEIGHT_STAND,
  type PlayerPhysicsState,
} from '../physics/PlayerPhysicsController';
import type { CameraMode, WorldCollider } from '../types/explorer';
import { clamp, groundHeightAt } from '../world/terrainMath';

export const BASE_CAMERA_FOV = 65;
export const RUN_CAMERA_FOV = 67.5;
export const SPRINT_CAMERA_FOV = 72;

export const MIN_THIRD_PERSON_DIST = 2.2;
export const MAX_THIRD_PERSON_DIST = 6.5;

const _fpPos = new THREE.Vector3();
const _tpPos = new THREE.Vector3();
const _tpLook = new THREE.Vector3();

function isPointInsideCollider(
  x: number,
  y: number,
  z: number,
  padding: number,
  colliders: ReadonlyArray<WorldCollider>,
): boolean {
  for (const col of colliders) {
    if (col.minY !== undefined && y < col.minY - 0.3) continue;
    if (col.maxY !== undefined && y > col.maxY + 0.3) continue;

    if (col.kind === 'circle') {
      const r = (col.radius ?? 0.5) + padding;
      const dx = x - col.x;
      const dz = z - col.z;
      if (dx * dx + dz * dz < r * r) return true;
    } else {
      const hw = (col.halfW ?? 1) + padding;
      const hd = (col.halfD ?? 1) + padding;
      const rot = col.rotRad ?? 0;
      const cosR = Math.cos(-rot);
      const sinR = Math.sin(-rot);
      const relX = x - col.x;
      const relZ = z - col.z;
      const lx = relX * cosR - relZ * sinR;
      const lz = relX * sinR + relZ * cosR;
      if (Math.abs(lx) < hw && Math.abs(lz) < hd) return true;
    }
  }
  return false;
}

export interface ThirdPersonCameraSample {
  camX: number;
  camY: number;
  camZ: number;
  pivotX: number;
  pivotY: number;
  pivotZ: number;
  effectiveDist: number;
  collided: boolean;
}

/**
 * Computes collision-safe third-person camera coordinates around the player's shoulder/head pivot.
 * Exported as pure math so unit tests can verify wall, pillar, and ground pull-in deterministically.
 */
export function computeThirdPersonCameraPosition(
  playerX: number,
  playerVisualY: number,
  playerZ: number,
  yaw: number,
  pitch: number,
  desiredDistance: number,
  eyeHeight: number,
  colliders: ReadonlyArray<WorldCollider>,
  dynamicColliders?: ReadonlyArray<WorldCollider>,
): ThirdPersonCameraSample {
  const dist = clamp(desiredDistance, MIN_THIRD_PERSON_DIST, MAX_THIRD_PERSON_DIST);
  const clampedPitch = clamp(pitch, -1.05, 1.12);

  // Subtle right-shoulder offset so the explorer frames slightly left of screen center
  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);
  const shoulderOffset = 0.36;

  const pivotX = playerX + rightX * shoulderOffset;
  const pivotY = playerVisualY + Math.max(0.95, eyeHeight - 0.14);
  const pivotZ = playerZ + rightZ * shoulderOffset;

  // Direction pointing from pivot toward camera (opposite look forward)
  const cosP = Math.cos(clampedPitch);
  const backX = Math.sin(yaw) * cosP;
  const backY = -Math.sin(clampedPitch);
  const backZ = Math.cos(yaw) * cosP;

  const stepSize = 0.22;
  const steps = Math.max(4, Math.ceil(dist / stepSize));
  let safeDist = dist;
  let collided = false;

  for (let i = 1; i <= steps; i++) {
    const d = (i / steps) * dist;
    const sx = pivotX + backX * d;
    const sy = pivotY + backY * d;
    const sz = pivotZ + backZ * d;

    const floorAtCam = groundHeightAt(sx, sz, pivotY) + 0.32;
    const hitStatic = isPointInsideCollider(sx, sy, sz, 0.28, colliders);
    const hitDynamic = dynamicColliders ? isPointInsideCollider(sx, sy, sz, 0.28, dynamicColliders) : false;

    if (sy < floorAtCam || hitStatic || hitDynamic) {
      safeDist = Math.max(0.75, ((i - 1) / steps) * dist);
      collided = true;
      break;
    }
  }

  let camX = pivotX + backX * safeDist;
  let camY = pivotY + backY * safeDist;
  let camZ = pivotZ + backZ * safeDist;

  const minTerrainY = groundHeightAt(camX, camZ, pivotY) + 0.35;
  if (camY < minTerrainY) {
    camY = minTerrainY;
    collided = true;
  }

  return {
    camX,
    camY,
    camZ,
    pivotX,
    pivotY,
    pivotZ,
    effectiveDist: safeDist,
    collided,
  };
}

/**
 * Manages smooth switching and damping between First-Person (eye-level + optional head bob)
 * and Third-Person (orbit follow + scroll zoom + collision pull-in) camera modes.
 */
export class PlayerCameraRig {
  private mode: CameraMode = 'first-person';
  private cameraBlend = 0; // 0 = first-person, 1 = third-person
  private currentEyeHeight = EYE_HEIGHT_STAND;
  private currentFov = BASE_CAMERA_FOV;
  private smoothedThirdDist = 3.6;
  private targetThirdDist = 3.6;

  public setMode(mode: CameraMode, immediate = false): void {
    this.mode = mode;
    if (immediate) {
      this.cameraBlend = mode === 'third-person' ? 1 : 0;
    }
  }

  public getMode(): CameraMode {
    return this.mode;
  }

  public getCameraBlend(): number {
    return this.cameraBlend;
  }

  public setTargetDistance(distance: number): void {
    this.targetThirdDist = clamp(distance, MIN_THIRD_PERSON_DIST, MAX_THIRD_PERSON_DIST);
  }

  public getTargetDistance(): number {
    return this.targetThirdDist;
  }

  public snapToState(state: PlayerPhysicsState): void {
    this.currentEyeHeight = state.isSitting
      ? EYE_HEIGHT_SIT
      : state.isCrouching
        ? EYE_HEIGHT_CROUCH
        : EYE_HEIGHT_STAND;
    this.cameraBlend = this.mode === 'third-person' ? 1 : 0;
    this.smoothedThirdDist = this.targetThirdDist;
  }

  /**
   * Updates camera transform, FOV ramp, and collision pull-in without per-frame allocations.
   */
  public update(
    camera: THREE.PerspectiveCamera,
    state: PlayerPhysicsState,
    pitch: number,
    headBobEnabled: boolean,
    colliders: ReadonlyArray<WorldCollider>,
    dynamicColliders: ReadonlyArray<WorldCollider> | undefined,
    dt: number,
  ): boolean {
    const targetBlend = this.mode === 'third-person' ? 1 : 0;
    this.cameraBlend = THREE.MathUtils.damp(this.cameraBlend, targetBlend, 11.0, dt);
    if (Math.abs(this.cameraBlend - targetBlend) < 0.002) {
      this.cameraBlend = targetBlend;
    }

    const desiredEye = state.isSitting
      ? EYE_HEIGHT_SIT
      : state.isCrouching
        ? EYE_HEIGHT_CROUCH
        : EYE_HEIGHT_STAND;
    this.currentEyeHeight = THREE.MathUtils.damp(this.currentEyeHeight, desiredEye, 14.0, dt);

    // Optional stride-synced head bob only in first-person
    const bobAmp =
      headBobEnabled && state.isGrounded && state.planarSpeed > 0.4 && this.cameraBlend < 0.5
        ? Math.sin(state.strideDist * 4.2) * Math.min(0.055, state.planarSpeed * 0.0068) * (1 - this.cameraBlend)
        : 0;

    _fpPos.set(state.x, state.visualY + this.currentEyeHeight + bobAmp, state.z);

    // Compute collision-safe third-person camera sample
    const tp = computeThirdPersonCameraPosition(
      state.x,
      state.visualY,
      state.z,
      state.yaw,
      pitch,
      this.targetThirdDist,
      this.currentEyeHeight,
      colliders,
      dynamicColliders,
    );
    this.smoothedThirdDist = THREE.MathUtils.damp(this.smoothedThirdDist, tp.effectiveDist, 18.0, dt);

    const distRatio = tp.effectiveDist > 0.001 ? this.smoothedThirdDist / tp.effectiveDist : 1;
    _tpPos.set(
      tp.pivotX + (tp.camX - tp.pivotX) * distRatio,
      tp.pivotY + (tp.camY - tp.pivotY) * distRatio,
      tp.pivotZ + (tp.camZ - tp.pivotZ) * distRatio,
    );
    _tpLook.set(tp.pivotX, tp.pivotY + 0.08, tp.pivotZ);

    if (this.cameraBlend <= 0.002) {
      camera.position.copy(_fpPos);
      camera.rotation.set(pitch, state.yaw, 0, 'YXZ');
    } else if (this.cameraBlend >= 0.998) {
      camera.position.copy(_tpPos);
      camera.lookAt(_tpLook);
    } else {
      camera.position.lerpVectors(_fpPos, _tpPos, this.cameraBlend);
      // Smoothly slerp/blend look rotation across FP -> TP transition
      const lookYaw = state.yaw;
      const lookPitch = THREE.MathUtils.lerp(pitch, Math.atan2(_tpLook.y - _tpPos.y, Math.hypot(_tpLook.x - _tpPos.x, _tpLook.z - _tpPos.z)), this.cameraBlend);
      camera.rotation.set(lookPitch, lookYaw, 0, 'YXZ');
    }

    // Dynamic FOV ramp by movement gait
    const targetFov =
      state.gait === 'sprint'
        ? SPRINT_CAMERA_FOV
        : state.gait === 'run'
          ? RUN_CAMERA_FOV
          : BASE_CAMERA_FOV;
    this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 7.5, dt);
    if (Math.abs(camera.fov - this.currentFov) > 0.02) {
      camera.fov = this.currentFov;
      camera.updateProjectionMatrix();
      return true;
    }
    return false;
  }
}
