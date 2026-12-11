import * as THREE from 'three';
import type { NpcAppearanceProfile } from '../npc/characterRigBuilder';
import type { AvatarPresetId, PlayerSyncGait } from './mpTypes';

function quatKeys(anglesRad: Array<[number, number, number]>): number[] {
  const out: number[] = [];
  const e = new THREE.Euler();
  const q = new THREE.Quaternion();
  for (const [rx, ry, rz] of anglesRad) {
    e.set(rx, ry, rz, 'XYZ');
    q.setFromEuler(e);
    out.push(q.x, q.y, q.z, q.w);
  }
  return out;
}

export function getAvatarAppearanceProfile(avatarId: AvatarPresetId): NpcAppearanceProfile {
  switch (avatarId) {
    case 'pilgrim-sari':
      return {
        role: 'pilgrim',
        clothingStyle: 'sari',
        gender: 'female',
        heightScale: 0.96,
        shoulderScale: 0.94,
        skinHex: 0xc88e6b,
        primaryClothHex: 0xa82b33,
        secondaryClothHex: 0x6f1d24,
        accentHex: 0xe2a33a,
        hairHex: 0x1a1512,
        hairStyle: 'braid',
        hasTopi: false,
        hasShawl: true,
        hasTilak: true,
        hasCane: false,
        hasBackpack: false,
        hasSunhat: false,
        hasVendorTray: false,
      };
    case 'kurta-local':
      return {
        role: 'local-visitor',
        clothingStyle: 'kurta-woman',
        gender: 'female',
        heightScale: 0.98,
        shoulderScale: 0.96,
        skinHex: 0xcf9774,
        primaryClothHex: 0xc8732a,
        secondaryClothHex: 0xead6b3,
        accentHex: 0x9b2d26,
        hairHex: 0x1e1815,
        hairStyle: 'bun',
        hasTopi: false,
        hasShawl: true,
        hasTilak: true,
        hasCane: false,
        hasBackpack: false,
        hasSunhat: false,
        hasVendorTray: false,
      };
    case 'daura-topi':
      return {
        role: 'temple-staff',
        clothingStyle: 'daura-man',
        gender: 'male',
        heightScale: 1.03,
        shoulderScale: 1.04,
        skinHex: 0xc28661,
        primaryClothHex: 0x4f5a67,
        secondaryClothHex: 0x2f363f,
        accentHex: 0x7c1c1c,
        hairHex: 0x1a1614,
        hairStyle: 'short',
        hasTopi: true,
        hasShawl: false,
        hasTilak: true,
        hasCane: false,
        hasBackpack: false,
        hasSunhat: false,
        hasVendorTray: false,
      };
    case 'priest-uttariya':
      return {
        role: 'priest',
        clothingStyle: 'priest-dhoti',
        gender: 'male',
        heightScale: 1.01,
        shoulderScale: 1.0,
        skinHex: 0xc78f6c,
        primaryClothHex: 0xf1eadc,
        secondaryClothHex: 0xd87624,
        accentHex: 0xe7b93c,
        hairHex: 0x201a16,
        hairStyle: 'topknot',
        hasTopi: false,
        hasShawl: true,
        hasTilak: true,
        hasCane: false,
        hasBackpack: false,
        hasSunhat: false,
        hasVendorTray: false,
      };
    case 'mountain-guide':
      return {
        role: 'tourist',
        clothingStyle: 'staff-vest',
        gender: 'male',
        heightScale: 1.04,
        shoulderScale: 1.05,
        skinHex: 0xd29c79,
        primaryClothHex: 0x3f5a4a,
        secondaryClothHex: 0x2f3934,
        accentHex: 0xcbb48c,
        hairHex: 0x241d18,
        hairStyle: 'short',
        hasTopi: false,
        hasShawl: false,
        hasTilak: false,
        hasCane: false,
        hasBackpack: true,
        hasSunhat: true,
        hasVendorTray: false,
      };
    case 'heritage-explorer':
    default:
      return {
        role: 'young-adult',
        clothingStyle: 'tourist-casual',
        gender: 'male',
        heightScale: 1.02,
        shoulderScale: 1.02,
        skinHex: 0xc58b67,
        primaryClothHex: 0x8e3b2e,
        secondaryClothHex: 0x2d333b,
        accentHex: 0x3f4c3d,
        hairHex: 0x1f1a17,
        hairStyle: 'short',
        hasTopi: false,
        hasShawl: false,
        hasTilak: false,
        hasCane: false,
        hasBackpack: true,
        hasSunhat: false,
        hasVendorTray: false,
      };
  }
}

