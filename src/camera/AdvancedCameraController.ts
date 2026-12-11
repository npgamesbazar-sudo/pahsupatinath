import * as THREE from 'three';
import { PASHUPATI_BOUNDS } from '../geo/pashupatiData';
import type { PlayerPhysicsState } from '../physics/PlayerPhysicsController';
import type { CameraMode, WorldCollider } from '../types/explorer';
import { clamp, groundHeightAt } from '../world/terrainMath';
import {
  CINEMATIC_PATHS,
  CINEMATIC_PRESETS,
  evaluateCinematicPath,
  type CinematicPathSpec,
  type CinematicPreset,
} from './CameraPresets';
import type { CameraOpticalSettings, ReplayCameraAngle } from './CameraSettingsTypes';
import type { ReplayFrame } from './CinematicReplayBuffer';
import { BASE_CAMERA_FOV, PlayerCameraRig } from './PlayerCameraRig';

export interface FreeCameraFlightInput {
  forward: number;
  right: number;
  upDown: number;
  fastHeld: boolean;
  slowHeld: boolean;
  yaw: number;
  pitch: number;
  baseSpeed: number;
  dt: number;
  colliders: ReadonlyArray<WorldCollider>;
  dynamicColliders?: ReadonlyArray<WorldCollider>;
}

export interface CinematicRuntimeSnapshot {
  activePresetId: string | null;
  activePathId: string | null;
  pathTitle: string;
  pathCaption: string;
  pathPaused: boolean;
  pathProgress01: number;
  pathElapsedSec: number;
  pathDurationSec: number;
}

const _camPos = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();
const _replayPos = new THREE.Vector3();
const _replayTarget = new THREE.Vector3();

/**
 * Resolves free/photography camera coordinates so the lens never clips below terrain
 * or into solid architectural colliders.
 */
export function resolveFreeCameraCollision(
  prevX: number,
  prevY: number,
  prevZ: number,
  nextX: number,
  nextY: number,
  nextZ: number,
  colliders: ReadonlyArray<WorldCollider>,
  dynamicColliders?: ReadonlyArray<WorldCollider>,
): { x: number; y: number; z: number } {
  let x = clamp(nextX, PASHUPATI_BOUNDS.minX + 4, PASHUPATI_BOUNDS.maxX - 4);
  let z = clamp(nextZ, PASHUPATI_BOUNDS.minZ + 4, PASHUPATI_BOUNDS.maxZ - 4);
  const floorY = groundHeightAt(x, z) + 0.45;
  const maxCeilY = floorY + 110;
  const y = clamp(nextY, floorY, maxCeilY);

  const pushRadius = 0.42;
  const checkLists = dynamicColliders && dynamicColliders.length > 0
    ? [colliders, dynamicColliders]
    : [colliders];

  for (const list of checkLists) {
    for (const col of list) {
      if (col.minY !== undefined && y < col.minY - 0.35) continue;
      if (col.maxY !== undefined && y > col.maxY + 0.35) continue;
      // Allow aerial photography cleanly above typical shrine/building roofs (> ground + 11m)
      const localFloor = groundHeightAt(col.x, col.z);
      if (col.maxY === undefined && y > localFloor + 11.5) continue;

      if (col.kind === 'circle') {
        const r = (col.radius ?? 0.5) + pushRadius;
        const dx = x - col.x;
        const dz = z - col.z;
        const distSq = dx * dx + dz * dz;
        if (distSq < r * r) {
          if (distSq < 1e-6) {
            x = prevX;
            z = prevZ;
          } else {
            const d = Math.sqrt(distSq);
            const push = r - d;
            x += (dx / d) * push;
            z += (dz / d) * push;
          }
        }
      } else {
        const hw = (col.halfW ?? 1) + pushRadius;
        const hd = (col.halfD ?? 1) + pushRadius;
        const rot = col.rotRad ?? 0;
        const c = Math.cos(-rot);
        const s = Math.sin(-rot);
        const rx = x - col.x;
        const rz = z - col.z;
        const lx = rx * c - rz * s;
        const lz = rx * s + rz * c;
        if (Math.abs(lx) < hw && Math.abs(lz) < hd) {
          const penX = hw - Math.abs(lx);
          const penZ = hd - Math.abs(lz);
          let pushLx = 0;
          let pushLz = 0;
          if (penX < penZ) {
            pushLx = lx >= 0 ? penX : -penX;
          } else {
            pushLz = lz >= 0 ? penZ : -penZ;
          }
          const cw = Math.cos(rot);
          const sw = Math.sin(rot);
          x += pushLx * cw - pushLz * sw;
          z += pushLx * sw + pushLz * cw;
        }
      }
    }
  }

  const finalFloor = groundHeightAt(x, z) + 0.45;
  return { x, y: Math.max(y, finalFloor), z };
}

