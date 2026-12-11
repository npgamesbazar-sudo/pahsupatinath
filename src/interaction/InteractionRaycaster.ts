import * as THREE from 'three';
import type { WorldCollider } from '../types/explorer';
import type { InteractableObject } from './InteractableObject';

const _rayCenter = new THREE.Vector2(0, 0);
const _camForward = new THREE.Vector3();
const _toTarget = new THREE.Vector3();

/**
 * Checks whether a 2D line segment from (ax, az) to (bx, bz) crosses an oriented rectangle (AABB collider).
 * Shrinks half-extents slightly by margin so surface-mounted doors/plaques/bells on a wall face are reachable from outside!
 */
export function segmentIntersectsOrientedBox(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
  halfW: number,
  halfD: number,
  rotRad: number,
  insetMargin = 0.35,
): boolean {
  const hw = Math.max(0.05, halfW - insetMargin);
  const hd = Math.max(0.05, halfD - insetMargin);
  const cosR = Math.cos(-rotRad);
  const sinR = Math.sin(-rotRad);

  const dax = ax - cx;
  const daz = az - cz;
  const lax = dax * cosR - daz * sinR;
  const laz = dax * sinR + daz * cosR;

  const dbx = bx - cx;
  const dbz = bz - cz;
  const lbx = dbx * cosR - dbz * sinR;
  const lbz = dbx * sinR + dbz * cosR;

  const dx = lbx - lax;
  const dz = lbz - laz;

  let tMin = 0;
  let tMax = 1;

  if (Math.abs(dx) < 1e-8) {
    if (lax < -hw || lax > hw) return false;
  } else {
    const inv = 1 / dx;
    let t1 = (-hw - lax) * inv;
    let t2 = (hw - lax) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }

  if (Math.abs(dz) < 1e-8) {
    if (laz < -hd || laz > hd) return false;
  } else {
    const inv = 1 / dz;
    let t1 = (-hd - laz) * inv;
    let t2 = (hd - laz) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }

  // Only count genuine crossing into the interior wall volume before arriving at the surface
  return tMin < 0.94 && tMax > 0.02;
}

/**
 * Prevents interacting through solid sanctuary walls, courtyard buildings, and perimeter brick masonry.
 */
export function isInteractionLineBlocked(
  playerX: number,
  playerY: number,
  playerZ: number,
  targetX: number,
  targetY: number,
  targetZ: number,
  colliders: ReadonlyArray<WorldCollider>,
): boolean {
  const eyeY = playerY + 1.45;
  for (let i = 0; i < colliders.length; i++) {
    const col = colliders[i];
    if (col.kind !== 'aabb') continue;
    // Skip low pedestals, bridge rails, and open slender frames
    if (
      col.id.startsWith('bridge-rail-') ||
      col.id === 'nandi-pedestal' ||
      col.id.startsWith('gate-')
    ) {
      continue;
    }
    if (col.maxY !== undefined && Math.min(eyeY, targetY) > col.maxY) continue;
    if (col.minY !== undefined && Math.max(eyeY, targetY) < col.minY) continue;

    if (
      segmentIntersectsOrientedBox(
        playerX,
        playerZ,
        targetX,
        targetZ,
        col.x,
        col.z,
        col.halfW ?? 1,
        col.halfD ?? 1,
        col.rotRad ?? 0,
        0.38,
      )
    ) {
      return true;
    }
  }
  return false;
}

export interface RaycastResolution {
  target: InteractableObject | null;
  distanceM: number;
  viaCrosshair: boolean;
}

/**
 * Zero-GC hybrid crosshair raycaster + line-of-sight proximity detector for Phase 9 interactables.
 */
export class InteractionRaycaster {
  private readonly raycaster = new THREE.Raycaster();
  private readonly objectByTarget = new Map<THREE.Object3D, InteractableObject>();
  private readonly targetMeshes: THREE.Object3D[] = [];

