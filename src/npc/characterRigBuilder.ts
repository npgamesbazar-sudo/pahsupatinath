import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import type { NpcRole } from '../types/explorer';
import type { PashupatiModelLoader } from '../three/modelLoader';

export type ClothingStyle =
  | 'sari'
  | 'kurta-woman'
  | 'daura-man'
  | 'priest-dhoti'
  | 'staff-vest'
  | 'tourist-casual';

export type HairStyle = 'bun' | 'braid' | 'short' | 'topknot' | 'elder-grey';

export interface NpcAppearanceProfile {
  role: NpcRole;
  clothingStyle: ClothingStyle;
  gender: 'female' | 'male';
  heightScale: number;
  shoulderScale: number;
  skinHex: number;
  primaryClothHex: number;
  secondaryClothHex: number;
  accentHex: number;
  hairHex: number;
  hairStyle: HairStyle;
  hasTopi: boolean;
  hasShawl: boolean;
  hasTilak: boolean;
  hasCane: boolean;
  hasBackpack: boolean;
  hasSunhat: boolean;
  hasVendorTray: boolean;
}

export interface ExternalGlbCharacterAssetSpec {
  role: NpcRole;
  expectedLocalUrl: string;
  recommendedExternalSource: string;
  licenseNote: string;
  availableLocally: boolean;
}

/**
 * Registry documenting external GLB character asset slots.
 * No external GLB files are bundled in /public/models/characters right now,
 * so `availableLocally` is explicitly false and the engine uses articulated
 * procedural skeletal human rigs by default without issuing 404 requests.
 */
export const CHARACTER_GLB_REGISTRY: Record<NpcRole, ExternalGlbCharacterAssetSpec> = {
  'local-visitor': {
    role: 'local-visitor',
    expectedLocalUrl: '/models/characters/local-visitor.glb',
    recommendedExternalSource: 'Quaternius Universal Base Characters (CC0) + Nepalese attire textures',
    licenseNote: 'CC0 1.0 Public Domain (external asset, not bundled)',
    availableLocally: false,
  },
  pilgrim: {
    role: 'pilgrim',
    expectedLocalUrl: '/models/characters/pilgrim.glb',
    recommendedExternalSource: 'Quaternius Universal Base Characters (CC0) + draped sari/kurta blend',
    licenseNote: 'CC0 1.0 Public Domain (external asset, not bundled)',
    availableLocally: false,
  },
  family: {
    role: 'family',
    expectedLocalUrl: '/models/characters/family.glb',
    recommendedExternalSource: 'Quaternius Universal Base Characters (CC0)',
    licenseNote: 'CC0 1.0 Public Domain (external asset, not bundled)',
    availableLocally: false,
  },
  elder: {
    role: 'elder',
    expectedLocalUrl: '/models/characters/elder.glb',
    recommendedExternalSource: 'Quaternius Universal Base Characters (CC0) + walking stick prop',
    licenseNote: 'CC0 1.0 Public Domain (external asset, not bundled)',
    availableLocally: false,
  },
  'young-adult': {
    role: 'young-adult',
    expectedLocalUrl: '/models/characters/young-adult.glb',
    recommendedExternalSource: 'Quaternius Universal Base Characters (CC0)',
    licenseNote: 'CC0 1.0 Public Domain (external asset, not bundled)',
    availableLocally: false,
  },
  priest: {
    role: 'priest',
    expectedLocalUrl: '/models/characters/priest.glb',
    recommendedExternalSource: 'Custom CC0 / BlendSwap South Asian Brahmin priest dhoti mesh',
    licenseNote: 'Requires compatible CC0/CC-BY rigged GLB (not bundled)',
    availableLocally: false,
  },
  'temple-staff': {
    role: 'temple-staff',
    expectedLocalUrl: '/models/characters/temple-staff.glb',
    recommendedExternalSource: 'Quaternius Universal Base Characters (CC0) + Dhaka topi cap',
    licenseNote: 'CC0 1.0 Public Domain (external asset, not bundled)',
    availableLocally: false,
  },
  tourist: {
    role: 'tourist',
    expectedLocalUrl: '/models/characters/tourist.glb',
    recommendedExternalSource: 'Khronos / Quaternius rigged explorer GLB (CC0)',
    licenseNote: 'CC0 1.0 Public Domain (external asset, not bundled)',
    availableLocally: false,
  },
  'street-vendor': {
    role: 'street-vendor',
    expectedLocalUrl: '/models/characters/street-vendor.glb',
    recommendedExternalSource: 'Quaternius Universal Base Characters (CC0) + flower/incense basket',
    licenseNote: 'CC0 1.0 Public Domain (external asset, not bundled)',
    availableLocally: false,
  },
};

