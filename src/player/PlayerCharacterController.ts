import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import type { PlayerPhysicsState } from '../physics/PlayerPhysicsController';
import type { PashupatiModelLoader } from '../three/modelLoader';
import type { MovementGait } from '../types/explorer';

export interface PlayerGlbAssetSpec {
  expectedLocalUrl: string;
  recommendedExternalSource: string;
  licenseNote: string;
  availableLocally: boolean;
}

/**
 * External GLB character slot for the third-person explorer avatar.
 * `availableLocally` is explicitly false because no `.glb` character file is bundled
 * in `/public/models/player/`, preventing runtime 404 requests while preserving full
 * GLTFLoader + DRACOLoader + SkeletonUtils cloning support.
 */
export const PLAYER_GLB_ASSET_SPEC: PlayerGlbAssetSpec = {
  expectedLocalUrl: '/models/player/explorer.glb',
  recommendedExternalSource: 'Quaternius Universal Animated Character / Khronos rigged GLB (CC0)',
  licenseNote: 'CC0 1.0 Public Domain (external asset, not bundled)',
  availableLocally: false,
};

export type PlayerAnimClipName =
  | 'idle'
  | 'walk'
  | 'run'
  | 'sprint'
  | 'crouch'
  | 'jump'
  | 'fall'
  | 'land'
  | 'turn'
  | 'sit';

function eulerTrack(nodeName: string, times: number[], xyzValues: number[][]): THREE.QuaternionKeyframeTrack {
  const flat: number[] = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler(0, 0, 0, 'XYZ');
  for (const [rx, ry, rz] of xyzValues) {
    e.set(rx, ry, rz, 'XYZ');
    q.setFromEuler(e);
    flat.push(q.x, q.y, q.z, q.w);
  }
  return new THREE.QuaternionKeyframeTrack(`${nodeName}.quaternion`, times, flat);
}

function posTrack(nodeName: string, times: number[], xyzValues: number[][]): THREE.VectorKeyframeTrack {
  const flat: number[] = [];
  for (const [x, y, z] of xyzValues) {
    flat.push(x, y, z);
  }
  return new THREE.VectorKeyframeTrack(`${nodeName}.position`, times, flat);
}

