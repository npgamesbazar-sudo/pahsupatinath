import * as THREE from 'three';
import type {
  HeritageInfoCard,
  InteractableCategory,
  JournalSectionId,
  WorldCollider,
  WorldInfoBoardData,
} from '../types/explorer';
import type { GateSpec } from './InteractionRegistry';

export interface BellRuntimeState {
  swingAngle: number;
  swingVelocity: number;
  maxSwingRad: number;
  pitch: number;
  deepTone: boolean;
  scale: number;
  pivot: THREE.Group;
}

export interface WheelRuntimeState {
  spinAngle: number;
  spinVelocity: number;
  cylinders: THREE.Object3D[];
}

export interface GateRuntimeState {
  spec: GateSpec;
  isOpen: boolean;
  openProgress: number; // 0 = closed, 1 = open
  leafLeftPivot: THREE.Group;
  leafRightPivot: THREE.Group;
  blockReason?: string;
}

export interface LockedDoorRuntimeState {
  rattleTimer: number;
  reasonMessage: string;
  targetGroup: THREE.Object3D | null;
  baseRotY: number;
}

export interface LampRuntimeState {
  isLit: boolean;
  flameMesh: THREE.Mesh | null;
  glowHalo: THREE.Mesh | null;
  flickerPhase: number;
}

export interface InteractableInit {
  id: string;
  category: InteractableCategory;
  title: string;
  subtitle: string;
  actionLabel: string;
  worldX: number;
  worldY: number;
  worldZ: number;
  radius: number;
  cooldownSec: number;
  journalSection?: JournalSectionId;
  card?: HeritageInfoCard;
  legacyBoard?: WorldInfoBoardData;
  benchSeatYaw?: number;
  rootGroup: THREE.Group;
  rayTarget: THREE.Mesh;
  highlightMeshes?: THREE.Mesh[];
  bell?: BellRuntimeState;
  wheel?: WheelRuntimeState;
  gate?: GateRuntimeState;
  lockedDoor?: LockedDoorRuntimeState;
  lamp?: LampRuntimeState;
}

/**
 * Pure damped pendulum step for suspended temple bells.
 * Clamps extreme angles and settles gracefully to zero velocity at rest.
 */
export function stepBellPendulum(
  angle: number,
  velocity: number,
  dt: number,
  scale = 1.0,
): { angle: number; velocity: number } {
  if (Math.abs(angle) < 1e-4 && Math.abs(velocity) < 1e-4) {
    return { angle: 0, velocity: 0 };
  }
  const gravityOverLen = 20.5 / Math.max(0.75, scale);
  const damping = 1.55;
  const accel = -gravityOverLen * Math.sin(angle) - damping * velocity;
  let nextVel = velocity + accel * dt;
  let nextAngle = angle + nextVel * dt;

  const maxAngle = 0.62;
  if (nextAngle > maxAngle) {
    nextAngle = maxAngle;
    nextVel = -Math.abs(nextVel) * 0.35;
  } else if (nextAngle < -maxAngle) {
    nextAngle = -maxAngle;
    nextVel = Math.abs(nextVel) * 0.35;
  }

  if (Math.abs(nextAngle) < 0.002 && Math.abs(nextVel) < 0.008) {
    return { angle: 0, velocity: 0 };
  }
  return { angle: nextAngle, velocity: nextVel };
}

/**
 * Pure rotary inertia decay for Himalayan Mani prayer wheels.
 */
export function stepPrayerWheelSpin(
  angle: number,
  velocity: number,
  dt: number,
): { angle: number; velocity: number } {
  if (Math.abs(velocity) < 1e-4) {
    return { angle, velocity: 0 };
  }
  const friction = Math.exp(-1.15 * dt);
  const nextVel = velocity * friction;
  const nextAngle = (angle + nextVel * dt) % (Math.PI * 200);
  if (Math.abs(nextVel) < 0.025) {
    return { angle: nextAngle, velocity: 0 };
  }
  return { angle: nextAngle, velocity: nextVel };
}

