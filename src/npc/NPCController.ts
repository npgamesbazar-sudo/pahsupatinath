import * as THREE from 'three';
import type { NpcBehaviorState, WorldCollider } from '../types/explorer';
import { groundHeightAt } from '../world/terrainMath';
import { createProceduralHumanRig, type ArticulatedHumanRig } from './characterRigBuilder';
import { NPCAnimator } from './NPCAnimator';
import {
  computeNpcSteering,
  dampAngle,
  resolveNpcStep,
  shortestAngleDiff,
  type NpcAgentKinematics,
} from './NPCNavigation';
import type { SpawnedNpcSpec } from './NPCSpawner';
import { GROUP_SPOTS, type WaypointManager, type WaypointNode } from './WaypointManager';

const NPC_RADIUS = 0.36;

export class NPCController {
  public readonly spec: SpawnedNpcSpec;
  public readonly rig: ArticulatedHumanRig;
  public readonly animator: NPCAnimator;

  public x: number;
  public y: number;
  public z: number;
  public vx = 0;
  public vz = 0;
  public yaw: number;
  public state: NpcBehaviorState = 'idle';
  public currentZoneId: WaypointNode['zoneId'];
  public lastGreetTime = -10;

  private pathQueue: WaypointNode[] = [];
  private currentTargetNode: WaypointNode;
  private stateTimer = 0;
  private greetTimer = 0;
  private dialogueCounter = 0;
  private randSeed: number;

  constructor(spec: SpawnedNpcSpec) {
    this.spec = spec;
    this.randSeed = (spec.dialogueSeed * 7919 + 104729) >>> 0;
    this.currentTargetNode = spec.spawnNode;
    this.currentZoneId = spec.spawnNode.zoneId;

    this.x = spec.spawnNode.x + spec.spawnOffsetX;
    this.z = spec.spawnNode.z + spec.spawnOffsetZ;
    this.y = groundHeightAt(this.x, this.z);
    this.yaw =
      spec.spawnNode.lookYaw !== undefined
        ? spec.spawnNode.lookYaw
        : this.nextRand() * Math.PI * 2;

    this.rig = createProceduralHumanRig(spec.appearance);
    this.rig.root.position.set(this.x, this.y, this.z);
    this.rig.root.rotation.y = this.yaw;

    this.animator = new NPCAnimator(
      this.rig.rigRoot,
      this.rig.externalClips,
      this.nextRand() * 2.2,
    );

    if (spec.isStationaryVendor) {
      this.state = 'sitting';
      this.animator.playClip('sit', 0.05);
      this.stateTimer = 9999;
    } else if (spec.spawnNode.tags.includes('sit')) {
      this.state = 'sitting';
      this.animator.playClip('sit', 0.05);
      this.stateTimer = 5 + this.nextRand() * 7;
    } else if (spec.spawnNode.tags.includes('landmark')) {
      this.state = 'observing';
      this.animator.playClip('look', 0.05);
      this.stateTimer = 2 + this.nextRand() * 4;
    } else {
      this.state = 'idle';
      this.animator.playClip('idle', 0.05);
      this.stateTimer = 0.8 + this.nextRand() * 2.5;
    }
  }

  private nextRand(): number {
    this.randSeed = (this.randSeed * 1664525 + 1013904223) >>> 0;
    return this.randSeed / 4294967296;
  }

  public getKinematics(): NpcAgentKinematics {
    return {
      id: this.spec.id,
      x: this.x,
      z: this.z,
      vx: this.vx,
      vz: this.vz,
      isBridgeNode: this.currentTargetNode.tags.includes('bridge'),
    };
  }

  public triggerGreeting(playerX: number, playerZ: number, nowSec: number): number {
    this.lastGreetTime = nowSec;
    this.greetTimer = 1.9;
    this.state = 'greeting';
    this.vx = 0;
    this.vz = 0;
    this.yaw = Math.atan2(-(playerX - this.x), -(playerZ - this.z));
    this.animator.playClip('greet', 0.22);
    this.dialogueCounter += 1;
    return this.dialogueCounter + this.spec.dialogueSeed;
  }

  private pickNextDestination(waypoints: WaypointManager): void {
    const canRoamAcrossBridges =
      this.spec.homeZoneId === 'western-courtyard' ||
      this.spec.homeZoneId === 'pandra-shivalaya' ||
      this.spec.homeZoneId === 'bagmati-bridges';

    let candidateNodes: WaypointNode[] = [];
    if (canRoamAcrossBridges && this.nextRand() < 0.22) {
      candidateNodes = [
        ...waypoints.getNodesByZone('western-courtyard'),
        ...waypoints.getNodesByZone('pandra-shivalaya'),
      ].filter((n) => !n.tags.includes('vendor'));
    } else {
      candidateNodes = waypoints
        .getNodesByZone(this.spec.homeZoneId)
        .filter((n) => !n.tags.includes('vendor'));
    }

    if (candidateNodes.length === 0) {
      candidateNodes = waypoints.getAllNodes().filter((n) => !n.tags.includes('vendor'));
    }

    const goal = candidateNodes[Math.floor(this.nextRand() * candidateNodes.length)];
    const route = waypoints.findPath(this.currentTargetNode.id, goal.id);
    if (route.length > 1) {
      this.pathQueue = route.slice(1);
    } else if (this.currentTargetNode.neighbors.length > 0) {
      const nbrId =
        this.currentTargetNode.neighbors[
          Math.floor(this.nextRand() * this.currentTargetNode.neighbors.length)
        ];
      const nbr = waypoints.getNode(nbrId);
      if (nbr && !nbr.tags.includes('vendor')) {
        this.pathQueue = [nbr];
      }
    }

    if (this.pathQueue.length > 0) {
      this.state = 'walking';
      this.animator.playClip('walk', 0.3);
    } else {
      this.state = 'idle';
      this.stateTimer = 2 + this.nextRand() * 3;
      this.animator.playClip('idle', 0.3);
    }
  }