/**
 * Advanced multi-mode camera controller coordinating:
 * - First-Person & Third-Person (via PlayerCameraRig)
 * - Independent Free & Photography Camera with terrain/building collision
 * - Landmark Cinematic Presets & Spline Paths
 * - Replay Camera Playback Angles
 * - Smooth mode transitions & contextual trauma-based camera shake
 */
export class AdvancedCameraController {
  public readonly rig: PlayerCameraRig;

  private mode: CameraMode = 'first-person';
  private returnMode: 'first-person' | 'third-person' = 'first-person';

  private freePos = new THREE.Vector3(-12.5, 2.2, -11.2);
  private freeVel = new THREE.Vector3();
  private freeYaw = 0;
  private freePitch = 0;

  private activePreset: CinematicPreset | null = null;
  private activePath: CinematicPathSpec | null = null;
  private pathElapsedSec = 0;
  private pathDurationSec = 24;
  private pathPaused = false;
  private pathCaption = '';
  private pathProgress01 = 0;

  private currentFov = BASE_CAMERA_FOV;
  private shakeTrauma = 0;
  private shakePhase = 0;
  private transitionBlend = 1;
  private lastReplayOrbitAngle = 0.65;

  constructor(existingRig?: PlayerCameraRig) {
    this.rig = existingRig ?? new PlayerCameraRig();
  }

  public getMode(): CameraMode {
    return this.mode;
  }

  public getReturnMode(): 'first-person' | 'third-person' {
    return this.returnMode;
  }

  public getCameraBlend(): number {
    if (this.mode === 'first-person') return this.rig.getCameraBlend();
    if (this.mode === 'third-person') return this.rig.getCameraBlend();
    // Show visible player character whenever detached camera is active
    return 1;
  }

  public isDetachedMode(): boolean {
    return this.mode === 'free' || this.mode === 'photography' || this.mode === 'cinematic';
  }

  public addShakeTrauma(amount: number, enabled: boolean): void {
    if (!enabled) return;
    this.shakeTrauma = clamp(this.shakeTrauma + amount, 0, 1);
  }

  public setMode(
    nextMode: CameraMode,
    currentCamera: THREE.PerspectiveCamera,
    state: PlayerPhysicsState,
    playerPitch: number,
  ): void {
    if (nextMode === 'first-person' || nextMode === 'third-person') {
      this.returnMode = nextMode;
      this.rig.setMode(nextMode, false);
      this.activePreset = null;
      this.activePath = null;
      this.pathPaused = false;
      this.mode = nextMode;
      this.transitionBlend = 0.2;
      return;
    }

    if (nextMode === 'free' || nextMode === 'photography') {
      // Seed free/photo camera from current live camera position & orientation
      _camPos.copy(currentCamera.position);
      const safePos = resolveFreeCameraCollision(
        _camPos.x,
        _camPos.y,
        _camPos.z,
        _camPos.x,
        _camPos.y,
        _camPos.z,
        [],
      );
      this.freePos.set(safePos.x, safePos.y, safePos.z);
      this.freeVel.set(0, 0, 0);
      this.freeYaw = this.mode === 'first-person' || this.mode === 'third-person'
        ? state.yaw
        : this.freeYaw;
      this.freePitch = this.mode === 'first-person' || this.mode === 'third-person'
        ? playerPitch
        : this.freePitch;
      if (this.mode === 'cinematic') {
        const euler = new THREE.Euler().setFromQuaternion(currentCamera.quaternion, 'YXZ');
        this.freeYaw = euler.y;
        this.freePitch = clamp(euler.x, -1.35, 1.35);
      }
      this.activePreset = null;
      this.activePath = null;
      this.mode = nextMode;
      return;
    }

    this.mode = 'cinematic';
    this.transitionBlend = 0;
  }