let cachedAvatarClips: Record<PlayerSyncGait, THREE.AnimationClip> | null = null;

/**
 * Animation clips calibrated cleanly for `createProceduralHumanRig` bone hierarchy
 * (`hips` base Y=0.86, +X thigh rotation swings toward -Z forward, +X forearm bends elbow forward).
 */
export function getSharedAvatarAnimationClips(): Record<PlayerSyncGait, THREE.AnimationClip> {
  if (cachedAvatarClips) return cachedAvatarClips;

  const tIdle = [0, 1.2, 2.4];
  const tWalk = [0, 0.25, 0.5, 0.75, 1.0];
  const tSingle = [0, 0.4];

  const idle = new THREE.AnimationClip('idle', 2.4, [
    new THREE.VectorKeyframeTrack('hips.position', tIdle, [0, 0.86, 0, 0, 0.866, 0, 0, 0.86, 0]),
    new THREE.QuaternionKeyframeTrack('spine.quaternion', tIdle, quatKeys([[0, 0, 0], [-0.02, 0.02, 0], [0, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('head.quaternion', tIdle, quatKeys([[0, 0.03, 0], [-0.02, -0.04, 0], [0, 0.03, 0]])),
    new THREE.QuaternionKeyframeTrack('upperArmL.quaternion', tIdle, quatKeys([[0.04, 0, 0.09], [0.07, 0, 0.11], [0.04, 0, 0.09]])),
    new THREE.QuaternionKeyframeTrack('upperArmR.quaternion', tIdle, quatKeys([[0.03, 0, -0.09], [0.06, 0, -0.11], [0.03, 0, -0.09]])),
    new THREE.QuaternionKeyframeTrack('forearmL.quaternion', tIdle, quatKeys([[0.18, 0, 0], [0.22, 0, 0], [0.18, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('forearmR.quaternion', tIdle, quatKeys([[0.18, 0, 0], [0.15, 0, 0], [0.18, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('thighL.quaternion', tIdle, quatKeys([[0, 0, 0], [0, 0, 0], [0, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('thighR.quaternion', tIdle, quatKeys([[0, 0, 0], [0, 0, 0], [0, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('shinL.quaternion', tIdle, quatKeys([[0, 0, 0], [0, 0, 0], [0, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('shinR.quaternion', tIdle, quatKeys([[0, 0, 0], [0, 0, 0], [0, 0, 0]])),
  ]);

  const walk = new THREE.AnimationClip('walk', 1.0, [
    new THREE.VectorKeyframeTrack('hips.position', tWalk, [
      0, 0.85, 0,
      0, 0.885, 0,
      0, 0.85, 0,
      0, 0.885, 0,
      0, 0.85, 0,
    ]),
    new THREE.QuaternionKeyframeTrack('spine.quaternion', tWalk, quatKeys([
      [-0.04, 0.05, 0],
      [-0.02, 0, 0],
      [-0.04, -0.05, 0],
      [-0.02, 0, 0],
      [-0.04, 0.05, 0],
    ])),
    new THREE.QuaternionKeyframeTrack('thighL.quaternion', tWalk, quatKeys([
      [0.44, 0, 0],
      [0.02, 0, 0],
      [-0.38, 0, 0],
      [0.18, 0, 0],
      [0.44, 0, 0],
    ])),
    new THREE.QuaternionKeyframeTrack('thighR.quaternion', tWalk, quatKeys([
      [-0.38, 0, 0],
      [0.18, 0, 0],
      [0.44, 0, 0],
      [0.02, 0, 0],
      [-0.38, 0, 0],
    ])),
    new THREE.QuaternionKeyframeTrack('shinL.quaternion', tWalk, quatKeys([
      [-0.08, 0, 0],
      [-0.14, 0, 0],
      [-0.32, 0, 0],
      [-0.62, 0, 0],
      [-0.08, 0, 0],
    ])),
    new THREE.QuaternionKeyframeTrack('shinR.quaternion', tWalk, quatKeys([
      [-0.32, 0, 0],
      [-0.62, 0, 0],
      [-0.08, 0, 0],
      [-0.14, 0, 0],
      [-0.32, 0, 0],
    ])),
    new THREE.QuaternionKeyframeTrack('upperArmL.quaternion', tWalk, quatKeys([
      [-0.3, 0, 0.08],
      [0.02, 0, 0.08],
      [0.34, 0, 0.08],
      [0.04, 0, 0.08],
      [-0.3, 0, 0.08],
    ])),
    new THREE.QuaternionKeyframeTrack('upperArmR.quaternion', tWalk, quatKeys([
      [0.34, 0, -0.08],
      [0.04, 0, -0.08],
      [-0.3, 0, -0.08],
      [0.02, 0, -0.08],
      [0.34, 0, -0.08],
    ])),
    new THREE.QuaternionKeyframeTrack('forearmL.quaternion', tWalk, quatKeys([
      [0.24, 0, 0],
      [0.32, 0, 0],
      [0.48, 0, 0],
      [0.3, 0, 0],
      [0.24, 0, 0],
    ])),
    new THREE.QuaternionKeyframeTrack('forearmR.quaternion', tWalk, quatKeys([
      [0.48, 0, 0],
      [0.3, 0, 0],
      [0.24, 0, 0],
      [0.32, 0, 0],
      [0.48, 0, 0],
    ])),
  ]);

  const run = new THREE.AnimationClip('run', 1.0, [
    new THREE.VectorKeyframeTrack('hips.position', tWalk, [
      0, 0.81, 0,
      0, 0.89, 0,
      0, 0.81, 0,
      0, 0.89, 0,
      0, 0.81, 0,
    ]),
    new THREE.QuaternionKeyframeTrack('spine.quaternion', tWalk, quatKeys([
      [-0.14, 0.08, 0],
      [-0.11, 0, 0],
      [-0.14, -0.08, 0],
      [-0.11, 0, 0],
      [-0.14, 0.08, 0],
    ])),
    new THREE.QuaternionKeyframeTrack('thighL.quaternion', tWalk, quatKeys([
      [0.72, 0, 0],
      [0.12, 0, 0],
      [-0.65, 0, 0],
      [-0.12, 0, 0],
      [0.72, 0, 0],
    ])),
    new THREE.QuaternionKeyframeTrack('thighR.quaternion', tWalk, quatKeys([
      [-0.65, 0, 0],
      [-0.12, 0, 0],
      [0.72, 0, 0],
      [0.12, 0, 0],
      [-0.65, 0, 0],
    ])),
    new THREE.QuaternionKeyframeTrack('shinL.quaternion', tWalk, quatKeys([
      [-0.18, 0, 0],
      [-0.92, 0, 0],
      [-0.25, 0, 0],
      [-0.45, 0, 0],
      [-0.18, 0, 0],
    ])),
    new THREE.QuaternionKeyframeTrack('shinR.quaternion', tWalk, quatKeys([
      [-0.25, 0, 0],
      [-0.45, 0, 0],
      [-0.18, 0, 0],
      [-0.92, 0, 0],
      [-0.25, 0, 0],
    ])),
    new THREE.QuaternionKeyframeTrack('upperArmL.quaternion', tWalk, quatKeys([
      [-0.68, 0, 0.14],
      [0.02, 0, 0.14],
      [0.68, 0, 0.14],
      [0.02, 0, 0.14],
      [-0.68, 0, 0.14],
    ])),
    new THREE.QuaternionKeyframeTrack('upperArmR.quaternion', tWalk, quatKeys([
      [0.68, 0, -0.14],
      [0.02, 0, -0.14],
      [-0.68, 0, -0.14],
      [0.02, 0, -0.14],
      [0.68, 0, -0.14],
    ])),
    new THREE.QuaternionKeyframeTrack('forearmL.quaternion', tWalk, quatKeys([
      [0.95, 0, 0],
      [1.05, 0, 0],
      [0.85, 0, 0],
      [0.75, 0, 0],
      [0.95, 0, 0],
    ])),
    new THREE.QuaternionKeyframeTrack('forearmR.quaternion', tWalk, quatKeys([
      [0.85, 0, 0],
      [0.75, 0, 0],
      [0.95, 0, 0],
      [1.05, 0, 0],
      [0.85, 0, 0],
    ])),
  ]);

  const sprint = new THREE.AnimationClip('sprint', 1.0, [
    new THREE.VectorKeyframeTrack('hips.position', tWalk, [
      0, 0.78, 0,
      0, 0.89, 0,
      0, 0.78, 0,
      0, 0.89, 0,
      0, 0.78, 0,
    ]),
    new THREE.QuaternionKeyframeTrack('spine.quaternion', tWalk, quatKeys([
      [-0.22, 0.1, 0],
      [-0.18, 0, 0],
      [-0.22, -0.1, 0],
      [-0.18, 0, 0],
      [-0.22, 0.1, 0],
    ])),
    new THREE.QuaternionKeyframeTrack('thighL.quaternion', tWalk, quatKeys([
      [0.92, 0, 0],
      [0.16, 0, 0],
      [-0.85, 0, 0],
      [-0.16, 0, 0],
      [0.92, 0, 0],
    ])),
    new THREE.QuaternionKeyframeTrack('thighR.quaternion', tWalk, quatKeys([
      [-0.85, 0, 0],
      [-0.16, 0, 0],
      [0.92, 0, 0],
      [0.16, 0, 0],
      [-0.85, 0, 0],
    ])),
    new THREE.QuaternionKeyframeTrack('shinL.quaternion', tWalk, quatKeys([
      [-0.2, 0, 0],
      [-1.12, 0, 0],
      [-0.28, 0, 0],
      [-0.5, 0, 0],
      [-0.2, 0, 0],
    ])),
    new THREE.QuaternionKeyframeTrack('shinR.quaternion', tWalk, quatKeys([
      [-0.28, 0, 0],
      [-0.5, 0, 0],
      [-0.2, 0, 0],
      [-1.12, 0, 0],
      [-0.28, 0, 0],
    ])),
    new THREE.QuaternionKeyframeTrack('upperArmL.quaternion', tWalk, quatKeys([
      [-0.92, 0, 0.16],
      [0, 0, 0.16],
      [0.92, 0, 0.16],
      [0, 0, 0.16],
      [-0.92, 0, 0.16],
    ])),
    new THREE.QuaternionKeyframeTrack('upperArmR.quaternion', tWalk, quatKeys([
      [0.92, 0, -0.16],
      [0, 0, -0.16],
      [-0.92, 0, -0.16],
      [0, 0, -0.16],
      [0.92, 0, -0.16],
    ])),
    new THREE.QuaternionKeyframeTrack('forearmL.quaternion', tWalk, quatKeys([
      [1.15, 0, 0],
      [1.22, 0, 0],
      [1.02, 0, 0],
      [0.92, 0, 0],
      [1.15, 0, 0],
    ])),
    new THREE.QuaternionKeyframeTrack('forearmR.quaternion', tWalk, quatKeys([
      [1.02, 0, 0],
      [0.92, 0, 0],
      [1.15, 0, 0],
      [1.22, 0, 0],
      [1.02, 0, 0],
    ])),
  ]);

  const crouch = new THREE.AnimationClip('crouch', 1.0, [
    new THREE.VectorKeyframeTrack('hips.position', tWalk, [
      0, 0.56, 0,
      0, 0.58, 0,
      0, 0.56, 0,
      0, 0.58, 0,
      0, 0.56, 0,
    ]),
    new THREE.QuaternionKeyframeTrack('spine.quaternion', tWalk, quatKeys([
      [-0.26, 0, 0],
      [-0.26, 0, 0],
      [-0.26, 0, 0],
      [-0.26, 0, 0],
      [-0.26, 0, 0],
    ])),
    new THREE.QuaternionKeyframeTrack('thighL.quaternion', tWalk, quatKeys([
      [0.8, 0, 0],
      [0.58, 0, 0],
      [0.36, 0, 0],
      [0.58, 0, 0],
      [0.8, 0, 0],
    ])),
    new THREE.QuaternionKeyframeTrack('thighR.quaternion', tWalk, quatKeys([
      [0.36, 0, 0],
      [0.58, 0, 0],
      [0.8, 0, 0],
      [0.58, 0, 0],
      [0.36, 0, 0],
    ])),
    new THREE.QuaternionKeyframeTrack('shinL.quaternion', tWalk, quatKeys([
      [-0.95, 0, 0],
      [-1.05, 0, 0],
      [-0.85, 0, 0],
      [-0.95, 0, 0],
      [-0.95, 0, 0],
    ])),
    new THREE.QuaternionKeyframeTrack('shinR.quaternion', tWalk, quatKeys([
      [-0.85, 0, 0],
      [-0.95, 0, 0],
      [-0.95, 0, 0],
      [-1.05, 0, 0],
      [-0.85, 0, 0],
    ])),
    new THREE.QuaternionKeyframeTrack('upperArmL.quaternion', tWalk, quatKeys([
      [-0.18, 0, 0.14],
      [0, 0, 0.14],
      [0.18, 0, 0.14],
      [0, 0, 0.14],
      [-0.18, 0, 0.14],
    ])),
    new THREE.QuaternionKeyframeTrack('upperArmR.quaternion', tWalk, quatKeys([
      [0.18, 0, -0.14],
      [0, 0, -0.14],
      [-0.18, 0, -0.14],
      [0, 0, -0.14],
      [0.18, 0, -0.14],
    ])),
    new THREE.QuaternionKeyframeTrack('forearmL.quaternion', tWalk, quatKeys([
      [0.45, 0, 0],
      [0.45, 0, 0],
      [0.45, 0, 0],
      [0.45, 0, 0],
      [0.45, 0, 0],
    ])),
    new THREE.QuaternionKeyframeTrack('forearmR.quaternion', tWalk, quatKeys([
      [0.45, 0, 0],
      [0.45, 0, 0],
      [0.45, 0, 0],
      [0.45, 0, 0],
      [0.45, 0, 0],
    ])),
  ]);

  const jump = new THREE.AnimationClip('jump', 0.4, [
    new THREE.VectorKeyframeTrack('hips.position', tSingle, [0, 0.9, 0, 0, 0.92, 0]),
    new THREE.QuaternionKeyframeTrack('spine.quaternion', tSingle, quatKeys([[-0.06, 0, 0], [-0.02, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('thighL.quaternion', tSingle, quatKeys([[0.58, 0, 0], [0.46, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('thighR.quaternion', tSingle, quatKeys([[-0.22, 0, 0], [-0.12, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('shinL.quaternion', tSingle, quatKeys([[-0.9, 0, 0], [-0.78, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('shinR.quaternion', tSingle, quatKeys([[-0.42, 0, 0], [-0.36, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('upperArmL.quaternion', tSingle, quatKeys([[0.65, 0, 0.28], [0.55, 0, 0.25]])),
    new THREE.QuaternionKeyframeTrack('upperArmR.quaternion', tSingle, quatKeys([[0.55, 0, -0.28], [0.45, 0, -0.25]])),
    new THREE.QuaternionKeyframeTrack('forearmL.quaternion', tSingle, quatKeys([[0.55, 0, 0], [0.5, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('forearmR.quaternion', tSingle, quatKeys([[0.55, 0, 0], [0.5, 0, 0]])),
  ]);

  const fall = new THREE.AnimationClip('fall', 0.4, [
    new THREE.VectorKeyframeTrack('hips.position', tSingle, [0, 0.88, 0, 0, 0.89, 0]),
    new THREE.QuaternionKeyframeTrack('spine.quaternion', tSingle, quatKeys([[-0.1, 0, 0], [-0.12, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('thighL.quaternion', tSingle, quatKeys([[0.34, 0, 0], [0.38, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('thighR.quaternion', tSingle, quatKeys([[0.18, 0, 0], [0.22, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('shinL.quaternion', tSingle, quatKeys([[-0.55, 0, 0], [-0.62, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('shinR.quaternion', tSingle, quatKeys([[-0.45, 0, 0], [-0.5, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('upperArmL.quaternion', tSingle, quatKeys([[0.42, 0, 0.48], [0.48, 0, 0.52]])),
    new THREE.QuaternionKeyframeTrack('upperArmR.quaternion', tSingle, quatKeys([[0.42, 0, -0.48], [0.48, 0, -0.52]])),
  ]);

  const land = new THREE.AnimationClip('land', 0.3, [
    new THREE.VectorKeyframeTrack('hips.position', [0, 0.14, 0.3], [0, 0.64, 0, 0, 0.78, 0, 0, 0.86, 0]),
    new THREE.QuaternionKeyframeTrack('spine.quaternion', [0, 0.14, 0.3], quatKeys([[-0.22, 0, 0], [-0.1, 0, 0], [0, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('thighL.quaternion', [0, 0.14, 0.3], quatKeys([[0.62, 0, 0], [0.24, 0, 0], [0, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('thighR.quaternion', [0, 0.14, 0.3], quatKeys([[0.62, 0, 0], [0.24, 0, 0], [0, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('shinL.quaternion', [0, 0.14, 0.3], quatKeys([[-0.92, 0, 0], [-0.42, 0, 0], [0, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('shinR.quaternion', [0, 0.14, 0.3], quatKeys([[-0.92, 0, 0], [-0.42, 0, 0], [0, 0, 0]])),
  ]);

  const sit = new THREE.AnimationClip('sit', 2.4, [
    new THREE.VectorKeyframeTrack('hips.position', [0, 1.2, 2.4], [0, 0.48, 0, 0, 0.485, 0, 0, 0.48, 0]),
    new THREE.QuaternionKeyframeTrack('spine.quaternion', [0, 1.2, 2.4], quatKeys([[-0.08, 0, 0], [-0.1, 0.02, 0], [-0.08, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('thighL.quaternion', [0, 1.2, 2.4], quatKeys([[1.42, -0.08, 0], [1.42, -0.08, 0], [1.42, -0.08, 0]])),
    new THREE.QuaternionKeyframeTrack('thighR.quaternion', [0, 1.2, 2.4], quatKeys([[1.42, 0.08, 0], [1.42, 0.08, 0], [1.42, 0.08, 0]])),
    new THREE.QuaternionKeyframeTrack('shinL.quaternion', [0, 1.2, 2.4], quatKeys([[-1.38, 0, 0], [-1.38, 0, 0], [-1.38, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('shinR.quaternion', [0, 1.2, 2.4], quatKeys([[-1.38, 0, 0], [-1.38, 0, 0], [-1.38, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('upperArmL.quaternion', [0, 1.2, 2.4], quatKeys([[0.22, 0, 0.09], [0.25, 0, 0.1], [0.22, 0, 0.09]])),
    new THREE.QuaternionKeyframeTrack('upperArmR.quaternion', [0, 1.2, 2.4], quatKeys([[0.22, 0, -0.09], [0.2, 0, -0.09], [0.22, 0, -0.09]])),
    new THREE.QuaternionKeyframeTrack('forearmL.quaternion', [0, 1.2, 2.4], quatKeys([[0.62, 0, 0], [0.66, 0, 0], [0.62, 0, 0]])),
    new THREE.QuaternionKeyframeTrack('forearmR.quaternion', [0, 1.2, 2.4], quatKeys([[0.62, 0, 0], [0.6, 0, 0], [0.62, 0, 0]])),
  ]);

  cachedAvatarClips = {
    idle,
    walk,
    run,
    sprint,
    crouch,
    jump,
    fall,
    land,
    sit,
  };
  return cachedAvatarClips;
}