/**
 * Pure smooth hinge spring step for double-leaf timber temple gates.
 */
export function stepGateHingeProgress(
  openProgress: number,
  isOpen: boolean,
  dt: number,
): number {
  const target = isOpen ? 1 : 0;
  const blend = 1 - Math.exp(-8.5 * dt);
  const next = openProgress + (target - openProgress) * blend;
  if (Math.abs(target - next) < 0.002) {
    return target;
  }
  return next;
}

/**
 * Pure collision generator for hinged gates & solid gate jamb posts.
 */
export function computeDynamicGateColliders(
  gates: ReadonlyArray<Pick<GateRuntimeState, 'spec' | 'openProgress'>>,
): WorldCollider[] {
  const cols: WorldCollider[] = [];
  for (const g of gates) {
    const spec = g.spec;
    const postCos = Math.cos(spec.rotY);
    const postSin = Math.sin(spec.rotY);
    for (const side of [-1, 1]) {
      cols.push({
        id: `${spec.id}-post-${side}`,
        kind: 'circle',
        x: spec.x + postSin * side * (spec.halfWidth + 0.16),
        z: spec.z + postCos * side * (spec.halfWidth + 0.16),
        radius: 0.28,
      });
    }
    if (g.openProgress < 0.55) {
      cols.push({
        id: `${spec.id}-leaf`,
        kind: 'aabb',
        x: spec.x,
        z: spec.z,
        halfW: 0.24,
        halfD: spec.halfWidth,
        rotRad: -spec.rotY,
      });
    }
  }
  return cols;
}

const _focusTint = new THREE.Color(0x281b07);
const _zeroEmissive = new THREE.Color(0x000000);

export class InteractableObject {
  public readonly id: string;
  public readonly category: InteractableCategory;
  public readonly title: string;
  public readonly subtitle: string;
  public actionLabel: string;
  public readonly worldX: number;
  public readonly worldY: number;
  public readonly worldZ: number;
  public readonly radius: number;
  public readonly cooldownSec: number;
  public readonly journalSection?: JournalSectionId;
  public readonly card?: HeritageInfoCard;
  public readonly legacyBoard?: WorldInfoBoardData;
  public readonly benchSeatYaw?: number;

  public readonly rootGroup: THREE.Group;
  public readonly rayTarget: THREE.Mesh;
  public readonly highlightMeshes: THREE.Mesh[];

  public bell?: BellRuntimeState;
  public wheel?: WheelRuntimeState;
  public gate?: GateRuntimeState;
  public lockedDoor?: LockedDoorRuntimeState;
  public lamp?: LampRuntimeState;

  public enabled = true;
  public cooldownRemaining = 0;
  public isFocused = false;
  public isDiscovered = false;

  private clonedFocusMaterials = false;

  constructor(init: InteractableInit) {
    this.id = init.id;
    this.category = init.category;
    this.title = init.title;
    this.subtitle = init.subtitle;
    this.actionLabel = init.actionLabel;
    this.worldX = init.worldX;
    this.worldY = init.worldY;
    this.worldZ = init.worldZ;
    this.radius = init.radius;
    this.cooldownSec = init.cooldownSec;
    this.journalSection = init.journalSection;
    this.card = init.card;
    this.legacyBoard = init.legacyBoard;
    this.benchSeatYaw = init.benchSeatYaw;
    this.rootGroup = init.rootGroup;
    this.rayTarget = init.rayTarget;
    this.highlightMeshes = init.highlightMeshes ?? [];
    this.bell = init.bell;
    this.wheel = init.wheel;
    this.gate = init.gate;
    this.lockedDoor = init.lockedDoor;
    this.lamp = init.lamp;

    this.rayTarget.userData.interactableId = this.id;
  }

  public setEnabled(next: boolean): void {
    this.enabled = next;
    if (!next) {
      this.setFocused(false);
    }
    this.rayTarget.visible = next;
  }