  public getFreePose(): { x: number; y: number; z: number; yaw: number; pitch: number } {
    return {
      x: this.freePos.x,
      y: this.freePos.y,
      z: this.freePos.z,
      yaw: this.freeYaw,
      pitch: this.freePitch,
    };
  }

  public addFreeLook(deltaYaw: number, deltaPitch: number): void {
    this.freeYaw += deltaYaw;
    this.freePitch = clamp(this.freePitch + deltaPitch, -1.38, 1.38);
  }

  public startPreset(
    presetId: string,
    currentCamera: THREE.PerspectiveCamera,
  ): CinematicPreset | null {
    const preset = CINEMATIC_PRESETS.find((p) => p.id === presetId) ?? null;
    if (!preset) return null;
    this.activePath = null;
    this.activePreset = preset;
    this.mode = 'cinematic';
    this.transitionBlend = 0;
    _camPos.copy(currentCamera.position);
    return preset;
  }

  public startPath(pathId: string, durationSec?: number): CinematicPathSpec | null {
    const path = CINEMATIC_PATHS.find((p) => p.id === pathId) ?? CINEMATIC_PATHS[0] ?? null;
    if (!path) return null;
    this.activePreset = null;
    this.activePath = path;
    this.pathElapsedSec = 0;
    this.pathDurationSec = clamp(durationSec ?? path.defaultDurationSec, 6, 90);
    this.pathPaused = false;
    this.pathProgress01 = 0;
    this.pathCaption = path.keyframes[0]?.caption ?? path.title;
    this.mode = 'cinematic';
    this.transitionBlend = 0;
    return path;
  }

  public setPathPaused(paused: boolean): void {
    this.pathPaused = paused;
  }

  public setPathDuration(durationSec: number): void {
    const nextDur = clamp(durationSec, 6, 90);
    if (this.pathDurationSec > 0) {
      this.pathElapsedSec = this.pathProgress01 * nextDur;
    }
    this.pathDurationSec = nextDur;
  }

  public replayActivePath(): void {
    if (!this.activePath) {
      this.startPath(CINEMATIC_PATHS[0].id);
      return;
    }
    this.pathElapsedSec = 0;
    this.pathProgress01 = 0;
    this.pathPaused = false;
    this.mode = 'cinematic';
  }

  public getCinematicSnapshot(): CinematicRuntimeSnapshot {
    return {
      activePresetId: this.activePreset?.id ?? null,
      activePathId: this.activePath?.id ?? null,
      pathTitle: this.activePath?.title ?? this.activePreset?.label ?? '',
      pathCaption: this.pathCaption || this.activePreset?.description || '',
      pathPaused: this.pathPaused,
      pathProgress01: this.pathProgress01,
      pathElapsedSec: this.pathElapsedSec,
      pathDurationSec: this.pathDurationSec,
    };
  }

