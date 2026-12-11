import * as THREE from 'three';
import type { AudioManager } from '../audio/AudioManager';
import type { TempleBellController } from '../audio/TempleBellController';
import type { PashupatiMaterials } from '../three/materials';
import type {
  ActiveWorldPrompt,
  HeritageInfoCard,
  InteractionSubtitle,
  WorldCollider,
} from '../types/explorer';
import { groundHeightAt } from '../world/terrainMath';
import {
  InteractableObject,
  computeDynamicGateColliders,
  type GateRuntimeState,
} from './InteractableObject';
import { InteractionFeedback } from './InteractionFeedback';
import { InteractionRaycaster } from './InteractionRaycaster';
import {
  HERITAGE_INFO_SPECS,
  LOCKED_DOOR_SPECS,
  PRAYER_WHEEL_SPECS,
  SACRED_LAMP_SPECS,
  TEMPLE_BELL_SPECS,
  WORLD_BENCH_SPECS,
  WORLD_GATE_SPECS,
} from './InteractionRegistry';
import type { UpsertDiscoveryInput } from './JournalStorage';

export interface InteractionManagerOptions {
  materials: PashupatiMaterials;
  pagodaGroup?: THREE.Group;
  audioManager: AudioManager;
  templeBellAudio: TempleBellController;
  onSubtitle?: (subtitle: InteractionSubtitle | null) => void;
  onInfoCard?: (card: HeritageInfoCard) => void;
  onBenchSit?: (x: number, z: number, seatYaw: number) => void;
  onDiscover?: (discovery: UpsertDiscoveryInput) => boolean;
  onTriggered?: (interactableId: string) => void;
  onBellTriggered?: (bellId: string) => void;
}

/**
 * Checks whether a player stands inside a gate's swing leaf zone so closing won't clip/trap them.
 */
export function isPlayerInsideGateSweep(
  gateX: number,
  gateZ: number,
  gateRotY: number,
  halfWidth: number,
  playerX: number,
  playerZ: number,
): boolean {
  const dx = playerX - gateX;
  const dz = playerZ - gateZ;
  const cosR = Math.cos(gateRotY);
  const sinR = Math.sin(gateRotY);
  const localAcross = dx * cosR - dz * sinR;
  const localAlong = dx * sinR + dz * cosR;
  return Math.abs(localAcross) < 0.72 && Math.abs(localAlong) < halfWidth - 0.15;
}

export class InteractionManager {
  public readonly group = new THREE.Group();
  private readonly objects: InteractableObject[] = [];
  private readonly objectMap = new Map<string, InteractableObject>();
  private readonly gateStates: GateRuntimeState[] = [];
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly customMaterials: THREE.Material[] = [];

  private readonly raycaster = new InteractionRaycaster();
  private readonly feedback: InteractionFeedback;
  private readonly options: InteractionManagerOptions;

  private focusedObject: InteractableObject | null = null;
  private focusedDistanceM = 0;
  private elapsed = 0;
  private totalInteractionsTriggered = 0;

  private readonly proxyMat = new THREE.MeshBasicMaterial({
    visible: false,
  });

  constructor(options: InteractionManagerOptions) {
    this.group.name = 'PashupatiInteractionRoot';
    this.options = options;
    this.feedback = new InteractionFeedback({
      audioManager: options.audioManager,
      templeBellAudio: options.templeBellAudio,
      onSubtitle: options.onSubtitle,
    });

    this.buildAllInteractables(options.materials, options.pagodaGroup);
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.geometries.push(geo);
    return geo;
  }

  private trackMat<T extends THREE.Material>(mat: T): T {
    this.customMaterials.push(mat);
    return mat;
  }

  public registerObject(obj: InteractableObject): void {
    if (this.objectMap.has(obj.id)) {
      this.unregisterObject(obj.id);
    }
    this.objects.push(obj);
    this.objectMap.set(obj.id, obj);
    this.raycaster.registerTarget(obj);
  }

  public unregisterObject(id: string): boolean {
    const idx = this.objects.findIndex((o) => o.id === id);
    if (idx === -1) return false;
    const obj = this.objects[idx];
    if (this.focusedObject === obj) {
      this.focusedObject.setFocused(false);
      this.focusedObject = null;
    }
    this.raycaster.unregisterTarget(obj);
    obj.dispose();
    this.objects.splice(idx, 1);
    this.objectMap.delete(id);
    return true;
  }