function buildPlayerAnimationClips(): Record<PlayerAnimClipName, THREE.AnimationClip> {
  const tWalk = [0, 0.25, 0.5, 0.75, 1.0];
  const tIdle = [0, 1.2, 2.4];

  const idle = new THREE.AnimationClip('idle', 2.4, [
    posTrack('hips', tIdle, [[0, 0.92, 0], [0, 0.935, 0], [0, 0.92, 0]]),
    eulerTrack('spine', tIdle, [[0.02, 0, 0], [-0.01, 0.02, 0], [0.02, 0, 0]]),
    eulerTrack('chest', tIdle, [[0.01, -0.01, 0], [0.04, 0.01, 0], [0.01, -0.01, 0]]),
    eulerTrack('head', tIdle, [[0.02, 0.02, 0], [-0.02, -0.03, 0], [0.02, 0.02, 0]]),
    eulerTrack('upperArmL', tIdle, [[0.06, 0, 0.14], [0.02, 0, 0.16], [0.06, 0, 0.14]]),
    eulerTrack('upperArmR', tIdle, [[0.04, 0, -0.14], [0.08, 0, -0.16], [0.04, 0, -0.14]]),
    eulerTrack('forearmL', tIdle, [[-0.22, 0, 0], [-0.26, 0, 0], [-0.22, 0, 0]]),
    eulerTrack('forearmR', tIdle, [[-0.24, 0, 0], [-0.2, 0, 0], [-0.24, 0, 0]]),
    eulerTrack('thighL', tIdle, [[0, 0, 0], [0, 0, 0], [0, 0, 0]]),
    eulerTrack('thighR', tIdle, [[0, 0, 0], [0, 0, 0], [0, 0, 0]]),
    eulerTrack('shinL', tIdle, [[0, 0, 0], [0, 0, 0], [0, 0, 0]]),
    eulerTrack('shinR', tIdle, [[0, 0, 0], [0, 0, 0], [0, 0, 0]]),
  ]);

  const walk = new THREE.AnimationClip('walk', 1.0, [
    posTrack('hips', tWalk, [
      [0, 0.91, 0],
      [0, 0.945, 0],
      [0, 0.91, 0],
      [0, 0.945, 0],
      [0, 0.91, 0],
    ]),
    eulerTrack('hips', tWalk, [[0, -0.04, 0], [0, 0, 0.02], [0, 0.04, 0], [0, 0, -0.02], [0, -0.04, 0]]),
    eulerTrack('spine', tWalk, [[0.05, 0.04, 0], [0.04, 0, 0], [0.05, -0.04, 0], [0.04, 0, 0], [0.05, 0.04, 0]]),
    eulerTrack('thighL', tWalk, [[0.42, 0, 0], [0.05, 0, 0], [-0.42, 0, 0], [-0.08, 0, 0], [0.42, 0, 0]]),
    eulerTrack('thighR', tWalk, [[-0.42, 0, 0], [-0.08, 0, 0], [0.42, 0, 0], [0.05, 0, 0], [-0.42, 0, 0]]),
    eulerTrack('shinL', tWalk, [[-0.08, 0, 0], [-0.52, 0, 0], [-0.14, 0, 0], [-0.32, 0, 0], [-0.08, 0, 0]]),
    eulerTrack('shinR', tWalk, [[-0.14, 0, 0], [-0.32, 0, 0], [-0.08, 0, 0], [-0.52, 0, 0], [-0.14, 0, 0]]),
    eulerTrack('upperArmL', tWalk, [[-0.36, 0, 0.1], [0, 0, 0.1], [0.36, 0, 0.1], [0, 0, 0.1], [-0.36, 0, 0.1]]),
    eulerTrack('upperArmR', tWalk, [[0.36, 0, -0.1], [0, 0, -0.1], [-0.36, 0, -0.1], [0, 0, -0.1], [0.36, 0, -0.1]]),
    eulerTrack('forearmL', tWalk, [[-0.35, 0, 0], [-0.48, 0, 0], [-0.35, 0, 0], [-0.25, 0, 0], [-0.35, 0, 0]]),
    eulerTrack('forearmR', tWalk, [[-0.35, 0, 0], [-0.25, 0, 0], [-0.35, 0, 0], [-0.48, 0, 0], [-0.35, 0, 0]]),
  ]);

  const run = new THREE.AnimationClip('run', 1.0, [
    posTrack('hips', tWalk, [
      [0, 0.87, 0],
      [0, 0.95, 0],
      [0, 0.87, 0],
      [0, 0.95, 0],
      [0, 0.87, 0],
    ]),
    eulerTrack('hips', tWalk, [[0.08, -0.07, 0], [0.06, 0, 0.03], [0.08, 0.07, 0], [0.06, 0, -0.03], [0.08, -0.07, 0]]),
    eulerTrack('spine', tWalk, [[0.14, 0.07, 0], [0.12, 0, 0], [0.14, -0.07, 0], [0.12, 0, 0], [0.14, 0.07, 0]]),
    eulerTrack('thighL', tWalk, [[0.72, 0, 0], [0.12, 0, 0], [-0.68, 0, 0], [-0.15, 0, 0], [0.72, 0, 0]]),
    eulerTrack('thighR', tWalk, [[-0.68, 0, 0], [-0.15, 0, 0], [0.72, 0, 0], [0.12, 0, 0], [-0.68, 0, 0]]),
    eulerTrack('shinL', tWalk, [[-0.18, 0, 0], [-0.92, 0, 0], [-0.25, 0, 0], [-0.45, 0, 0], [-0.18, 0, 0]]),
    eulerTrack('shinR', tWalk, [[-0.25, 0, 0], [-0.45, 0, 0], [-0.18, 0, 0], [-0.92, 0, 0], [-0.25, 0, 0]]),
    eulerTrack('upperArmL', tWalk, [[-0.68, 0, 0.14], [0.02, 0, 0.14], [0.68, 0, 0.14], [0.02, 0, 0.14], [-0.68, 0, 0.14]]),
    eulerTrack('upperArmR', tWalk, [[0.68, 0, -0.14], [0.02, 0, -0.14], [-0.68, 0, -0.14], [0.02, 0, -0.14], [0.68, 0, -0.14]]),
    eulerTrack('forearmL', tWalk, [[-0.95, 0, 0], [-1.05, 0, 0], [-0.85, 0, 0], [-0.75, 0, 0], [-0.95, 0, 0]]),
    eulerTrack('forearmR', tWalk, [[-0.85, 0, 0], [-0.75, 0, 0], [-0.95, 0, 0], [-1.05, 0, 0], [-0.85, 0, 0]]),
  ]);

  const sprint = new THREE.AnimationClip('sprint', 1.0, [
    posTrack('hips', tWalk, [
      [0, 0.83, 0],
      [0, 0.94, 0],
      [0, 0.83, 0],
      [0, 0.94, 0],
      [0, 0.83, 0],
    ]),
    eulerTrack('hips', tWalk, [[0.14, -0.1, 0], [0.11, 0, 0.04], [0.14, 0.1, 0], [0.11, 0, -0.04], [0.14, -0.1, 0]]),
    eulerTrack('spine', tWalk, [[0.24, 0.11, 0], [0.22, 0, 0], [0.24, -0.11, 0], [0.22, 0, 0], [0.24, 0.11, 0]]),
    eulerTrack('thighL', tWalk, [[0.92, 0, 0], [0.18, 0, 0], [-0.88, 0, 0], [-0.18, 0, 0], [0.92, 0, 0]]),
    eulerTrack('thighR', tWalk, [[-0.88, 0, 0], [-0.18, 0, 0], [0.92, 0, 0], [0.18, 0, 0], [-0.88, 0, 0]]),
    eulerTrack('shinL', tWalk, [[-0.2, 0, 0], [-1.18, 0, 0], [-0.28, 0, 0], [-0.52, 0, 0], [-0.2, 0, 0]]),
    eulerTrack('shinR', tWalk, [[-0.28, 0, 0], [-0.52, 0, 0], [-0.2, 0, 0], [-1.18, 0, 0], [-0.28, 0, 0]]),
    eulerTrack('upperArmL', tWalk, [[-0.92, 0, 0.18], [0, 0, 0.18], [0.92, 0, 0.18], [0, 0, 0.18], [-0.92, 0, 0.18]]),
    eulerTrack('upperArmR', tWalk, [[0.92, 0, -0.18], [0, 0, -0.18], [-0.92, 0, -0.18], [0, 0, -0.18], [0.92, 0, -0.18]]),
    eulerTrack('forearmL', tWalk, [[-1.18, 0, 0], [-1.25, 0, 0], [-1.05, 0, 0], [-0.95, 0, 0], [-1.18, 0, 0]]),
    eulerTrack('forearmR', tWalk, [[-1.05, 0, 0], [-0.95, 0, 0], [-1.18, 0, 0], [-1.25, 0, 0], [-1.05, 0, 0]]),
  ]);

  const crouch = new THREE.AnimationClip('crouch', 1.0, [
    posTrack('hips', tWalk, [
      [0, 0.62, 0],
      [0, 0.64, 0],
      [0, 0.62, 0],
      [0, 0.64, 0],
      [0, 0.62, 0],
    ]),
    eulerTrack('spine', tWalk, [[0.28, 0, 0], [0.28, 0, 0], [0.28, 0, 0], [0.28, 0, 0], [0.28, 0, 0]]),
    eulerTrack('thighL', tWalk, [[0.82, 0, 0], [0.58, 0, 0], [0.35, 0, 0], [0.58, 0, 0], [0.82, 0, 0]]),
    eulerTrack('thighR', tWalk, [[0.35, 0, 0], [0.58, 0, 0], [0.82, 0, 0], [0.58, 0, 0], [0.35, 0, 0]]),
    eulerTrack('shinL', tWalk, [[-0.95, 0, 0], [-1.05, 0, 0], [-0.85, 0, 0], [-0.95, 0, 0], [-0.95, 0, 0]]),
    eulerTrack('shinR', tWalk, [[-0.85, 0, 0], [-0.95, 0, 0], [-0.95, 0, 0], [-1.05, 0, 0], [-0.85, 0, 0]]),
    eulerTrack('upperArmL', tWalk, [[-0.18, 0, 0.16], [0, 0, 0.16], [0.18, 0, 0.16], [0, 0, 0.16], [-0.18, 0, 0.16]]),
    eulerTrack('upperArmR', tWalk, [[0.18, 0, -0.16], [0, 0, -0.16], [-0.18, 0, -0.16], [0, 0, -0.16], [0.18, 0, -0.16]]),
    eulerTrack('forearmL', tWalk, [[-0.45, 0, 0], [-0.45, 0, 0], [-0.45, 0, 0], [-0.45, 0, 0], [-0.45, 0, 0]]),
    eulerTrack('forearmR', tWalk, [[-0.45, 0, 0], [-0.45, 0, 0], [-0.45, 0, 0], [-0.45, 0, 0], [-0.45, 0, 0]]),
  ]);

  const tSingle = [0, 0.4];
  const jump = new THREE.AnimationClip('jump', 0.4, [
    posTrack('hips', tSingle, [[0, 0.96, 0], [0, 0.98, 0]]),
    eulerTrack('spine', tSingle, [[-0.08, 0, 0], [-0.04, 0, 0]]),
    eulerTrack('thighL', tSingle, [[0.62, 0, 0], [0.48, 0, 0]]),
    eulerTrack('thighR', tSingle, [[-0.22, 0, 0], [-0.12, 0, 0]]),
    eulerTrack('shinL', tSingle, [[-0.95, 0, 0], [-0.82, 0, 0]]),
    eulerTrack('shinR', tSingle, [[-0.42, 0, 0], [-0.38, 0, 0]]),
    eulerTrack('upperArmL', tSingle, [[-0.85, 0, 0.35], [-0.75, 0, 0.32]]),
    eulerTrack('upperArmR', tSingle, [[-0.65, 0, -0.35], [-0.55, 0, -0.32]]),
    eulerTrack('forearmL', tSingle, [[-0.6, 0, 0], [-0.55, 0, 0]]),
    eulerTrack('forearmR', tSingle, [[-0.6, 0, 0], [-0.55, 0, 0]]),
  ]);

  const fall = new THREE.AnimationClip('fall', 0.4, [
    posTrack('hips', tSingle, [[0, 0.94, 0], [0, 0.95, 0]]),
    eulerTrack('spine', tSingle, [[0.1, 0, 0], [0.12, 0, 0]]),
    eulerTrack('thighL', tSingle, [[0.35, 0, 0], [0.4, 0, 0]]),
    eulerTrack('thighR', tSingle, [[0.18, 0, 0], [0.22, 0, 0]]),
    eulerTrack('shinL', tSingle, [[-0.55, 0, 0], [-0.62, 0, 0]]),
    eulerTrack('shinR', tSingle, [[-0.45, 0, 0], [-0.5, 0, 0]]),
    eulerTrack('upperArmL', tSingle, [[-0.45, 0, 0.55], [-0.5, 0, 0.6]]),
    eulerTrack('upperArmR', tSingle, [[-0.45, 0, -0.55], [-0.5, 0, -0.6]]),
  ]);

  const land = new THREE.AnimationClip('land', 0.3, [
    posTrack('hips', [0, 0.14, 0.3], [[0, 0.68, 0], [0, 0.84, 0], [0, 0.92, 0]]),
    eulerTrack('spine', [0, 0.14, 0.3], [[0.24, 0, 0], [0.12, 0, 0], [0.02, 0, 0]]),
    eulerTrack('thighL', [0, 0.14, 0.3], [[0.65, 0, 0], [0.25, 0, 0], [0, 0, 0]]),
    eulerTrack('thighR', [0, 0.14, 0.3], [[0.65, 0, 0], [0.25, 0, 0], [0, 0, 0]]),
    eulerTrack('shinL', [0, 0.14, 0.3], [[-0.95, 0, 0], [-0.45, 0, 0], [0, 0, 0]]),
    eulerTrack('shinR', [0, 0.14, 0.3], [[-0.95, 0, 0], [-0.45, 0, 0], [0, 0, 0]]),
    eulerTrack('upperArmL', [0, 0.14, 0.3], [[0.15, 0, 0.25], [0.05, 0, 0.18], [0.04, 0, 0.14]]),
    eulerTrack('upperArmR', [0, 0.14, 0.3], [[0.15, 0, -0.25], [0.05, 0, -0.18], [0.04, 0, -0.14]]),
  ]);

  const turn = new THREE.AnimationClip('turn', 0.5, [
    posTrack('hips', [0, 0.25, 0.5], [[0, 0.89, 0], [0, 0.92, 0], [0, 0.9, 0]]),
    eulerTrack('hips', [0, 0.25, 0.5], [[0, -0.24, 0], [0, 0.08, 0], [0, 0, 0]]),
    eulerTrack('chest', [0, 0.25, 0.5], [[0.06, 0.22, 0], [0.04, 0, 0], [0.02, 0, 0]]),
    eulerTrack('thighL', [0, 0.25, 0.5], [[0.24, 0, 0], [-0.15, 0, 0], [0.08, 0, 0]]),
    eulerTrack('thighR', [0, 0.25, 0.5], [[-0.18, 0, 0], [0.2, 0, 0], [-0.08, 0, 0]]),
  ]);

  const sit = new THREE.AnimationClip('sit', 2.0, [
    posTrack('hips', [0, 1.0, 2.0], [[0, 0.56, 0], [0, 0.565, 0], [0, 0.56, 0]]),
    eulerTrack('spine', [0, 1.0, 2.0], [[-0.08, 0, 0], [-0.05, 0.01, 0], [-0.08, 0, 0]]),
    eulerTrack('thighL', [0, 1.0, 2.0], [[1.38, 0, 0.04], [1.38, 0, 0.04], [1.38, 0, 0.04]]),
    eulerTrack('thighR', [0, 1.0, 2.0], [[1.38, 0, -0.04], [1.38, 0, -0.04], [1.38, 0, -0.04]]),
    eulerTrack('shinL', [0, 1.0, 2.0], [[-1.36, 0, 0], [-1.36, 0, 0], [-1.36, 0, 0]]),
    eulerTrack('shinR', [0, 1.0, 2.0], [[-1.36, 0, 0], [-1.36, 0, 0], [-1.36, 0, 0]]),
    eulerTrack('upperArmL', [0, 1.0, 2.0], [[0.14, 0, 0.12], [0.16, 0, 0.12], [0.14, 0, 0.12]]),
    eulerTrack('upperArmR', [0, 1.0, 2.0], [[0.14, 0, -0.12], [0.16, 0, -0.12], [0.14, 0, -0.12]]),
    eulerTrack('forearmL', [0, 1.0, 2.0], [[-0.65, 0, 0], [-0.68, 0, 0], [-0.65, 0, 0]]),
    eulerTrack('forearmR', [0, 1.0, 2.0], [[-0.65, 0, 0], [-0.68, 0, 0], [-0.65, 0, 0]]),
  ]);

  return { idle, walk, run, sprint, crouch, jump, fall, land, turn, sit };
}