  public updateFreeCamera(
    camera: THREE.PerspectiveCamera,
    input: FreeCameraFlightInput,
    optical: CameraOpticalSettings,
  ): boolean {
    const speedMult = input.fastHeld ? 2.35 : input.slowHeld ? 0.38 : 1.0;
    const targetSpeed = optical.freeMoveSpeed * speedMult;

    const cosP = Math.cos(this.freePitch);
    const fwdX = -Math.sin(this.freeYaw) * cosP;
    const fwdY = Math.sin(this.freePitch);
    const fwdZ = -Math.cos(this.freeYaw) * cosP;

    const rightX = Math.cos(this.freeYaw);
    const rightZ = -Math.sin(this.freeYaw);

    let vx = (fwdX * input.forward + rightX * input.right) * targetSpeed;
    let vy = (fwdY * input.forward + input.upDown) * targetSpeed;
    let vz = (fwdZ * input.forward + rightZ * input.right) * targetSpeed;

    const mag = Math.hypot(vx, vy, vz);
    if (mag > targetSpeed && targetSpeed > 0) {
      const s = targetSpeed / mag;
      vx *= s;
      vy *= s;
      vz *= s;
    }

    const damp = 1 - Math.exp(-12.0 * input.dt);
    this.freeVel.x += (vx - this.freeVel.x) * damp;
    this.freeVel.y += (vy - this.freeVel.y) * damp;
    this.freeVel.z += (vz - this.freeVel.z) * damp;

    const candX = this.freePos.x + this.freeVel.x * input.dt;
    const candY = this.freePos.y + this.freeVel.y * input.dt;
    const candZ = this.freePos.z + this.freeVel.z * input.dt;

    const resolved = resolveFreeCameraCollision(
      this.freePos.x,
      this.freePos.y,
      this.freePos.z,
      candX,
      candY,
      candZ,
      input.colliders,
      input.dynamicColliders,
    );
    this.freePos.set(resolved.x, resolved.y, resolved.z);

    camera.position.copy(this.freePos);
    camera.rotation.set(this.freePitch, this.freeYaw, 0, 'YXZ');

    this.currentFov = THREE.MathUtils.damp(this.currentFov, optical.fov, 14, input.dt);
    if (Math.abs(camera.fov - this.currentFov) > 0.02) {
      camera.fov = this.currentFov;
      camera.updateProjectionMatrix();
      return true;
    }
    return false;
  }

  public updateCinematicCamera(
    camera: THREE.PerspectiveCamera,
    dt: number,
  ): { fovChanged: boolean; pathJustFinished: boolean } {
    let fovChanged = false;
    let pathJustFinished = false;

    if (this.activePath) {
      if (!this.pathPaused) {
        this.pathElapsedSec = Math.min(this.pathDurationSec, this.pathElapsedSec + dt);
      }
      const sample = evaluateCinematicPath(
        this.activePath,
        this.pathElapsedSec,
        this.pathDurationSec,
      );
      this.pathProgress01 = sample.progress01;
      this.pathCaption = sample.caption;

      _camGoalPos.set(sample.camX, sample.camY, sample.camZ);
      _camGoalTarget.set(sample.targetX, sample.targetY, sample.targetZ);

      const alpha = this.transitionBlend < 0.99 ? 1 - Math.exp(-5.5 * dt) : 1 - Math.exp(-10 * dt);
      this.transitionBlend = Math.min(1, this.transitionBlend + dt * 1.6);
      camera.position.lerp(_camGoalPos, alpha);
      _camTarget.lerp(_camGoalTarget, Math.max(alpha, 0.25));
      camera.lookAt(_camTarget);

      this.currentFov = THREE.MathUtils.damp(this.currentFov, sample.fov, 8, dt);
      if (Math.abs(camera.fov - this.currentFov) > 0.02) {
        camera.fov = this.currentFov;
        camera.updateProjectionMatrix();
        fovChanged = true;
      }

      if (sample.finished && !this.pathPaused) {
        pathJustFinished = true;
      }
      return { fovChanged, pathJustFinished };
    }

    if (this.activePreset) {
      const p = this.activePreset;
      _camGoalPos.set(p.camX, p.camY, p.camZ);
      _camGoalTarget.set(p.targetX, p.targetY, p.targetZ);
      const posAlpha = 1 - Math.exp(-4.5 * dt);
      if (this.transitionBlend < 0.02) {
        _camTarget.copy(_camGoalTarget);
      }
      this.transitionBlend = Math.min(1, this.transitionBlend + dt);
      camera.position.lerp(_camGoalPos, posAlpha);
      _camTarget.lerp(_camGoalTarget, posAlpha);
      camera.lookAt(_camTarget);

      this.currentFov = THREE.MathUtils.damp(this.currentFov, p.fov, 6.5, dt);
      if (Math.abs(camera.fov - this.currentFov) > 0.02) {
        camera.fov = this.currentFov;
        camera.updateProjectionMatrix();
        fovChanged = true;
      }
    }

    return { fovChanged, pathJustFinished };
  }