export interface ArticulatedHumanRig {
  root: THREE.Group;
  rigRoot: THREE.Group;
  headBone: THREE.Group;
  isVendorTrayAttached: boolean;
  externalClips?: THREE.AnimationClip[];
  dispose: () => void;
}

// Shared soft contact-shadow texture so characters look grounded cleanly
let cachedContactShadowTexture: THREE.CanvasTexture | null = null;
function getContactShadowTexture(): THREE.CanvasTexture {
  if (cachedContactShadowTexture) return cachedContactShadowTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(18, 14, 10, 0.42)');
  grad.addColorStop(0.55, 'rgba(18, 14, 10, 0.18)');
  grad.addColorStop(1, 'rgba(18, 14, 10, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedContactShadowTexture = tex;
  return tex;
}

function makeMat(color: number, roughness = 0.82, metalness = 0.02): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
  });
}

/**
 * Optional external GLB loader using SkeletonUtils.clone for skinned characters.
 * Only called when a valid external asset URL is explicitly configured/available.
 */
export async function loadGlbCharacterTemplate(
  url: string,
  modelLoader: PashupatiModelLoader,
  targetHeight = 1.68,
): Promise<{ group: THREE.Group; clips: THREE.AnimationClip[] }> {
  const loaded = await modelLoader.loadModel(url, { targetHeight, castShadow: true, receiveShadow: true });
  const cloned = SkeletonUtils.clone(loaded) as THREE.Group;
  return { group: cloned, clips: loaded.animations ?? [] };
}

/**
 * Builds an anatomically proportioned, articulated procedural human rig facing -Z
 * (Three.js character/camera yaw convention: yaw=0 looks down -Z).
 * Named bone groups match NPCAnimator's AnimationClip track bindings.
 */