  public update(
    dt: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    neighbors: readonly NpcAgentKinematics[],
    waypoints: WaypointManager,
    colliders: WorldCollider[],
  ): void {
    const distToPlayer = Math.hypot(playerX - this.x, playerY - this.y, playerZ - this.z);

    // Distance culling for visual & CPU budget
    const visible = distToPlayer <= 165;
    this.rig.root.visible = visible;
    if (!visible) return;

    // 1. Greeting reaction state
    if (this.state === 'greeting') {
      this.greetTimer -= dt;
      const toPlayerYaw = Math.atan2(-(playerX - this.x), -(playerZ - this.z));
      this.yaw = dampAngle(this.yaw, toPlayerYaw, 8, dt);
      this.rig.root.rotation.y = this.yaw;
      this.animator.update(dt, distToPlayer);
      if (this.greetTimer <= 0) {
        this.state = this.spec.isStationaryVendor ? 'sitting' : 'idle';
        this.stateTimer = this.spec.isStationaryVendor ? 9999 : 2.0 + this.nextRand() * 2.5;
        this.animator.playClip(this.spec.isStationaryVendor ? 'sit' : 'idle', 0.32);
      }
      return;
    }

    // 2. Stationary street vendors along outer western avenue
    if (this.spec.isStationaryVendor) {
      if (distToPlayer < 3.4) {
        const toPlayerYaw = Math.atan2(-(playerX - this.x), -(playerZ - this.z));
        this.yaw = dampAngle(this.yaw, toPlayerYaw, 4.5, dt);
      } else if (this.spec.spawnNode.lookYaw !== undefined) {
        this.yaw = dampAngle(this.yaw, this.spec.spawnNode.lookYaw, 2.5, dt);
      }
      this.rig.root.rotation.y = this.yaw;
      this.animator.update(dt, distToPlayer);
      return;
    }

    // 3. Walking along waypoint queue
    if (this.state === 'walking') {
      const nextNode = this.pathQueue[0];
      if (!nextNode) {
        this.pickNextDestination(waypoints);
      } else {
        const steer = computeNpcSteering({
          selfId: this.spec.id,
          x: this.x,
          z: this.z,
          targetX: nextNode.x,
          targetZ: nextNode.z,
          desiredSpeed: this.spec.walkSpeedMps,
          playerX,
          playerZ,
          neighbors,
          isBridgePath: nextNode.tags.includes('bridge'),
        });

        if (steer.arrived) {
          this.currentTargetNode = nextNode;
          this.currentZoneId = nextNode.zoneId;
          this.pathQueue.shift();

          if (this.pathQueue.length === 0) {
            this.vx = 0;
            this.vz = 0;
            this.onArrivedAtGoal(nextNode);
          }
        } else {
          this.vx = steer.vx;
          this.vz = steer.vz;
          const nextX = this.x + this.vx * dt;
          const nextZ = this.z + this.vz * dt;
          const allowBridge =
            nextNode.tags.includes('bridge') || this.currentTargetNode.tags.includes('bridge');

          const resolved = resolveNpcStep(
            this.x,
            this.z,
            nextX,
            nextZ,
            this.y,
            NPC_RADIUS,
            colliders,
            allowBridge,
          );
          this.x = resolved.x;
          this.z = resolved.z;
          this.y = groundHeightAt(this.x, this.z, this.y);
          this.yaw = dampAngle(this.yaw, steer.targetYaw, 8.5, dt);
          this.animator.setWalkSpeedScale(steer.speed);
        }
      }
    } else {
      // Stationary states: idle / observing / talking / sitting
      this.vx = 0;
      this.vz = 0;
      this.stateTimer -= dt;

      // Subtle head/body awareness if player stands very close
      if (distToPlayer < 2.8 && this.state !== 'sitting') {
        const lookPlayer = Math.atan2(-(playerX - this.x), -(playerZ - this.z));
        if (Math.abs(shortestAngleDiff(this.yaw, lookPlayer)) < 1.35) {
          this.yaw = dampAngle(this.yaw, lookPlayer, 3.0, dt);
        }
      }

      if (this.stateTimer <= 0) {
        this.pickNextDestination(waypoints);
      }
    }

    this.rig.root.position.set(this.x, this.y, this.z);
    this.rig.root.rotation.y = this.yaw;
    this.animator.update(dt, distToPlayer);
  }

  private onArrivedAtGoal(node: WaypointNode): void {
    if (node.lookYaw !== undefined) {
      this.yaw = node.lookYaw;
    }

    if (node.tags.includes('sit')) {
      this.state = 'sitting';
      this.stateTimer = 7 + this.nextRand() * 8;
      this.animator.playClip('sit', 0.35);
      return;
    }

    if (node.tags.includes('group')) {
      const group = GROUP_SPOTS.find((g) => g.zoneId === node.zoneId);
      if (group) {
        this.yaw = Math.atan2(-(group.centerX - this.x), -(group.centerZ - this.z));
      }
      this.state = 'talking';
      this.stateTimer = 5 + this.nextRand() * 6;
      this.animator.playClip('talk', 0.32);
      return;
    }

    if (node.tags.includes('landmark')) {
      this.state = 'observing';
      this.stateTimer = 4 + this.nextRand() * 5;
      this.animator.playClip('look', 0.32);
      return;
    }

    this.state = 'idle';
    this.stateTimer = 1.8 + this.nextRand() * 3.0;
    this.animator.playClip('idle', 0.3);
  }

  public dispose(): void {
    this.animator.dispose();
    this.rig.dispose();
  }
}