  public setObjectEnabled(id: string, enabled: boolean): void {
    const obj = this.objectMap.get(id);
    if (!obj) return;
    obj.setEnabled(enabled);
    if (!enabled && this.focusedObject === obj) {
      this.focusedObject = null;
    }
  }

  public getObject(id: string): InteractableObject | undefined {
    return this.objectMap.get(id);
  }

  public getDynamicColliders(): WorldCollider[] {
    return computeDynamicGateColliders(this.gateStates);
  }

  public getTotalInteractionsTriggered(): number {
    return this.totalInteractionsTriggered;
  }

  private buildAllInteractables(
    mats: PashupatiMaterials,
    pagodaGroup?: THREE.Group,
  ): void {
    this.buildGates(mats);
    this.buildLockedDoors(mats);
    this.buildBells(mats, pagodaGroup);
    this.buildPrayerWheels(mats);
    this.buildSacredLamps(mats);
    this.buildHeritageBoardsAndViewpoints(mats);
    this.buildBenches(mats);
  }

  private createRayProxy(radius: number, height: number): THREE.Mesh {
    const geo = this.trackGeo(new THREE.CylinderGeometry(radius, radius, height, 8));
    return new THREE.Mesh(geo, this.proxyMat);
  }

  private buildGates(mats: PashupatiMaterials): void {
    const postGeo = this.trackGeo(new THREE.BoxGeometry(0.42, 2.75, 0.42));
    const capGeo = this.trackGeo(new THREE.BoxGeometry(0.62, 0.24, 0.62));
    const lintelGeo = this.trackGeo(new THREE.BoxGeometry(0.46, 0.28, 3.85));
    const panelGeo = this.trackGeo(new THREE.BoxGeometry(0.11, 2.05, 1.44));
    const railGeo = this.trackGeo(new THREE.BoxGeometry(0.14, 0.14, 1.44));

    for (const spec of WORLD_GATE_SPECS) {
      const gy = groundHeightAt(spec.x, spec.z);
      const gateRoot = new THREE.Group();
      gateRoot.position.set(spec.x, gy, spec.z);
      gateRoot.rotation.y = spec.rotY;

      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(postGeo, mats.ghatGranite);
        post.position.set(0, 1.375, side * (spec.halfWidth + 0.18));
        post.castShadow = true;
        post.receiveShadow = true;
        const cap = new THREE.Mesh(capGeo, mats.carvedWood);
        cap.position.set(0, 2.86, side * (spec.halfWidth + 0.18));
        cap.castShadow = true;
        gateRoot.add(post, cap);
      }

      const lintel = new THREE.Mesh(lintelGeo, mats.carvedWood);
      lintel.position.set(0, 2.66, 0);
      lintel.castShadow = true;
      gateRoot.add(lintel);

      const leafLeftPivot = new THREE.Group();
      leafLeftPivot.position.set(0, 0, -spec.halfWidth);
      const leftPanel = new THREE.Mesh(panelGeo, mats.darkTimber);
      leftPanel.position.set(0, 1.08, spec.halfWidth * 0.48);
      leftPanel.castShadow = true;
      const leftBrace = new THREE.Mesh(railGeo, mats.agedBronze);
      leftBrace.position.set(0, 1.15, spec.halfWidth * 0.48);
      leafLeftPivot.add(leftPanel, leftBrace);

      const leafRightPivot = new THREE.Group();
      leafRightPivot.position.set(0, 0, spec.halfWidth);
      const rightPanel = new THREE.Mesh(panelGeo, mats.darkTimber);
      rightPanel.position.set(0, 1.08, -spec.halfWidth * 0.48);
      rightPanel.castShadow = true;
      const rightBrace = new THREE.Mesh(railGeo, mats.agedBronze);
      rightBrace.position.set(0, 1.15, -spec.halfWidth * 0.48);
      leafRightPivot.add(rightPanel, rightBrace);

      const rayTarget = this.createRayProxy(1.4, 2.3);
      rayTarget.position.set(0, 1.25, 0);
      gateRoot.add(leafLeftPivot, leafRightPivot, rayTarget);
      this.group.add(gateRoot);

      const gateState: GateRuntimeState = {
        spec,
        isOpen: spec.initiallyOpen,
        openProgress: spec.initiallyOpen ? 1 : 0,
        leafLeftPivot,
        leafRightPivot,
      };
      const initAngle = gateState.openProgress * ((Math.PI * 92) / 180);
      leafLeftPivot.rotation.y = -initAngle;
      leafRightPivot.rotation.y = initAngle;
      this.gateStates.push(gateState);

      this.registerObject(
        new InteractableObject({
          id: spec.id,
          category: 'gate',
          title: spec.label,
          subtitle: spec.subtitle,
          actionLabel: spec.initiallyOpen ? 'Close Gate' : 'Open Gate',
          worldX: spec.x,
          worldY: gy + 1.3,
          worldZ: spec.z,
          radius: 1.5,
          cooldownSec: 0.45,
          journalSection: spec.journalSection,
          card: spec.card,
          rootGroup: gateRoot,
          rayTarget,
          highlightMeshes: [leftPanel, rightPanel],
          gate: gateState,
        }),
      );
    }
  }

  private buildLockedDoors(mats: PashupatiMaterials): void {
    for (const spec of LOCKED_DOOR_SPECS) {
      const gy = groundHeightAt(spec.x, spec.z);
      const root = new THREE.Group();
      root.position.set(spec.x, gy + spec.yOffset, spec.z);
      root.rotation.y = spec.rotY;

      // Subtle gilded threshold knock-ring plate mounted flush on the doorway approach
      const rayTarget = this.createRayProxy(1.15, 2.5);
      rayTarget.position.set(0, 0.2, 0);
      root.add(rayTarget);

      if (spec.mountVisualProxy) {
        const jamb = new THREE.Mesh(
          this.trackGeo(new THREE.BoxGeometry(1.4, 2.3, 0.14)),
          mats.darkTimber,
        );
        root.add(jamb);
      }

      this.group.add(root);

      this.registerObject(
        new InteractableObject({
          id: spec.id,
          category: 'locked-door',
          title: spec.label,
          subtitle: spec.subtitle,
          actionLabel: 'Examine Sacred Door',
          worldX: spec.x,
          worldY: gy + spec.yOffset,
          worldZ: spec.z,
          radius: 1.25,
          cooldownSec: 0.9,
          journalSection: spec.journalSection,
          card: spec.card,
          rootGroup: root,
          rayTarget,
          lockedDoor: {
            rattleTimer: 0,
            reasonMessage: spec.reasonMessage,
            targetGroup: spec.mountVisualProxy ? root : null,
            baseRotY: spec.rotY,
          },
        }),
      );
    }
  }

  private buildBells(mats: PashupatiMaterials, pagodaGroup?: THREE.Group): void {
    const courtyardPivots = pagodaGroup?.userData?.courtyardBellPivots as
      | Record<'north' | 'south', THREE.Group>
      | undefined;

    const baseGeo = this.trackGeo(new THREE.BoxGeometry(0.54, 0.24, 1.56));
    const postGeo = this.trackGeo(new THREE.CylinderGeometry(0.09, 0.12, 2.15, 8));
    const lintelGeo = this.trackGeo(new THREE.BoxGeometry(0.26, 0.2, 1.65));

    for (const spec of TEMPLE_BELL_SPECS) {
      const gy = groundHeightAt(spec.x, spec.z);
      const root = new THREE.Group();
      root.position.set(spec.x, gy, spec.z);
      root.rotation.y = spec.rotY;

      let pivot: THREE.Group;
      const highlightMeshes: THREE.Mesh[] = [];

      if (spec.attachedPagodaPivot && courtyardPivots?.[spec.attachedPagodaPivot]) {
        pivot = courtyardPivots[spec.attachedPagodaPivot];
        pivot.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            highlightMeshes.push(child as THREE.Mesh);
          }
        });
      } else {
        // Standalone carved granite & timber bell frame at outer shrines
        const fBase = new THREE.Mesh(baseGeo, mats.ghatGranite);
        fBase.position.y = 0.12;
        fBase.castShadow = true;
        fBase.receiveShadow = true;

        const postL = new THREE.Mesh(postGeo, mats.ghatGranite);
        postL.position.set(0, 1.22, -0.58);
        postL.castShadow = true;
        const postR = new THREE.Mesh(postGeo, mats.ghatGranite);
        postR.position.set(0, 1.22, 0.58);
        postR.castShadow = true;

        const lintel = new THREE.Mesh(lintelGeo, mats.carvedWood);
        lintel.position.set(0, 2.34, 0);
        lintel.castShadow = true;

        pivot = new THREE.Group();
        pivot.position.set(0, 2.25, 0);

        const s = spec.scale;
        const yoke = new THREE.Mesh(
          this.trackGeo(new THREE.TorusGeometry(0.08 * s, 0.022, 8, 14)),
          mats.agedBronze,
        );
        yoke.position.y = -0.05;

        const body = new THREE.Mesh(
          this.trackGeo(new THREE.CylinderGeometry(0.12 * s, 0.34 * s, 0.62 * s, 14)),
          mats.agedBronze,
        );
        body.position.y = -0.4 * s;
        body.castShadow = true;

        const lip = new THREE.Mesh(
          this.trackGeo(new THREE.TorusGeometry(0.33 * s, 0.03 * s, 8, 16)),
          mats.gildedCopper,
        );
        lip.rotation.x = Math.PI / 2;
        lip.position.y = -0.68 * s;

        const clapper = new THREE.Mesh(
          this.trackGeo(new THREE.SphereGeometry(0.06 * s, 8, 8)),
          mats.darkMetal,
        );
        clapper.position.y = -0.72 * s;

        pivot.add(yoke, body, lip, clapper);
        root.add(fBase, postL, postR, lintel, pivot);
        highlightMeshes.push(body, lip);
      }

      const rayTarget = this.createRayProxy(0.85, 2.2);
      rayTarget.position.set(0, 1.55, 0);
      root.add(rayTarget);
      this.group.add(root);

      this.registerObject(
        new InteractableObject({
          id: spec.id,
          category: 'bell',
          title: spec.label,
          subtitle: spec.subtitle,
          actionLabel: 'Ring Temple Bell',
          worldX: spec.x,
          worldY: gy + spec.yOffset,
          worldZ: spec.z,
          radius: 0.95,
          cooldownSec: spec.cooldownSec,
          journalSection: spec.journalSection,
          card: spec.card,
          rootGroup: root,
          rayTarget,
          highlightMeshes,
          bell: {
            swingAngle: 0,
            swingVelocity: 0,
            maxSwingRad: 0.62,
            pitch: spec.pitch,
            deepTone: spec.deepTone,
            scale: spec.scale,
            pivot,
          },
        }),
      );
    }
  }

  private buildPrayerWheels(mats: PashupatiMaterials): void {
    const cylGeo = this.trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 0.44, 14));
    const bandGeo = this.trackGeo(new THREE.TorusGeometry(0.165, 0.018, 8, 16));
    const capGeo = this.trackGeo(new THREE.ConeGeometry(0.16, 0.08, 14));
    const spindleGeo = this.trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.72, 8));

    for (const spec of PRAYER_WHEEL_SPECS) {
      const gy = groundHeightAt(spec.x, spec.z);
      const root = new THREE.Group();
      root.position.set(spec.x, gy, spec.z);
      root.rotation.y = spec.rotY;

      const span = spec.cylinderCount * 0.52 + 0.48;
      const plinth = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(0.66, 0.36, span)),
        mats.ghatGranite,
      );
      plinth.position.y = 0.18;
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      root.add(plinth);

      const postGeo = this.trackGeo(new THREE.BoxGeometry(0.16, 1.52, 0.16));
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(postGeo, mats.carvedWood);
        post.position.set(0, 1.05, side * (span * 0.46));
        post.castShadow = true;
        root.add(post);
      }

      const lowerRail = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(0.18, 0.12, span * 0.94)),
        mats.darkTimber,
      );
      lowerRail.position.set(0, 0.72, 0);

      const upperRail = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(0.22, 0.14, span * 0.96)),
        mats.carvedWood,
      );
      upperRail.position.set(0, 1.48, 0);

      const canopy = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(0.86, 0.12, span + 0.32)),
        mats.terracottaTile,
      );
      canopy.position.set(0, 1.84, 0);
      canopy.castShadow = true;

      const ridge = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(0.24, 0.1, span + 0.36)),
        mats.gildedCopper,
      );
      ridge.position.set(0, 1.94, 0);

      root.add(lowerRail, upperRail, canopy, ridge);

      const cylinders: THREE.Object3D[] = [];
      const highlightMeshes: THREE.Mesh[] = [];
      const startZ = -((spec.cylinderCount - 1) * 0.52) / 2;

      for (let i = 0; i < spec.cylinderCount; i++) {
        const wheelGroup = new THREE.Group();
        wheelGroup.position.set(0, 1.1, startZ + i * 0.52);

        const spindle = new THREE.Mesh(spindleGeo, mats.darkMetal);
        const drum = new THREE.Mesh(cylGeo, mats.gildedCopper);
        drum.castShadow = true;

        const topBand = new THREE.Mesh(bandGeo, mats.agedBronze);
        topBand.rotation.x = Math.PI / 2;
        topBand.position.y = 0.14;

        const botBand = topBand.clone();
        botBand.position.y = -0.14;

        const cap = new THREE.Mesh(capGeo, mats.agedBronze);
        cap.position.y = 0.25;

        wheelGroup.add(spindle, drum, topBand, botBand, cap);
        root.add(wheelGroup);
        cylinders.push(wheelGroup);
        highlightMeshes.push(drum);
      }

      const rayTarget = this.createRayProxy(Math.max(1.0, span * 0.45), 1.9);
      rayTarget.position.set(0, 1.05, 0);
      root.add(rayTarget);
      this.group.add(root);

      this.registerObject(
        new InteractableObject({
          id: spec.id,
          category: 'prayer-wheel',
          title: spec.label,
          subtitle: spec.subtitle,
          actionLabel: 'Spin Prayer Wheels',
          worldX: spec.x,
          worldY: gy + 1.1,
          worldZ: spec.z,
          radius: 1.2,
          cooldownSec: spec.cooldownSec,
          journalSection: spec.journalSection,
          card: spec.card,
          rootGroup: root,
          rayTarget,
          highlightMeshes,
          wheel: {
            spinAngle: 0,
            spinVelocity: 0,
            cylinders,
          },
        }),
      );
    }
  }

  private buildSacredLamps(mats: PashupatiMaterials): void {
    const flameMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffb347,
      }),
    );
    const haloMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffd27d,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      }),
    );

    const flameGeo = this.trackGeo(new THREE.ConeGeometry(0.075, 0.22, 8));
    const haloGeo = this.trackGeo(new THREE.SphereGeometry(0.24, 10, 8));

    for (let i = 0; i < SACRED_LAMP_SPECS.length; i++) {
      const spec = SACRED_LAMP_SPECS[i];
      const gy = groundHeightAt(spec.x, spec.z);
      const root = new THREE.Group();
      root.position.set(spec.x, gy, spec.z);

      const highlightMeshes: THREE.Mesh[] = [];

      if (spec.hasOwnStand) {
        const pedestal = new THREE.Mesh(
          this.trackGeo(new THREE.CylinderGeometry(0.22, 0.32, 0.72, 10)),
          mats.ghatGranite,
        );
        pedestal.position.y = 0.36;
        pedestal.castShadow = true;
        pedestal.receiveShadow = true;

        const brassStem = new THREE.Mesh(
          this.trackGeo(new THREE.CylinderGeometry(0.06, 0.12, 0.36, 12)),
          mats.agedBronze,
        );
        brassStem.position.y = 0.88;

        const bowl = new THREE.Mesh(
          this.trackGeo(new THREE.CylinderGeometry(0.3, 0.11, 0.16, 14)),
          mats.gildedCopper,
        );
        bowl.position.y = 1.08;
        bowl.castShadow = true;

        root.add(pedestal, brassStem, bowl);
        highlightMeshes.push(bowl);
      }

      const flameMesh = new THREE.Mesh(flameGeo, flameMat);
      flameMesh.position.y = spec.flameYOffset;
      flameMesh.visible = spec.initiallyLit;

      const glowHalo = new THREE.Mesh(haloGeo, haloMat);
      glowHalo.position.y = spec.flameYOffset + 0.02;
      glowHalo.visible = spec.initiallyLit;

      const rayTarget = this.createRayProxy(0.8, 2.4);
      rayTarget.position.y = Math.min(2.0, spec.flameYOffset);
      root.add(flameMesh, glowHalo, rayTarget);
      this.group.add(root);

      this.registerObject(
        new InteractableObject({
          id: spec.id,
          category: 'lamp',
          title: spec.label,
          subtitle: spec.subtitle,
          actionLabel: spec.initiallyLit ? 'Inspect Oil Lamp' : 'Kindle Sacred Lamp',
          worldX: spec.x,
          worldY: gy + Math.min(1.6, spec.flameYOffset),
          worldZ: spec.z,
          radius: 0.9,
          cooldownSec: spec.cooldownSec,
          journalSection: spec.journalSection,
          card: spec.card,
          rootGroup: root,
          rayTarget,
          highlightMeshes,
          lamp: {
            isLit: spec.initiallyLit,
            flameMesh,
            glowHalo,
            flickerPhase: i * 1.7,
          },
        }),
      );
    }
  }

  private buildHeritageBoardsAndViewpoints(mats: PashupatiMaterials): void {
    const plinthGeo = this.trackGeo(new THREE.BoxGeometry(0.92, 0.36, 0.46));
    const pillarGeo = this.trackGeo(new THREE.BoxGeometry(0.12, 1.25, 0.12));
    const frameGeo = this.trackGeo(new THREE.BoxGeometry(1.18, 0.78, 0.08));
    const plaqueGeo = this.trackGeo(new THREE.BoxGeometry(1.02, 0.62, 0.095));
    const hoodGeo = this.trackGeo(new THREE.BoxGeometry(1.32, 0.14, 0.28));

    const steleBaseGeo = this.trackGeo(new THREE.BoxGeometry(0.92, 0.32, 0.64));
    const steleSlabGeo = this.trackGeo(new THREE.BoxGeometry(0.68, 1.24, 0.2));
    const steleCapGeo = this.trackGeo(new THREE.CylinderGeometry(0.34, 0.34, 0.2, 12, 1, false, 0, Math.PI));

    const postBaseGeo = this.trackGeo(new THREE.CylinderGeometry(0.28, 0.36, 0.28, 10));
    const postShaftGeo = this.trackGeo(new THREE.CylinderGeometry(0.08, 0.1, 0.98, 10));
    const postCapGeo = this.trackGeo(new THREE.BoxGeometry(0.54, 0.08, 0.38));

    for (const spec of HERITAGE_INFO_SPECS) {
      const gy = groundHeightAt(spec.x, spec.z);
      const root = new THREE.Group();
      root.position.set(spec.x, gy, spec.z);
      root.rotation.y = spec.rotY;

      const highlightMeshes: THREE.Mesh[] = [];

      if (spec.mountGeometry === 'board') {
        const plinth = new THREE.Mesh(plinthGeo, mats.ghatGranite);
        plinth.position.y = 0.18;
        plinth.castShadow = true;
        plinth.receiveShadow = true;

        const postL = new THREE.Mesh(pillarGeo, mats.carvedWood);
        postL.position.set(-0.46, 0.94, 0);
        postL.castShadow = true;

        const postR = new THREE.Mesh(pillarGeo, mats.carvedWood);
        postR.position.set(0.46, 0.94, 0);
        postR.castShadow = true;

        const frame = new THREE.Mesh(frameGeo, mats.darkTimber);
        frame.position.set(0, 1.32, 0);
        frame.castShadow = true;

        const plaque = new THREE.Mesh(plaqueGeo, mats.agedBronze);
        plaque.position.set(0, 1.32, 0);

        const hood = new THREE.Mesh(hoodGeo, mats.gildedCopper);
        hood.position.set(0, 1.76, 0);
        hood.castShadow = true;

        root.add(plinth, postL, postR, frame, plaque, hood);
        highlightMeshes.push(plaque, hood);
      } else if (spec.mountGeometry === 'stele') {
        const base = new THREE.Mesh(steleBaseGeo, mats.ghatGranite);
        base.position.y = 0.16;
        base.castShadow = true;
        base.receiveShadow = true;

        const slab = new THREE.Mesh(steleSlabGeo, mats.mossStone);
        slab.position.y = 0.92;
        slab.castShadow = true;

        const arch = new THREE.Mesh(steleCapGeo, mats.mossStone);
        arch.rotation.z = Math.PI / 2;
        arch.rotation.y = Math.PI / 2;
        arch.position.y = 1.54;

        const tablet = new THREE.Mesh(
          this.trackGeo(new THREE.BoxGeometry(0.5, 0.78, 0.22)),
          mats.ghatGranite,
        );
        tablet.position.y = 0.94;

        root.add(base, slab, arch, tablet);
        highlightMeshes.push(tablet);
      } else if (spec.mountGeometry === 'viewpoint-marker') {
        const base = new THREE.Mesh(postBaseGeo, mats.ghatGranite);
        base.position.y = 0.14;
        base.castShadow = true;
        base.receiveShadow = true;

        const shaft = new THREE.Mesh(postShaftGeo, mats.carvedWood);
        shaft.position.y = 0.72;
        shaft.castShadow = true;

        const plate = new THREE.Mesh(postCapGeo, mats.agedBronze);
        plate.position.set(0, 1.24, 0);
        plate.rotation.x = -0.35;
        plate.castShadow = true;

        root.add(base, shaft, plate);
        highlightMeshes.push(plate);
      }

      const rayTarget = this.createRayProxy(spec.proxyRadius, spec.proxyHeight);
      rayTarget.position.set(0, spec.proxyYOffset, 0);
      root.add(rayTarget);
      this.group.add(root);

      this.registerObject(
        new InteractableObject({
          id: spec.id,
          category: spec.kind,
          title: spec.card.title,
          subtitle: spec.card.subtitle,
          actionLabel: spec.actionLabel,
          worldX: spec.x,
          worldY: gy + spec.proxyYOffset,
          worldZ: spec.z,
          radius: spec.proxyRadius,
          cooldownSec: 0.35,
          journalSection: spec.journalSection,
          card: spec.card,
          legacyBoard: spec.data,
          rootGroup: root,
          rayTarget,
          highlightMeshes,
        }),
      );
    }
  }

  private buildBenches(mats: PashupatiMaterials): void {
    const legGeo = this.trackGeo(new THREE.BoxGeometry(0.24, 0.44, 0.56));
    const seatGeo = this.trackGeo(new THREE.BoxGeometry(1.85, 0.1, 0.6));
    const backGeo = this.trackGeo(new THREE.BoxGeometry(1.85, 0.36, 0.09));

    for (const bench of WORLD_BENCH_SPECS) {
      const gy = groundHeightAt(bench.x, bench.z);
      const root = new THREE.Group();
      root.position.set(bench.x, gy, bench.z);
      root.rotation.y = bench.seatYaw;

      for (const sx of [-0.72, 0.72]) {
        const leg = new THREE.Mesh(legGeo, mats.ghatGranite);
        leg.position.set(sx, 0.22, 0);
        leg.castShadow = true;
        leg.receiveShadow = true;
        root.add(leg);
      }

      const seat = new THREE.Mesh(seatGeo, mats.carvedWood);
      seat.position.set(0, 0.46, 0);
      seat.castShadow = true;
      seat.receiveShadow = true;

      const back = new THREE.Mesh(backGeo, mats.carvedWood);
      back.position.set(0, 0.68, 0.24);
      back.rotation.x = 0.12;
      back.castShadow = true;

      const rayTarget = this.createRayProxy(1.05, 1.15);
      rayTarget.position.set(0, 0.58, 0);
      root.add(seat, back, rayTarget);
      this.group.add(root);

      this.registerObject(
        new InteractableObject({
          id: bench.id,
          category: 'bench',
          title: bench.label,
          subtitle: bench.subtitle,
          actionLabel: 'Sit & Rest',
          worldX: bench.x,
          worldY: gy + 0.55,
          worldZ: bench.z,
          radius: 1.0,
          cooldownSec: 0.4,
          benchSeatYaw: bench.seatYaw,
          rootGroup: root,
          rayTarget,
          highlightMeshes: [seat],
        }),
      );
    }
  }

  public update(
    dt: number,
    camera: THREE.Camera | null,
    playerX: number,
    playerY: number,
    playerZ: number,
    playerYaw: number,
    interactionDistance: number,
    staticColliders: ReadonlyArray<WorldCollider>,
  ): ActiveWorldPrompt | null {
    this.elapsed += dt;

    for (let i = 0; i < this.objects.length; i++) {
      this.objects[i].update(dt, this.elapsed);
    }

    const res = this.raycaster.detectTarget(
      camera,
      playerX,
      playerY,
      playerZ,
      playerYaw,
      interactionDistance,
      this.objects,
      staticColliders,
    );

    if (this.focusedObject && this.focusedObject !== res.target) {
      this.focusedObject.setFocused(false);
    }
    this.focusedObject = res.target;
    this.focusedDistanceM = res.distanceM;
    if (this.focusedObject) {
      this.focusedObject.setFocused(true);
    }

    return this.getActivePrompt();
  }

  public getActivePrompt(): ActiveWorldPrompt | null {
    const obj = this.focusedObject;
    if (!obj || !obj.enabled) return null;

    return {
      kind: obj.category,
      id: obj.id,
      title: obj.title,
      subtitle: obj.subtitle,
      actionLabel: obj.actionLabel,
      distanceM: Number(this.focusedDistanceM.toFixed(1)),
      isCooldown: obj.cooldownRemaining > 0.05,
      cooldownSec: Number(obj.cooldownRemaining.toFixed(1)),
      isDiscovered: obj.isDiscovered,
    };
  }

  public triggerFocused(
    playerX: number,
    playerY: number,
    playerZ: number,
  ): boolean {
    const obj = this.focusedObject;
    if (!obj || !obj.enabled) return false;

    if (!obj.canTrigger()) {
      this.feedback.emitSubtitle(
        obj.id,
        `Please wait a moment before activating ${obj.title} again.`,
        'info',
        1600,
      );
      return true;
    }

    obj.startCooldown();
    this.totalInteractionsTriggered += 1;

    if (obj.journalSection) {
      const newlyDiscovered =
        this.options.onDiscover?.({
          id: obj.id,
          section: obj.journalSection,
          category: obj.category,
          title: obj.card?.title ?? obj.title,
          subtitle: obj.card?.subtitle ?? obj.subtitle,
          card: obj.card,
        }) ?? false;
      obj.isDiscovered = true;
      if (newlyDiscovered) {
        this.feedback.playJournalDiscoveryFeedback(
          obj.card?.title ?? obj.title,
          playerX,
          playerY,
          playerZ,
        );
      }
    }

    let triggered = false;

    if (obj.category === 'bell' && obj.bell) {
      // Impulse opposite the current swing direction or crisp push for lively natural chime
      const impulse = obj.bell.swingAngle >= 0 ? -3.1 : 3.1;
      obj.bell.swingVelocity = impulse;
      this.feedback.playBellFeedback(obj, playerX, playerY, playerZ);
      this.options.onBellTriggered?.(obj.id);
      triggered = true;
    } else if (obj.category === 'prayer-wheel' && obj.wheel) {
      obj.wheel.spinVelocity = Math.min(13.5, obj.wheel.spinVelocity + 7.4);
      this.feedback.playPrayerWheelFeedback(obj, playerX, playerY, playerZ);
      triggered = true;
    } else if (obj.category === 'gate' && obj.gate) {
      if (
        obj.gate.isOpen &&
        isPlayerInsideGateSweep(
          obj.gate.spec.x,
          obj.gate.spec.z,
          obj.gate.spec.rotY,
          obj.gate.spec.halfWidth,
          playerX,
          playerZ,
        )
      ) {
        this.feedback.playGateBlockedFeedback(
          obj,
          'Step clear of the gate threshold before closing.',
        );
        return true;
      }
      obj.gate.isOpen = !obj.gate.isOpen;
      this.feedback.playGateFeedback(obj, obj.gate.isOpen, playerX, playerY, playerZ);
      triggered = true;
    } else if (obj.category === 'locked-door' && obj.lockedDoor) {
      obj.lockedDoor.rattleTimer = 0.32;
      this.feedback.playLockedDoorFeedback(
        obj,
        obj.lockedDoor.reasonMessage,
        playerX,
        playerY,
        playerZ,
      );
      if (obj.card) {
        this.options.onInfoCard?.(obj.card);
      }
      triggered = true;
    } else if (obj.category === 'lamp' && obj.lamp) {
      const newlyLit = !obj.lamp.isLit;
      obj.lamp.isLit = true;
      this.feedback.playLampFeedback(obj, newlyLit, playerX, playerY, playerZ);
      if (obj.card && !newlyLit) {
        this.options.onInfoCard?.(obj.card);
      }
      triggered = true;
    } else if (
      (obj.category === 'plaque' ||
        obj.category === 'inspect' ||
        obj.category === 'viewpoint') &&
      obj.card
    ) {
      this.options.onInfoCard?.(obj.card);
      this.feedback.emitSubtitle(obj.id, `Inspecting ${obj.card.title}`, 'info', 2200);
      triggered = true;
    } else if (obj.category === 'bench' && obj.benchSeatYaw !== undefined) {
      this.options.onBenchSit?.(obj.worldX, obj.worldZ, obj.benchSeatYaw);
      triggered = true;
    }

    if (triggered) {
      this.options.onTriggered?.(obj.id);
    }

    return triggered;
  }

  public triggerRemoteBell(
    bellId: string,
    playerX: number,
    playerY: number,
    playerZ: number,
    actorName?: string,
  ): boolean {
    const obj = this.objectMap.get(bellId);
    if (!obj || !obj.enabled || obj.category !== 'bell' || !obj.bell) return false;
    const impulse = obj.bell.swingAngle >= 0 ? -3.1 : 3.1;
    obj.bell.swingVelocity = impulse;
    this.feedback.playRemoteBellFeedback(obj, playerX, playerY, playerZ, actorName);
    return true;
  }

  public dispose(): void {
    this.raycaster.dispose();
    for (const obj of this.objects) {
      obj.dispose();
    }
    this.objects.length = 0;
    this.objectMap.clear();
    this.gateStates.length = 0;
    this.geometries.forEach((g) => g.dispose());
    this.geometries.length = 0;
    this.customMaterials.forEach((m) => m.dispose());
    this.customMaterials.length = 0;
    this.proxyMat.dispose();
  }
}