  public updateReplayCamera(
    camera: THREE.PerspectiveCamera,
    frame: ReplayFrame,
    angle: ReplayCameraAngle,
    colliders: ReadonlyArray<WorldCollider>,
    dt: number,
  ): boolean {
    let desiredX = frame.camX;
    let desiredY = frame.camY;
    let desiredZ = frame.camZ;
    let targetFov = frame.fov;

    if (angle === 'recorded') {
      camera.position.set(frame.camX, frame.camY, frame.camZ);
      camera.rotation.set(frame.camPitch, frame.yaw, 0, 'YXZ');
    } else {
      if (angle === 'orbit') {
        this.lastReplayOrbitAngle += dt * 0.42;
        const radius = 5.4;
        desiredX = frame.x + Math.cos(this.lastReplayOrbitAngle) * radius;
        desiredZ = frame.z + Math.sin(this.lastReplayOrbitAngle) * radius;
        desiredY = frame.visualY + 2.6;
        targetFov = 54;
      } else if (angle === 'chase') {
        const backX = Math.sin(frame.characterYaw);
        const backZ = Math.cos(frame.characterYaw);
        desiredX = frame.x + backX * 4.4;
        desiredZ = frame.z + backZ * 4.4;
        desiredY = frame.visualY + 2.35;
        targetFov = 60;
      } else {
        // aerial
        const backX = Math.sin(frame.characterYaw + 0.55);
        const backZ = Math.cos(frame.characterYaw + 0.55);
        desiredX = frame.x + backX * 11.5;
        desiredZ = frame.z + backZ * 11.5;
        desiredY = frame.visualY + 8.8;
        targetFov = 50;
      }

      const safe = resolveFreeCameraCollision(
        camera.position.x,
        camera.position.y,
        camera.position.z,
        desiredX,
        desiredY,
        desiredZ,
        colliders,
      );
      _replayPos.set(safe.x, safe.y, safe.z);
      _replayTarget.set(frame.x, frame.visualY + 1.25, frame.z);

      const alpha = 1 - Math.exp(-10 * dt);
      camera.position.lerp(_replayPos, alpha);
      camera.lookAt(_replayTarget);
    }

    this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 9, dt);
    if (Math.abs(camera.fov - this.currentFov) > 0.02) {
      camera.fov = this.currentFov;
      camera.updateProjectionMatrix();
      return true;
    }
    return false;
  }

  public updateGameplayCamera(
    camera: THREE.PerspectiveCamera,
    state: PlayerPhysicsState,
    pitch: number,
    headBobEnabled: boolean,
    colliders: ReadonlyArray<WorldCollider>,
    dynamicColliders: ReadonlyArray<WorldCollider> | undefined,
    shakeEnabled: boolean,
    dt: number,
  ): boolean {
    if (state.justLanded && state.impactSpeed > 5.2) {
      this.addShakeTrauma(clamp((state.impactSpeed - 4.5) * 0.08, 0.08, 0.35), shakeEnabled);
    }

    const fovChanged = this.rig.update(
      camera,
      state,
      pitch,
      headBobEnabled,
      colliders,
      dynamicColliders,
      dt,
    );
    this.currentFov = camera.fov;

    if (shakeEnabled && this.shakeTrauma > 0.002) {
      const mag = this.shakeTrauma * this.shakeTrauma * 0.026;
      this.shakePhase += dt * 42;
      camera.rotation.z += Math.sin(this.shakePhase * 1.3) * mag;
      camera.rotation.x += Math.cos(this.shakePhase * 1.7) * mag * 0.7;
      this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 1.8);
    } else {
      this.shakeTrauma = 0;
    }

    return fovChanged;
  }
}