  public setFocused(focused: boolean): void {
    if (this.isFocused === focused) return;
    this.isFocused = focused;

    if (this.highlightMeshes.length === 0) return;

    if (focused && !this.clonedFocusMaterials) {
      // Clone only focused prop materials once so shared courtyard materials aren't tinted globally
      for (const mesh of this.highlightMeshes) {
        const mat = mesh.material as THREE.MeshStandardMaterial;
        if (mat && typeof mat.clone === 'function' && 'emissive' in mat) {
          const cloned = mat.clone();
          cloned.userData.isInteractionClone = true;
          mesh.material = cloned;
        }
      }
      this.clonedFocusMaterials = true;
    }

    for (const mesh of this.highlightMeshes) {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (mat && 'emissive' in mat && mat.userData?.isInteractionClone) {
        mat.emissive.copy(focused ? _focusTint : _zeroEmissive);
        mat.emissiveIntensity = focused ? 0.55 : 0.0;
      }
    }
  }

  public canTrigger(): boolean {
    return this.enabled && this.cooldownRemaining <= 0;
  }

  public startCooldown(): void {
    this.cooldownRemaining = this.cooldownSec;
  }

  public update(dt: number, elapsed: number): void {
    if (this.cooldownRemaining > 0) {
      this.cooldownRemaining = Math.max(0, this.cooldownRemaining - dt);
    }

    if (this.bell) {
      const res = stepBellPendulum(
        this.bell.swingAngle,
        this.bell.swingVelocity,
        dt,
        this.bell.scale,
      );
      this.bell.swingAngle = res.angle;
      this.bell.swingVelocity = res.velocity;
      this.bell.pivot.rotation.z = res.angle;
    }

    if (this.wheel) {
      const res = stepPrayerWheelSpin(this.wheel.spinAngle, this.wheel.spinVelocity, dt);
      this.wheel.spinAngle = res.angle;
      this.wheel.spinVelocity = res.velocity;
      for (let i = 0; i < this.wheel.cylinders.length; i++) {
        this.wheel.cylinders[i].rotation.y = res.angle + i * 0.35;
      }
    }

    if (this.gate) {
      this.gate.openProgress = stepGateHingeProgress(
        this.gate.openProgress,
        this.gate.isOpen,
        dt,
      );
      const swingAngle = (Math.PI * 92) / 180;
      const angle = this.gate.openProgress * swingAngle;
      this.gate.leafLeftPivot.rotation.y = -angle;
      this.gate.leafRightPivot.rotation.y = angle;
      this.actionLabel = this.gate.isOpen ? 'Close Gate' : 'Open Gate';
    }

    if (this.lockedDoor && this.lockedDoor.rattleTimer > 0) {
      this.lockedDoor.rattleTimer = Math.max(0, this.lockedDoor.rattleTimer - dt);
      if (this.lockedDoor.targetGroup) {
        const rattle =
          this.lockedDoor.rattleTimer > 0
            ? Math.sin(elapsed * 58) * 0.025 * (this.lockedDoor.rattleTimer / 0.32)
            : 0;
        this.lockedDoor.targetGroup.rotation.y = this.lockedDoor.baseRotY + rattle;
      }
    }

    if (this.lamp && this.lamp.flameMesh) {
      this.lamp.flameMesh.visible = this.lamp.isLit;
      if (this.lamp.glowHalo) {
        this.lamp.glowHalo.visible = this.lamp.isLit;
      }
      if (this.lamp.isLit) {
        const pulse = 1 + 0.14 * Math.sin(elapsed * 9.5 + this.lamp.flickerPhase);
        this.lamp.flameMesh.scale.set(1, pulse, 1);
      }
      this.actionLabel = this.lamp.isLit ? 'Inspect Oil Lamp' : 'Kindle Sacred Lamp';
    }
  }

  public dispose(): void {
    this.setFocused(false);
    if (this.clonedFocusMaterials) {
      for (const mesh of this.highlightMeshes) {
        const mat = mesh.material as THREE.Material;
        if (mat?.userData?.isInteractionClone) {
          mat.dispose();
        }
      }
    }
  }
}