/**
 * Manages the visible third-person player avatar (`THREE.AnimationMixer` + procedural articulated human rig
 * with optional external GLB upgrade hook) and syncs clips + playback speed to horizontal velocity.
 */
export class PlayerCharacterController {
  public readonly root = new THREE.Group();
  private readonly rigRoot = new THREE.Group();
  private readonly mixer: THREE.AnimationMixer;
  private readonly actions: Record<PlayerAnimClipName, THREE.AnimationAction>;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  private currentClip: PlayerAnimClipName = 'idle';
  private isExternalGlb = false;

  constructor() {
    this.root.name = 'PlayerCharacterRoot';
    this.rigRoot.name = 'PlayerRig';
    this.buildProceduralExplorerRig();
    this.root.add(this.rigRoot);

    this.mixer = new THREE.AnimationMixer(this.rigRoot);
    const clips = buildPlayerAnimationClips();
    this.actions = {
      idle: this.mixer.clipAction(clips.idle),
      walk: this.mixer.clipAction(clips.walk),
      run: this.mixer.clipAction(clips.run),
      sprint: this.mixer.clipAction(clips.sprint),
      crouch: this.mixer.clipAction(clips.crouch),
      jump: this.mixer.clipAction(clips.jump),
      fall: this.mixer.clipAction(clips.fall),
      land: this.mixer.clipAction(clips.land),
      turn: this.mixer.clipAction(clips.turn),
      sit: this.mixer.clipAction(clips.sit),
    };

    this.actions.jump.setLoop(THREE.LoopOnce, 1);
    this.actions.jump.clampWhenFinished = true;
    this.actions.land.setLoop(THREE.LoopOnce, 1);
    this.actions.land.clampWhenFinished = true;

    this.actions.idle.play();
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  private buildProceduralExplorerRig(): void {
    const mkMat = (color: number, roughness = 0.82) =>
      this.trackMat(new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.04 }));

