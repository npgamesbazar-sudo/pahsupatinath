import type { WorldCollider } from '../types/explorer';
import { clamp, queryBagmatiRiver, resolveWorldCollision } from '../world/terrainMath';
import { isRestrictedNpcZone } from './WaypointManager';

export interface NpcAgentKinematics {
  id: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
  isBridgeNode?: boolean;
}

export interface SteeringInput {
  selfId: string;
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  desiredSpeed: number;
  playerX: number;
  playerZ: number;
  neighbors: readonly NpcAgentKinematics[];
  isBridgePath?: boolean;
}

export interface SteeringOutput {
  vx: number;
  vz: number;
  speed: number;
  targetYaw: number;
  arrived: boolean;
}

/**
 * Shortest signed angular difference (target - current) wrapped to [-PI, PI].
 */
export function shortestAngleDiff(current: number, target: number): number {
  let diff = (target - current) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Smoothly moves angle toward target by at most maxRate * dt.
 */
export function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  const diff = shortestAngleDiff(current, target);
  const t = 1 - Math.exp(-lambda * dt);
  return current + diff * t;
}

/**
 * Computes steering velocity combining waypoint seeking, NPC-to-NPC separation,
 * and gentle avoidance around the player.
 */
export function computeNpcSteering(input: SteeringInput): SteeringOutput {
  const dx = input.targetX - input.x;
  const dz = input.targetZ - input.z;
  const dist = Math.hypot(dx, dz);

  if (dist < 0.42) {
    return {
      vx: 0,
      vz: 0,
      speed: 0,
      targetYaw: Math.atan2(-dx, -dz),
      arrived: true,
    };
  }

  let dirX = dx / dist;
  let dirZ = dz / dist;

  // NPC-to-NPC separation
  let sepX = 0;
  let sepZ = 0;
  const minSep = 1.05;
  for (const other of input.neighbors) {
    if (other.id === input.selfId) continue;
    const ox = input.x - other.x;
    const oz = input.z - other.z;
    const dSq = ox * ox + oz * oz;
    if (dSq > 1e-5 && dSq < minSep * minSep) {
      const d = Math.sqrt(dSq);
      const strength = ((minSep - d) / minSep) * 1.45;
      sepX += (ox / d) * strength;
      sepZ += (oz / d) * strength;
    }
  }

  // Player personal space avoidance (yield gently so NPC doesn't walk into camera)
  const px = input.x - input.playerX;
  const pz = input.z - input.playerZ;
  const pDistSq = px * px + pz * pz;
  const playerYieldDist = 1.45;
  let speedScale = 1.0;
  if (pDistSq > 1e-5 && pDistSq < playerYieldDist * playerYieldDist) {
    const pDist = Math.sqrt(pDistSq);
    const yieldWeight = ((playerYieldDist - pDist) / playerYieldDist) * 1.65;
    sepX += (px / pDist) * yieldWeight;
    sepZ += (pz / pDist) * yieldWeight;
    if (pDist < 0.95) {
      speedScale = 0.25;
    }
  }

  dirX += sepX;
  dirZ += sepZ;
  const len = Math.hypot(dirX, dirZ) || 1;
  dirX /= len;
  dirZ /= len;

  // Gentle arrival slow-down inside 1.3m
  if (dist < 1.3) {
    speedScale = Math.min(speedScale, clamp(dist / 1.3, 0.35, 1.0));
  }

  const speed = input.desiredSpeed * speedScale;
  const vx = dirX * speed;
  const vz = dirZ * speed;
  const targetYaw = Math.atan2(-vx, -vz);

  return {
    vx,
    vz,
    speed,
    targetYaw,
    arrived: false,
  };
}

/**
 * Resolves static world collisions and river/restricted-zone boundaries for an NPC step.
 */
export function resolveNpcStep(
  prevX: number,
  prevZ: number,
  nextX: number,
  nextZ: number,
  npcY: number,
  npcRadius: number,
  colliders: WorldCollider[],
  allowBridgeWaterOverlap: boolean,
): { x: number; z: number } {
  const resolved = resolveWorldCollision(nextX, nextZ, npcY, npcRadius, colliders);
  let rx = resolved.x;
  let rz = resolved.z;

  if (isRestrictedNpcZone(rx, rz)) {
    return { x: prevX, z: prevZ };
  }

  if (!allowBridgeWaterOverlap) {
    const river = queryBagmatiRiver(rx, rz);
    if (river.dist < river.halfWidth + 0.55) {
      const awayX = rx - river.closestX;
      const awayZ = rz - river.closestZ;
      const d = Math.hypot(awayX, awayZ) || 1;
      const safeDist = river.halfWidth + 0.6;
      rx = river.closestX + (awayX / d) * safeDist;
      rz = river.closestZ + (awayZ / d) * safeDist;
    }
  }

  return { x: rx, z: rz };
}

/**
 * Smooth circle-vs-circle push separating the player capsule from nearby NPCs.
 */
export function resolvePlayerNpcCollision(
  playerX: number,
  playerZ: number,
  playerRadius: number,
  npcs: ReadonlyArray<{ x: number; z: number; radius?: number }>,
): { x: number; z: number } {
  let px = playerX;
  let pz = playerZ;

  for (const npc of npcs) {
    const npcR = npc.radius ?? 0.36;
    const minDist = playerRadius + npcR;
    const dx = px - npc.x;
    const dz = pz - npc.z;
    const distSq = dx * dx + dz * dz;
    if (distSq < minDist * minDist) {
      const dist = Math.sqrt(distSq);
      if (dist > 1e-4) {
        const push = minDist - dist;
        px += (dx / dist) * push;
        pz += (dz / dist) * push;
      } else {
        px += minDist;
      }
    }
  }

  return { x: px, z: pz };
}
