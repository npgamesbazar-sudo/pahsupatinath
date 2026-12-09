import * as THREE from 'three';
import type {
  ActiveNpcPrompt,
  LightingPreset,
  NpcDensity,
  NpcDialogueLine,
  WorldCollider,
} from '../types/explorer';
import type { NpcAgentKinematics } from './NPCNavigation';
import { NPCController } from './NPCController';
import { NPCInteraction, type InteractableCandidate } from './NPCInteraction';
import { NPCSpawner } from './NPCSpawner';
import { WaypointManager } from './WaypointManager';

export interface NpcSnapshot {
  count: number;
  density: NpcDensity;
  visibleCount: number;
  courtyardCount: number;
  vendorCount: number;
  samples: Array<{
    id: string;
    name: string;
    role: string;
    state: string;
    x: number;
    y: number;
    z: number;
  }>;
}

export class NPCManager {
  public readonly group = new THREE.Group();
  private readonly waypoints = new WaypointManager();
  private readonly spawner = new NPCSpawner();
  private readonly interaction = new NPCInteraction();
  private readonly colliders: WorldCollider[];

  private controllers: NPCController[] = [];
  private kinematicsScratch: NpcAgentKinematics[] = [];
  private interactCandidates: InteractableCandidate[] = [];
  private collisionProxies: Array<{ x: number; z: number; radius: number }> = [];

  private density: NpcDensity = 'medium';
  private lightingPreset: LightingPreset = 'afternoon';
  private elapsedSec = 0;

  constructor(colliders: WorldCollider[]) {
    this.group.name = 'PashupatiNPCs';
    this.colliders = colliders;
  }

  public rebuildCrowd(density: NpcDensity, lightingPreset: LightingPreset): void {
    const normalizedLighting: LightingPreset =
      lightingPreset === 'morning' ? 'morning' : 'afternoon';

    if (
      this.controllers.length > 0 &&
      this.density === density &&
      this.lightingPreset === normalizedLighting
    ) {
      return;
    }

    this.clearCrowd();
    this.density = density;
    this.lightingPreset = normalizedLighting;

    const specs = this.spawner.buildRoster(density, normalizedLighting, this.waypoints);
    for (const spec of specs) {
      const ctrl = new NPCController(spec);
      this.controllers.push(ctrl);
      this.group.add(ctrl.rig.root);
    }
  }

  private clearCrowd(): void {
    for (const ctrl of this.controllers) {
      this.group.remove(ctrl.rig.root);
      ctrl.dispose();
    }
    this.controllers = [];
  }

  public update(
    dt: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    playerYaw: number,
  ): ActiveNpcPrompt | null {
    this.elapsedSec += dt;

    // Refresh neighbor kinematics & player collision proxies once per frame
    this.kinematicsScratch.length = 0;
    this.interactCandidates.length = 0;
    this.collisionProxies.length = 0;

    for (const ctrl of this.controllers) {
      this.kinematicsScratch.push(ctrl.getKinematics());

      const dx = ctrl.x - playerX;
      const dz = ctrl.z - playerZ;
      if (dx * dx + dz * dz < 16) {
        if (Math.abs(ctrl.y - playerY) < 2.2) {
          this.collisionProxies.push({ x: ctrl.x, z: ctrl.z, radius: 0.36 });
        }
        this.interactCandidates.push({
          id: ctrl.spec.id,
          speakerName: ctrl.spec.speakerName,
          role: ctrl.spec.role,
          zoneId: ctrl.currentZoneId,
          x: ctrl.x,
          z: ctrl.z,
          y: ctrl.y,
          lastGreetTime: ctrl.lastGreetTime,
        });
      }
    }

    for (const ctrl of this.controllers) {
      ctrl.update(
        dt,
        playerX,
        playerY,
        playerZ,
        this.kinematicsScratch,
        this.waypoints,
        this.colliders,
      );
    }

    return this.interaction.findNearestPrompt(
      playerX,
      playerY,
      playerZ,
      playerYaw,
      this.interactCandidates,
    );
  }

  public getNearbyCollisionProxies(): ReadonlyArray<{ x: number; z: number; radius: number }> {
    return this.collisionProxies;
  }

  public interactNearest(
    playerX: number,
    playerY: number,
    playerZ: number,
    playerYaw: number,
  ): NpcDialogueLine | null {
    const prompt = this.interaction.findNearestPrompt(
      playerX,
      playerY,
      playerZ,
      playerYaw,
      this.interactCandidates,
    );
    if (!prompt) return null;

    const ctrl = this.controllers.find((c) => c.spec.id === prompt.npcId);
    if (!ctrl) return null;

    const candidate: InteractableCandidate = {
      id: ctrl.spec.id,
      speakerName: ctrl.spec.speakerName,
      role: ctrl.spec.role,
      zoneId: ctrl.currentZoneId,
      x: ctrl.x,
      z: ctrl.z,
      y: ctrl.y,
      lastGreetTime: ctrl.lastGreetTime,
    };

    const nextSeed = ctrl.triggerGreeting(playerX, playerZ, this.elapsedSec);
    const res = this.interaction.buildDialogue(candidate, nextSeed, this.elapsedSec);
    return res.accepted && res.line ? res.line : null;
  }

  public getSnapshot(): NpcSnapshot {
    let visibleCount = 0;
    let courtyardCount = 0;
    let vendorCount = 0;
    for (const ctrl of this.controllers) {
      if (ctrl.rig.root.visible) visibleCount++;
      if (ctrl.currentZoneId === 'western-courtyard') courtyardCount++;
      if (ctrl.spec.role === 'street-vendor') vendorCount++;
    }
    return {
      count: this.controllers.length,
      density: this.density,
      visibleCount,
      courtyardCount,
      vendorCount,
      samples: this.controllers.slice(0, 8).map((c) => ({
        id: c.spec.id,
        name: c.spec.speakerName,
        role: c.spec.role,
        state: c.state,
        x: +c.x.toFixed(2),
        y: +c.y.toFixed(2),
        z: +c.z.toFixed(2),
      })),
    };
  }

  public dispose(): void {
    this.clearCrowd();
  }
}