    const skinMat = mkMat(0xc58b67, 0.72);
    const jacketMat = mkMat(0x8e3b2e, 0.84); // Warm brick/terracotta heritage field jacket
    const innerShirtMat = mkMat(0xe8dfd1, 0.85);
    const trousersMat = mkMat(0x2d333b, 0.88);
    const bootMat = mkMat(0x2e231c, 0.76);
    const packMat = mkMat(0x3f4c3d, 0.86);
    const brassTrimMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xc89a42, roughness: 0.38, metalness: 0.72 }),
    );
    const hairMat = mkMat(0x1f1a17, 0.86);
    const eyeMat = mkMat(0x151210, 0.45);

    // Subtle ground contact shadow disc
    const shadowMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x0e0b08,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      }),
    );
    const shadowDisc = new THREE.Mesh(this.trackGeo(new THREE.CircleGeometry(0.36, 18)), shadowMat);
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.02;
    this.rigRoot.add(shadowDisc);

    // Hips root
    const hips = new THREE.Group();
    hips.name = 'hips';
    hips.position.set(0, 0.92, 0);
    this.rigRoot.add(hips);

    const pelvis = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.145, 0.14, 0.18, 12)), trousersMat);
    pelvis.scale.set(1.12, 1, 0.82);
    pelvis.castShadow = true;
    hips.add(pelvis);

    // Spine -> Chest -> Neck -> Head
    const spine = new THREE.Group();
    spine.name = 'spine';
    spine.position.set(0, 0.09, 0);
    hips.add(spine);

    const waist = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.135, 0.14, 0.21, 12)), jacketMat);
    waist.position.y = 0.1;
    waist.scale.set(1.08, 1, 0.82);
    waist.castShadow = true;
    spine.add(waist);

    const chest = new THREE.Group();
    chest.name = 'chest';
    chest.position.set(0, 0.2, 0);
    spine.add(chest);

    const torso = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.165, 0.135, 0.28, 14)), jacketMat);
    torso.position.y = 0.14;
    torso.scale.set(1.14, 1, 0.82);
    torso.castShadow = true;
    torso.receiveShadow = true;
    chest.add(torso);

    const yoke = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.16, 14, 10)), jacketMat);
    yoke.position.set(0, 0.255, 0);
    yoke.scale.set(1.24, 0.44, 0.8);
    yoke.castShadow = true;
    chest.add(yoke);

    const collar = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.072, 0.088, 0.07, 12)), innerShirtMat);
    collar.position.set(0, 0.29, -0.01);
    chest.add(collar);

    // Heritage Field Daypack on back (+Z side)
    const pack = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.24, 0.32, 0.14)), packMat);
    pack.position.set(0, 0.13, 0.155);
    pack.castShadow = true;
    const packFlap = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.25, 0.08, 0.15)), packMat);
    packFlap.position.set(0, 0.27, 0.155);
    const packBuckle = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.05, 0.04, 0.02)), brassTrimMat);
    packBuckle.position.set(0, 0.22, 0.232);
    chest.add(pack, packFlap, packBuckle);

    const neck = new THREE.Group();
    neck.name = 'neck';
    neck.position.set(0, 0.29, 0);
    chest.add(neck);

    const neckMesh = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.048, 0.056, 0.09, 10)), skinMat);
    neckMesh.position.y = 0.04;
    neck.add(neckMesh);

    const head = new THREE.Group();
    head.name = 'head';
    head.position.set(0, 0.09, 0);
    neck.add(head);

    const cranium = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.106, 14, 12)), skinMat);
    cranium.position.y = 0.1;
    cranium.scale.set(0.92, 1.07, 0.98);
    cranium.castShadow = true;
    head.add(cranium);

    const nose = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.022, 0.036, 0.024)), skinMat);
    nose.position.set(0, 0.095, -0.098);
    head.add(nose);

    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.011, 6, 6)), eyeMat);
      eye.position.set(s * 0.036, 0.115, -0.09);
      head.add(eye);
    }

    const hairCap = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.111, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.72)),
      hairMat,
    );
    hairCap.position.set(0, 0.106, 0.012);
    hairCap.scale.set(0.96, 1.06, 1.03);
    hairCap.rotation.x = 0.42;
    head.add(hairCap);

    // Arms: upperArmL/R -> forearmL/R
    for (const { side, suffix } of [
      { side: -1, suffix: 'L' },
      { side: 1, suffix: 'R' },
    ] as const) {
      const upperArm = new THREE.Group();
      upperArm.name = `upperArm${suffix}`;
      upperArm.position.set(side * 0.172, 0.23, 0);
      chest.add(upperArm);

      const shoulderCap = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.05, 10, 8)), jacketMat);
      shoulderCap.scale.set(0.84, 0.92, 0.96);
      shoulderCap.castShadow = true;
      upperArm.add(shoulderCap);

      const upperMesh = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.048, 0.042, 0.25, 10)),
        jacketMat,
      );
      upperMesh.position.y = -0.135;
      upperMesh.castShadow = true;
      upperArm.add(upperMesh);

      const forearm = new THREE.Group();
      forearm.name = `forearm${suffix}`;
      forearm.position.set(0, -0.265, 0);
      upperArm.add(forearm);

      const forearmMesh = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.04, 0.032, 0.23, 10)),
        skinMat,
      );
      forearmMesh.position.y = -0.115;
      forearmMesh.castShadow = true;
      forearm.add(forearmMesh);

      const hand = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.036, 8, 8)), skinMat);
      hand.position.y = -0.24;
      hand.scale.set(0.82, 1.15, 0.75);
      forearm.add(hand);
    }

    // Legs: thighL/R -> shinL/R -> boot
    for (const { side, suffix } of [
      { side: -1, suffix: 'L' },
      { side: 1, suffix: 'R' },
    ] as const) {
      const thigh = new THREE.Group();
      thigh.name = `thigh${suffix}`;
      thigh.position.set(side * 0.092, -0.05, 0);
      hips.add(thigh);

      const thighMesh = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.068, 0.054, 0.41, 10)),
        trousersMat,
      );
      thighMesh.position.y = -0.205;
      thighMesh.castShadow = true;
      thigh.add(thighMesh);

      const shin = new THREE.Group();
      shin.name = `shin${suffix}`;
      shin.position.set(0, -0.415, 0);
      thigh.add(shin);

      const knee = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.052, 8, 8)), trousersMat);
      shin.add(knee);

      const shinMesh = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.05, 0.039, 0.39, 10)),
        trousersMat,
      );
      shinMesh.position.y = -0.195;
      shinMesh.castShadow = true;
      shin.add(shinMesh);

      const boot = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.088, 0.075, 0.19)), bootMat);
      boot.position.set(0, -0.405, -0.035);
      boot.castShadow = true;
      shin.add(boot);
    }
  }

  /**
   * Optional GLB character upgrade hook: safely clones and binds an external rigged GLTF
   * when `PLAYER_GLB_ASSET_SPEC.availableLocally` becomes true.
   */
  public async tryUpgradeWithExternalGlb(loader: PashupatiModelLoader): Promise<boolean> {
    if (!PLAYER_GLB_ASSET_SPEC.availableLocally) return false;
    try {
      const loadedScene = await loader.loadModel(PLAYER_GLB_ASSET_SPEC.expectedLocalUrl);
      const cloned = SkeletonUtils.clone(loadedScene);
      cloned.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
        }
      });
      this.rigRoot.clear();
      this.rigRoot.add(cloned);
      this.isExternalGlb = true;
      return true;
    } catch {
      return false;
    }
  }

  public getIsExternalGlb(): boolean {
    return this.isExternalGlb;
  }

  public getCurrentClip(): PlayerAnimClipName {
    return this.currentClip;
  }

  private transitionTo(next: PlayerAnimClipName, fadeDuration = 0.16): void {
    if (next === this.currentClip) return;
    const prevAction = this.actions[this.currentClip];
    const nextAction = this.actions[next];
    nextAction.reset();
    nextAction.setEffectiveWeight(1);
    nextAction.play();
    prevAction.crossFadeTo(nextAction, fadeDuration, true);
    this.currentClip = next;
  }

  /**
   * Updates transform, visibility (hidden when FP cameraBlend < 0.14), clip selection,
   * and ground-speed-matched mixer playback speed to avoid foot sliding.
   */
  public update(state: PlayerPhysicsState, cameraBlend: number, dt: number): void {
    this.root.position.set(state.x, state.visualY, state.z);
    this.root.rotation.y = state.characterYaw;
    this.root.visible = cameraBlend >= 0.14;

    const targetClip = this.resolveTargetClip(state);
    const fadeSec =
      targetClip === 'jump' || targetClip === 'land'
        ? 0.08
        : targetClip === 'crouch' || targetClip === 'sit'
          ? 0.14
          : 0.16;
    this.transitionTo(targetClip, fadeSec);

    // Sync animation playback speed directly to actual horizontal velocity (zero foot skating)
    const speed = state.planarSpeed;
    let timeScale = 1.0;
    if (targetClip === 'walk') {
      timeScale = THREE.MathUtils.clamp(speed / 2.25, 0.55, 1.45);
    } else if (targetClip === 'run') {
      timeScale = THREE.MathUtils.clamp(speed / 4.3, 0.72, 1.5);
    } else if (targetClip === 'sprint') {
      timeScale = THREE.MathUtils.clamp(speed / 6.8, 0.85, 1.65);
    } else if (targetClip === 'crouch') {
      timeScale = speed > 0.12 ? THREE.MathUtils.clamp(speed / 1.9, 0.45, 1.35) : 0.15;
    }

    const activeAction = this.actions[this.currentClip];
    activeAction.timeScale = timeScale;
    this.mixer.update(dt);
  }

  /**
   * Drives the explorer avatar cleanly from an interpolated ReplayFrame without touching live player physics.
   */
  public updateFromReplay(
    frame: {
      x: number;
      visualY: number;
      z: number;
      characterYaw: number;
      gait: MovementGait;
      planarSpeed: number;
    },
    dt: number,
  ): void {
    this.root.position.set(frame.x, frame.visualY, frame.z);
    this.root.rotation.y = frame.characterYaw;
    this.root.visible = true;

    const gait = frame.gait;
    const targetClip: PlayerAnimClipName =
      gait === 'sit' ||
      gait === 'jump' ||
      gait === 'fall' ||
      gait === 'land' ||
      gait === 'crouch' ||
      gait === 'sprint' ||
      gait === 'run' ||
      gait === 'walk'
        ? gait
        : 'idle';

    const fadeSec = targetClip === 'jump' || targetClip === 'land' ? 0.08 : 0.14;
    this.transitionTo(targetClip, fadeSec);

    const speed = frame.planarSpeed;
    let timeScale = 1.0;
    if (targetClip === 'walk') {
      timeScale = THREE.MathUtils.clamp(speed / 2.25, 0.55, 1.45);
    } else if (targetClip === 'run') {
      timeScale = THREE.MathUtils.clamp(speed / 4.3, 0.72, 1.5);
    } else if (targetClip === 'sprint') {
      timeScale = THREE.MathUtils.clamp(speed / 6.8, 0.85, 1.65);
    } else if (targetClip === 'crouch') {
      timeScale = speed > 0.12 ? THREE.MathUtils.clamp(speed / 1.9, 0.45, 1.35) : 0.15;
    }

    const activeAction = this.actions[this.currentClip];
    activeAction.timeScale = timeScale;
    this.mixer.update(dt);
  }

  private resolveTargetClip(state: PlayerPhysicsState): PlayerAnimClipName {
    const gait: MovementGait = state.gait;
    if (gait === 'sit') return 'sit';
    if (gait === 'jump') return 'jump';
    if (gait === 'fall') return 'fall';
    if (gait === 'land') return 'land';
    if (gait === 'crouch') return 'crouch';
    if (gait === 'sprint') return 'sprint';
    if (gait === 'run') return 'run';
    if (gait === 'walk') return 'walk';
    if (state.turningIntensity > 0.38 && state.planarSpeed < 0.35) return 'turn';
    return 'idle';
  }

  public dispose(): void {
    this.mixer.stopAllAction();
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
  }
}