export function createProceduralHumanRig(profile: NpcAppearanceProfile): ArticulatedHumanRig {
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };

  const skinMat = trackMat(makeMat(profile.skinHex, 0.68, 0.02));
  const primaryMat = trackMat(makeMat(profile.primaryClothHex, 0.86, 0.01));
  const secondaryMat = trackMat(makeMat(profile.secondaryClothHex, 0.84, 0.02));
  const accentMat = trackMat(makeMat(profile.accentHex, 0.78, 0.04));
  const hairMat = trackMat(makeMat(profile.hairHex, 0.88, 0.02));
  const shoeMat = trackMat(makeMat(0x2d221b, 0.75, 0.05));
  const eyeMat = trackMat(makeMat(0x1a1512, 0.35, 0.1));

  const root = new THREE.Group();
  root.name = 'npc-root';

  // Soft contact shadow disc right above ground plane
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.75,
    }),
  );
  const shadowDisc = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.76, 0.76)), shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.025;
  root.add(shadowDisc);

  const rigRoot = new THREE.Group();
  rigRoot.name = 'rigRoot';
  rigRoot.scale.set(
    profile.heightScale * profile.shoulderScale,
    profile.heightScale,
    profile.heightScale * (0.94 + (profile.shoulderScale - 1) * 0.5),
  );
  root.add(rigRoot);

  // Hips bone at ~0.86m (center of pelvis)
  const hips = new THREE.Group();
  hips.name = 'hips';
  hips.position.set(0, 0.86, 0);
  rigRoot.add(hips);

  const pelvisMesh = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.135, 0.145, 0.16, 12)),
    profile.clothingStyle === 'sari' || profile.clothingStyle === 'priest-dhoti'
      ? primaryMat
      : secondaryMat,
  );
  pelvisMesh.castShadow = true;
  pelvisMesh.receiveShadow = true;
  hips.add(pelvisMesh);

  // If wearing Sari or Priest Dhoti, add flared wrapped lower drape attached to hips & legs follow subtly
  if (profile.clothingStyle === 'sari') {
    const skirtDrape = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.142, 0.21, 0.72, 14, 1, false)),
      primaryMat,
    );
    skirtDrape.position.y = -0.36;
    skirtDrape.castShadow = true;
    skirtDrape.receiveShadow = true;
    hips.add(skirtDrape);

    // Decorative sari border hem
    const hem = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.205, 0.214, 0.075, 14)),
      accentMat,
    );
    hem.position.y = -0.71;
    hips.add(hem);
  } else if (profile.clothingStyle === 'priest-dhoti') {
    const dhotiWrap = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.14, 0.195, 0.68, 12)),
      primaryMat,
    );
    dhotiWrap.position.y = -0.34;
    dhotiWrap.castShadow = true;
    hips.add(dhotiWrap);
  }

  // Spine -> Chest -> Neck -> Head
  const spine = new THREE.Group();
  spine.name = 'spine';
  spine.position.set(0, 0.08, 0);
  hips.add(spine);

  const waistMesh = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.128, 0.135, 0.2, 12)),
    profile.clothingStyle === 'priest-dhoti' ? skinMat : primaryMat,
  );
  waistMesh.position.y = 0.1;
  waistMesh.castShadow = true;
  spine.add(waistMesh);

  const chest = new THREE.Group();
  chest.name = 'chest';
  chest.position.set(0, 0.2, 0);
  spine.add(chest);

  const chestMesh = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.158, 0.128, 0.27, 14)),
    profile.clothingStyle === 'priest-dhoti' ? skinMat : primaryMat,
  );
  chestMesh.position.y = 0.135;
  chestMesh.scale.set(1.12, 1, 0.78);
  chestMesh.castShadow = true;
  chestMesh.receiveShadow = true;
  chest.add(chestMesh);

  // Rounded trapezius / shoulder yoke so upper arms join torso seamlessly
  const shoulderYoke = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.156, 14, 10)),
    profile.clothingStyle === 'priest-dhoti' ? skinMat : primaryMat,
  );
  shoulderYoke.position.set(0, 0.245, 0);
  shoulderYoke.scale.set(1.22, 0.42, 0.78);
  shoulderYoke.castShadow = true;
  chest.add(shoulderYoke);

  // Sari blouse & diagonal pallu sash
  if (profile.clothingStyle === 'sari') {
    const blouse = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.156, 0.132, 0.2, 12)),
      secondaryMat,
    );
    blouse.position.y = 0.16;
    blouse.scale.set(1.09, 1, 0.8);
    chest.add(blouse);

    const pallu = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.11, 0.42, 0.035)),
      primaryMat,
    );
    pallu.position.set(-0.04, 0.1, -0.11);
    pallu.rotation.z = -0.45;
    chest.add(pallu);
  } else if (profile.clothingStyle === 'kurta-woman' || profile.clothingStyle === 'daura-man') {
    const kurtaSkirt = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.136, 0.175, 0.34, 12)),
      primaryMat,
    );
    kurtaSkirt.position.y = -0.22;
    kurtaSkirt.castShadow = true;
    chest.add(kurtaSkirt);
  } else if (profile.clothingStyle === 'staff-vest') {
    const vest = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.162, 0.138, 0.28, 12)),
      secondaryMat,
    );
    vest.position.y = 0.13;
    vest.scale.set(1.1, 1, 0.84);
    chest.add(vest);
  } else if (profile.clothingStyle === 'priest-dhoti') {
    // Sacred thread (janai) & uttariya shawl draped over left shoulder
    const janai = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.155, 0.008, 6, 16)),
      trackMat(makeMat(0xf4eee4, 0.9)),
    );
    janai.position.set(0, 0.12, 0);
    janai.rotation.set(0.32, 0.15, 0.65);
    chest.add(janai);

    const uttariya = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.105, 0.36, 0.21)),
      secondaryMat,
    );
    uttariya.position.set(-0.078, 0.125, 0.0);
    uttariya.rotation.z = 0.11;
    chest.add(uttariya);
  }

  // Draped shawl / dupatta for pilgrims, elders & visitors
  if (profile.hasShawl && profile.clothingStyle !== 'priest-dhoti') {
    const shawl = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.175, 0.16, 0.2, 12, 1, true)),
      accentMat,
    );
    shawl.position.y = 0.19;
    shawl.scale.set(1.12, 1, 0.85);
    chest.add(shawl);
  }

  // Tourist daypack on back (+Z side since character faces -Z)
  if (profile.hasBackpack) {
    const pack = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.22, 0.3, 0.13)),
      accentMat,
    );
    pack.position.set(0, 0.13, 0.145);
    pack.castShadow = true;
    chest.add(pack);
  }

  // Neck + Head
  const neck = new THREE.Group();
  neck.name = 'neck';
  neck.position.set(0, 0.275, 0);
  chest.add(neck);

  const neckMesh = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.048, 0.055, 0.09, 10)),
    skinMat,
  );
  neckMesh.position.y = 0.04;
  neck.add(neckMesh);

  const head = new THREE.Group();
  head.name = 'head';
  head.position.set(0, 0.09, 0);
  neck.add(head);

  const headGeo = trackGeo(new THREE.SphereGeometry(0.105, 14, 12));
  const headMesh = new THREE.Mesh(headGeo, skinMat);
  headMesh.position.y = 0.1;
  headMesh.scale.set(0.92, 1.08, 0.98);
  headMesh.castShadow = true;
  head.add(headMesh);

  // Subtle nose bridge & eyes on -Z face
  const nose = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.022, 0.036, 0.024)), skinMat);
  nose.position.set(0, 0.095, -0.098);
  head.add(nose);

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.011, 6, 6)), eyeMat);
    eye.position.set(side * 0.036, 0.115, -0.09);
    head.add(eye);
  }

  // Tilak / tika forehead dot for priests & pilgrims
  if (profile.hasTilak) {
    const tilakMat = trackMat(makeMat(profile.role === 'priest' ? 0xe7b93c : 0xc62c1e, 0.6));
    const tilak = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.016, 0.028, 0.01)), tilakMat);
    tilak.position.set(0, 0.135, -0.098);
    head.add(tilak);
  }

  // Hair styles (deeper back-of-head crown coverage for smooth silhouette from behind)
  const hairCap = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.109, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.72)),
    hairMat,
  );
  hairCap.position.set(0, 0.104, 0.01);
  hairCap.scale.set(0.95, 1.07, 1.02);
  hairCap.rotation.x = 0.44;
  head.add(hairCap);

  if (profile.hairStyle === 'bun') {
    const bun = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.052, 10, 8)), hairMat);
    bun.position.set(0, 0.11, 0.11);
    head.add(bun);
  } else if (profile.hairStyle === 'braid') {
    const braid = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.026, 0.014, 0.24, 8)),
      hairMat,
    );
    braid.position.set(0, -0.01, 0.1);
    braid.rotation.x = 0.18;
    head.add(braid);
  } else if (profile.hairStyle === 'topknot') {
    const knot = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.036, 8, 8)), hairMat);
    knot.position.set(0, 0.2, 0.05);
    head.add(knot);
  }

  // Headwear: Traditional Nepalese Dhaka Topi OR Tourist Sunhat
  if (profile.hasTopi) {
    const topiMat = trackMat(makeMat(0x7c1c1c, 0.85));
    const topi = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.095, 0.106, 0.075, 14)), topiMat);
    topi.position.set(0, 0.195, 0.005);
    topi.rotation.x = 0.12;
    head.add(topi);
  } else if (profile.hasSunhat) {
    const hatMat = trackMat(makeMat(0xcbb48c, 0.88));
    const brim = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.185, 0.19, 0.014, 16)), hatMat);
    brim.position.set(0, 0.175, 0);
    head.add(brim);
    const crown = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.092, 0.104, 0.07, 14)), hatMat);
    crown.position.set(0, 0.21, 0);
    head.add(crown);
  }

  // Arms: upperArmL/R -> forearmL/R
  const armSideConfigs: Array<{ side: -1 | 1; suffix: 'L' | 'R' }> = [
    { side: -1, suffix: 'L' },
    { side: 1, suffix: 'R' },
  ];
  const sleeveMat =
    profile.clothingStyle === 'priest-dhoti'
      ? skinMat
      : profile.clothingStyle === 'sari'
        ? secondaryMat
        : primaryMat;

  for (const { side, suffix } of armSideConfigs) {
    const upperArm = new THREE.Group();
    upperArm.name = `upperArm${suffix}`;
    upperArm.position.set(side * 0.195, 0.24, 0);
    chest.add(upperArm);

    const shoulderJoint = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.044, 8, 8)), sleeveMat);
    upperArm.add(shoulderJoint);

    const upperMesh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.041, 0.035, 0.26, 8)),
      sleeveMat,
    );
    upperMesh.position.y = -0.13;
    upperMesh.castShadow = true;
    upperArm.add(upperMesh);

    const forearm = new THREE.Group();
    forearm.name = `forearm${suffix}`;
    forearm.position.set(0, -0.26, 0);
    upperArm.add(forearm);

    const elbowJoint = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.035, 8, 8)), skinMat);
    forearm.add(elbowJoint);

    const lowerMesh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.033, 0.026, 0.24, 8)),
      profile.clothingStyle === 'daura-man' || profile.clothingStyle === 'kurta-woman'
        ? primaryMat
        : skinMat,
    );
    lowerMesh.position.y = -0.12;
    lowerMesh.castShadow = true;
    forearm.add(lowerMesh);

    const hand = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.03, 8, 8)), skinMat);
    hand.position.y = -0.25;
    hand.scale.set(0.85, 1.2, 0.65);
    forearm.add(hand);

    // Elder walking stick (lathi) held in right hand
    if (suffix === 'R' && profile.hasCane) {
      const caneMat = trackMat(makeMat(0x4c301c, 0.78));
      const cane = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.013, 0.011, 0.92, 8)),
        caneMat,
      );
      cane.position.set(0.02, -0.58, -0.04);
      cane.rotation.x = 0.08;
      cane.castShadow = true;
      forearm.add(cane);
    }
  }

  // Legs: thighL/R -> shinL/R -> footL/R
  const trouserMat =
    profile.clothingStyle === 'sari' || profile.clothingStyle === 'priest-dhoti'
      ? skinMat
      : secondaryMat;

  for (const { side, suffix } of armSideConfigs) {
    const thigh = new THREE.Group();
    thigh.name = `thigh${suffix}`;
    thigh.position.set(side * 0.085, -0.04, 0);
    hips.add(thigh);

    if (profile.clothingStyle !== 'sari' && profile.clothingStyle !== 'priest-dhoti') {
      const thighMesh = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.062, 0.05, 0.39, 10)),
        trouserMat,
      );
      thighMesh.position.y = -0.195;
      thighMesh.castShadow = true;
      thigh.add(thighMesh);
    }

    const shin = new THREE.Group();
    shin.name = `shin${suffix}`;
    shin.position.set(0, -0.39, 0);
    thigh.add(shin);

    const shinMesh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.046, 0.034, 0.39, 10)),
      trouserMat,
    );
    shinMesh.position.y = -0.195;
    shinMesh.castShadow = true;
    shin.add(shinMesh);

    const foot = new THREE.Group();
    foot.name = `foot${suffix}`;
    foot.position.set(0, -0.4, 0);
    shin.add(foot);

    const footMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.068, 0.045, 0.165)), shoeMat);
    footMesh.position.set(0, 0.018, -0.032);
    footMesh.castShadow = true;
    foot.add(footMesh);
  }

  // Street Vendor wicker tray prop placed right beside them (for outer avenue stalls)
  if (profile.hasVendorTray) {
    const woodMat = trackMat(makeMat(0x6b4728, 0.85));
    const marigoldMat = trackMat(makeMat(0xf08c18, 0.72));
    const redPowderMat = trackMat(makeMat(0xb8241d, 0.75));
    const brassMat = trackMat(makeMat(0xd4a43b, 0.35, 0.82));

    const stallGroup = new THREE.Group();
    stallGroup.position.set(0.54, 0, -0.26);

    const stool = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.58, 0.28, 0.44)), woodMat);
    stool.position.y = 0.14;
    stool.castShadow = true;
    stool.receiveShadow = true;
    stallGroup.add(stool);

    const tray = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.22, 0.17, 0.05, 14)), brassMat);
    tray.position.set(-0.08, 0.305, 0);
    stallGroup.add(tray);

    for (let i = 0; i < 4; i++) {
      const garland = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.055, 0.02, 6, 12)),
        marigoldMat,
      );
      garland.rotation.x = Math.PI / 2;
      garland.position.set(-0.14 + (i % 2) * 0.11, 0.34, -0.06 + Math.floor(i / 2) * 0.1);
      stallGroup.add(garland);
    }

    const bowl = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.075, 0.05, 0.055, 10)), brassMat);
    bowl.position.set(0.17, 0.308, -0.05);
    stallGroup.add(bowl);

    const sindoorCone = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.055, 0.06, 10)), redPowderMat);
    sindoorCone.position.set(0.17, 0.345, -0.05);
    stallGroup.add(sindoorCone);

    root.add(stallGroup);
  }

  return {
    root,
    rigRoot,
    headBone: head,
    isVendorTrayAttached: profile.hasVendorTray,
    dispose: () => {
      for (const g of disposableGeos) g.dispose();
      for (const m of disposableMats) m.dispose();
    },
  };
}