  public registerTarget(obj: InteractableObject): void {
    this.objectByTarget.set(obj.rayTarget, obj);
    if (!this.targetMeshes.includes(obj.rayTarget)) {
      this.targetMeshes.push(obj.rayTarget);
    }
  }

  public unregisterTarget(obj: InteractableObject): void {
    this.objectByTarget.delete(obj.rayTarget);
    const idx = this.targetMeshes.indexOf(obj.rayTarget);
    if (idx !== -1) {
      this.targetMeshes.splice(idx, 1);
    }
  }

  public detectTarget(
    camera: THREE.Camera | null,
    playerX: number,
    playerY: number,
    playerZ: number,
    playerYaw: number,
    interactionDistance: number,
    objects: ReadonlyArray<InteractableObject>,
    staticColliders: ReadonlyArray<WorldCollider>,
  ): RaycastResolution {
    // 1. Direct crosshair center raycast against lightweight interactable targets
    if (camera && this.targetMeshes.length > 0) {
      // Extend ray far enough to account for 3rd-person camera pullback behind player
      const camDistToPlayer = Math.hypot(
        camera.position.x - playerX,
        camera.position.z - playerZ,
      );
      this.raycaster.near = 0.2;
      this.raycaster.far = interactionDistance + camDistToPlayer + 1.8;
      this.raycaster.setFromCamera(_rayCenter, camera);
      const hits = this.raycaster.intersectObjects(this.targetMeshes, false);

      for (let i = 0; i < hits.length; i++) {
        const hitObj = this.objectByTarget.get(hits[i].object);
        if (!hitObj || !hitObj.enabled) continue;

        const playerDist = Math.hypot(hitObj.worldX - playerX, hitObj.worldZ - playerZ);
        if (playerDist > interactionDistance + hitObj.radius * 0.45) continue;

        if (
          isInteractionLineBlocked(
            playerX,
            playerY,
            playerZ,
            hitObj.worldX,
            hitObj.worldY,
            hitObj.worldZ,
            staticColliders,
          )
        ) {
          continue;
        }

        return {
          target: hitObj,
          distanceM: playerDist,
          viaCrosshair: true,
        };
      }
    }

    // 2. Fallback: forward-cone + close-proximity scan (works naturally in 3P & near bells/gates/boards)
    if (camera) {
      camera.getWorldDirection(_camForward);
    } else {
      _camForward.set(-Math.sin(playerYaw), 0, -Math.cos(playerYaw));
    }
    const fwdX = _camForward.x;
    const fwdZ = _camForward.z;
    const fwdLen = Math.hypot(fwdX, fwdZ) || 1;
    const nx = fwdX / fwdLen;
    const nz = fwdZ / fwdLen;

    let best: InteractableObject | null = null;
    let bestScore = Infinity;
    let bestDist = Infinity;

    for (let i = 0; i < objects.length; i++) {
      const obj = objects[i];
      if (!obj.enabled) continue;

      const dx = obj.worldX - playerX;
      const dz = obj.worldZ - playerZ;
      const dist = Math.hypot(dx, dz);
      const effectiveDist = Math.max(0, dist - obj.radius * 0.45);
      if (effectiveDist > interactionDistance) continue;

      const dirDot = dist > 0.05 ? (dx / dist) * nx + (dz / dist) * nz : 1.0;
      // Allow wider angle when very close (< 1.8m), narrower cone further out
      const minDot = dist < 1.8 ? -0.15 : 0.35;
      if (dirDot < minDot) continue;

      if (
        isInteractionLineBlocked(
          playerX,
          playerY,
          playerZ,
          obj.worldX,
          obj.worldY,
          obj.worldZ,
          staticColliders,
        )
      ) {
        continue;
      }

      const score = dist - dirDot * 1.15;
      if (score < bestScore) {
        bestScore = score;
        bestDist = dist;
        best = obj;
      }
    }

    return {
      target: best,
      distanceM: bestDist,
      viaCrosshair: false,
    };
  }

  public dispose(): void {
    this.objectByTarget.clear();
    this.targetMeshes.length = 0;
  }
}
