import type { LightingPreset, NpcDensity, NpcRole } from '../types/explorer';
import type { NpcAppearanceProfile } from './characterRigBuilder';
import { getCrowdTargetSpec } from './CrowdManager';
import type { NpcZoneId, WaypointManager, WaypointNode } from './WaypointManager';

export interface SpawnedNpcSpec {
  id: string;
  speakerName: string;
  role: NpcRole;
  homeZoneId: NpcZoneId;
  spawnNode: WaypointNode;
  spawnOffsetX: number;
  spawnOffsetZ: number;
  isStationaryVendor: boolean;
  familyGroupId?: string;
  dialogueSeed: number;
  appearance: NpcAppearanceProfile;
  walkSpeedMps: number;
}

function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function pick<T>(rng: () => number, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length) % items.length];
}

const NEPALESE_FEMALE_NAMES = [
  'Sita Devi', 'Laxmi Shrestha', 'Bina Maharjan', 'Pratima Gurung',
  'Anjali Karki', 'Sarita Adhikari', 'Kiran Tamang', 'Sunita Basnet',
  'Mina Tuladhar', 'Gita Poudel',
];

const NEPALESE_MALE_NAMES = [
  'Ramesh Shrestha', 'Bikash Maharjan', 'Hari Prasad', 'Suresh Karki',
  'Narayan Bhattarai', 'Dipak Tamang', 'Govinda Acharya', 'Nabin Joshi',
  'Kamal Thapa', 'Rajendra Shakya',
];

const PRIEST_NAMES = [
  'Pandit Keshav Bhatta', 'Acharya Madhav Sharma', 'Pandit Bishnu Upadhyaya',
  'Pandit Harihar Adhikari', 'Shastri Raghuvar Joshi',
];

const TOURIST_NAMES = [
  'Claire Laurent', 'Kenji Sato', 'Elena Conti', 'David Miller', 'Hannah Weber',
];

const SOUTH_ASIAN_SKIN_TONES = [0xc88d68, 0xb87b56, 0xaa6f4b, 0xd49c79, 0x996141];
const TOURIST_SKIN_TONES = [0xe4b99b, 0xd8a888, 0xc38f6d, 0xdfb193];

const SARI_COLORS = [0xb3262e, 0xd66b1e, 0x1e6f63, 0x7e2968, 0xc69224, 0x2a528a, 0x9e324a];
const KURTA_COLORS = [0xe6d6bc, 0x2f5d6b, 0x8b3a2e, 0x4b6346, 0xb67b32, 0x5c4a72];
const SHAWL_COLORS = [0xc98932, 0x8e2e24, 0xd8cdb8, 0x3b4d3e, 0x6f2d4b];
const TOURIST_JACKETS = [0x3b5978, 0x5f6b4e, 0x9e4b34, 0x454a52, 0x2f6c68];

function pickWeightedRole(
  rng: () => number,
  weights: Record<NpcRole, number>,
  zoneId: NpcZoneId,
): NpcRole {
  // Street vendors never spawn inside precinct gates — only on outer-west-approach
  const filtered: Array<[NpcRole, number]> = [];
  let sum = 0;

  for (const [roleKey, baseW] of Object.entries(weights) as Array<[NpcRole, number]>) {
    if (roleKey === 'street-vendor') continue;
    let w = baseW;
    if (zoneId === 'western-courtyard' && (roleKey === 'priest' || roleKey === 'pilgrim')) {
      w *= 1.35;
    } else if (zoneId === 'bagmati-bridges' && roleKey === 'elder') {
      w *= 0.6;
    } else if (zoneId === 'goraknath-ridge' && roleKey === 'tourist') {
      w *= 0.4;
    }
    filtered.push([roleKey, w]);
    sum += w;
  }

  let r = rng() * (sum || 1);
  for (const [role, w] of filtered) {
    r -= w;
    if (r <= 0) return role;
  }
  return 'pilgrim';
}

function buildAppearance(rng: () => number, role: NpcRole): {
  appearance: NpcAppearanceProfile;
  gender: 'female' | 'male';
  walkSpeedMps: number;
} {
  if (role === 'priest') {
    const heightScale = 0.96 + rng() * 0.08;
    return {
      gender: 'male',
      walkSpeedMps: 0.92 + rng() * 0.18,
      appearance: {
        role,
        clothingStyle: 'priest-dhoti',
        gender: 'male',
        heightScale,
        shoulderScale: 0.96 + rng() * 0.1,
        skinHex: pick(rng, SOUTH_ASIAN_SKIN_TONES),
        primaryClothHex: rng() > 0.4 ? 0xe87b22 : 0xf2ece1,
        secondaryClothHex: rng() > 0.5 ? 0xd94e28 : 0xf4dc96,
        accentHex: 0xd4a23a,
        hairHex: rng() > 0.55 ? 0x6c6862 : 0x1e1916,
        hairStyle: rng() > 0.45 ? 'topknot' : 'short',
        hasTopi: false,
        hasShawl: true,
        hasTilak: true,
        hasCane: false,
        hasBackpack: false,
        hasSunhat: false,
        hasVendorTray: false,
      },
    };
  }

  if (role === 'temple-staff') {
    return {
      gender: 'male',
      walkSpeedMps: 1.15 + rng() * 0.18,
      appearance: {
        role,
        clothingStyle: 'staff-vest',
        gender: 'male',
        heightScale: 0.98 + rng() * 0.08,
        shoulderScale: 1.0 + rng() * 0.08,
        skinHex: pick(rng, SOUTH_ASIAN_SKIN_TONES),
        primaryClothHex: 0xdccbb2,
        secondaryClothHex: 0x3b332d,
        accentHex: 0x8e2c24,
        hairHex: 0x1d1816,
        hairStyle: 'short',
        hasTopi: true,
        hasShawl: false,
        hasTilak: rng() > 0.4,
        hasCane: false,
        hasBackpack: false,
        hasSunhat: false,
        hasVendorTray: false,
      },
    };
  }

  if (role === 'street-vendor') {
    const isFemale = rng() > 0.35;
    return {
      gender: isFemale ? 'female' : 'male',
      walkSpeedMps: 0,
      appearance: {
        role,
        clothingStyle: isFemale ? 'sari' : 'daura-man',
        gender: isFemale ? 'female' : 'male',
        heightScale: 0.95 + rng() * 0.07,
        shoulderScale: 0.96 + rng() * 0.08,
        skinHex: pick(rng, SOUTH_ASIAN_SKIN_TONES),
        primaryClothHex: isFemale ? pick(rng, SARI_COLORS) : pick(rng, KURTA_COLORS),
        secondaryClothHex: pick(rng, SHAWL_COLORS),
        accentHex: 0xe69825,
        hairHex: 0x1b1715,
        hairStyle: isFemale ? 'bun' : 'short',
        hasTopi: !isFemale,
        hasShawl: true,
        hasTilak: isFemale && rng() > 0.4,
        hasCane: false,
        hasBackpack: false,
        hasSunhat: false,
        hasVendorTray: true,
      },
    };
  }

  if (role === 'tourist') {
    const isFemale = rng() > 0.48;
    return {
      gender: isFemale ? 'female' : 'male',
      walkSpeedMps: 1.05 + rng() * 0.25,
      appearance: {
        role,
        clothingStyle: 'tourist-casual',
        gender: isFemale ? 'female' : 'male',
        heightScale: (isFemale ? 0.95 : 1.0) + rng() * 0.08,
        shoulderScale: (isFemale ? 0.94 : 1.02) + rng() * 0.08,
        skinHex: pick(rng, TOURIST_SKIN_TONES),
        primaryClothHex: pick(rng, TOURIST_JACKETS),
        secondaryClothHex: pick(rng, [0x3d3b38, 0x524c42, 0x2f3c4c]),
        accentHex: pick(rng, [0xb54b2c, 0x3b6e5c, 0x5a5043]),
        hairHex: pick(rng, [0x2b1e16, 0x5a3e28, 0x7b5e3b, 0x1d1917]),
        hairStyle: isFemale ? (rng() > 0.5 ? 'bun' : 'braid') : 'short',
        hasTopi: false,
        hasShawl: false,
        hasTilak: false,
        hasCane: false,
        hasBackpack: rng() > 0.2,
        hasSunhat: rng() > 0.55,
        hasVendorTray: false,
      },
    };
  }

  if (role === 'elder') {
    const isFemale = rng() > 0.5;
    return {
      gender: isFemale ? 'female' : 'male',
      walkSpeedMps: 0.78 + rng() * 0.16,
      appearance: {
        role,
        clothingStyle: isFemale ? 'sari' : 'daura-man',
        gender: isFemale ? 'female' : 'male',
        heightScale: (isFemale ? 0.92 : 0.96) + rng() * 0.05,
        shoulderScale: 0.95 + rng() * 0.06,
        skinHex: pick(rng, SOUTH_ASIAN_SKIN_TONES),
        primaryClothHex: isFemale ? pick(rng, [0x9e324a, 0x8b4628, 0xc9a882]) : 0xd9ceb8,
        secondaryClothHex: pick(rng, [0x5d4b3a, 0x463d34]),
        accentHex: pick(rng, SHAWL_COLORS),
        hairHex: 0x8f8a83,
        hairStyle: isFemale ? 'bun' : 'elder-grey',
        hasTopi: !isFemale && rng() > 0.3,
        hasShawl: true,
        hasTilak: rng() > 0.35,
        hasCane: rng() > 0.25,
        hasBackpack: false,
        hasSunhat: false,
        hasVendorTray: false,
      },
    };
  }

  // Pilgrim, Local Visitor, Family, Young Adult
  const isFemale =
    role === 'pilgrim'
      ? rng() > 0.38
      : role === 'young-adult'
        ? rng() > 0.5
        : rng() > 0.46;

  const clothingStyle = isFemale
    ? role === 'young-adult' && rng() > 0.45
      ? 'kurta-woman'
      : 'sari'
    : role === 'young-adult' && rng() > 0.5
      ? 'tourist-casual'
      : 'daura-man';

  return {
    gender: isFemale ? 'female' : 'male',
    walkSpeedMps: (role === 'young-adult' ? 1.24 : 1.05) + rng() * 0.22,
    appearance: {
      role,
      clothingStyle,
      gender: isFemale ? 'female' : 'male',
      heightScale: (isFemale ? 0.93 : 0.98) + rng() * 0.08,
      shoulderScale: (isFemale ? 0.92 : 1.0) + rng() * 0.08,
      skinHex: pick(rng, SOUTH_ASIAN_SKIN_TONES),
      primaryClothHex:
        clothingStyle === 'sari'
          ? pick(rng, SARI_COLORS)
          : clothingStyle === 'tourist-casual'
            ? pick(rng, TOURIST_JACKETS)
            : pick(rng, KURTA_COLORS),
      secondaryClothHex: pick(rng, [0x3b3530, 0x4f4338, 0x8d2b24, 0xd8cbb6]),
      accentHex: pick(rng, SHAWL_COLORS),
      hairHex: 0x1a1513,
      hairStyle: isFemale ? (rng() > 0.45 ? 'braid' : 'bun') : 'short',
      hasTopi: !isFemale && role !== 'young-adult' && rng() > 0.55,
      hasShawl: role === 'pilgrim' || (isFemale && rng() > 0.4),
      hasTilak: role === 'pilgrim' || rng() > 0.55,
      hasCane: false,
      hasBackpack: role === 'young-adult' && rng() > 0.65,
      hasSunhat: false,
      hasVendorTray: false,
    },
  };
}

export class NPCSpawner {
  public buildRoster(
    density: NpcDensity,
    lightingPreset: LightingPreset,
    waypoints: WaypointManager,
  ): SpawnedNpcSpec[] {
    const spec = getCrowdTargetSpec(density, lightingPreset);
    const rng = createRng(lightingPreset === 'morning' ? 131407 : 277105);
    const roster: SpawnedNpcSpec[] = [];
    let counter = 0;

    // 1. Place stationary street vendors strictly along outer-west-approach
    const vendorNodes = waypoints.getNodesByTag('vendor');
    const vendorCount = density === 'low' ? 2 : density === 'medium' ? 3 : 4;
    for (let i = 0; i < Math.min(vendorCount, vendorNodes.length); i++) {
      const node = vendorNodes[i];
      const { appearance, gender } = buildAppearance(rng, 'street-vendor');
      counter++;
      roster.push({
        id: `npc-${counter}`,
        speakerName:
          gender === 'female'
            ? pick(rng, NEPALESE_FEMALE_NAMES)
            : pick(rng, NEPALESE_MALE_NAMES),
        role: 'street-vendor',
        homeZoneId: 'outer-west-approach',
        spawnNode: node,
        spawnOffsetX: 0,
        spawnOffsetZ: 0,
        isStationaryVendor: true,
        dialogueSeed: counter,
        appearance,
        walkSpeedMps: 0,
      });
    }

    // 2. Spawn remaining visitors distributed cleanly across all safe zone quotas
    const zones = Object.keys(spec.zoneQuotas) as NpcZoneId[];
    for (const zoneId of zones) {
      const zoneNodes = waypoints
        .getNodesByZone(zoneId)
        .filter((n) => !n.tags.includes('vendor'));
      if (zoneNodes.length === 0) continue;

      let quota = spec.zoneQuotas[zoneId];
      if (zoneId === 'outer-west-approach') {
        quota = Math.max(0, quota - vendorCount);
      }

      for (let i = 0; i < quota; i++) {
        // Ensure first two courtyard spawns are right near the player spawn for immediate living courtyard presence
        let role = pickWeightedRole(rng, spec.roleWeights, zoneId);
        let spawnNode = zoneNodes[(i * 3 + Math.floor(rng() * zoneNodes.length)) % zoneNodes.length];

        if (zoneId === 'western-courtyard' && i === 0) {
          role = 'priest';
          spawnNode = waypoints.getNode('wc-nandi-r') ?? spawnNode;
        } else if (zoneId === 'western-courtyard' && i === 1) {
          role = 'pilgrim';
          spawnNode = waypoints.getNode('wc-nandi-l') ?? spawnNode;
        } else if (zoneId === 'western-courtyard' && i === 2) {
          role = 'family';
          spawnNode = waypoints.getNode('wc-plaza-f') ?? spawnNode;
        }

        const { appearance, gender, walkSpeedMps } = buildAppearance(rng, role);
        const speakerName =
          role === 'priest'
            ? pick(rng, PRIEST_NAMES)
            : role === 'tourist'
              ? pick(rng, TOURIST_NAMES)
              : gender === 'female'
                ? pick(rng, NEPALESE_FEMALE_NAMES)
                : pick(rng, NEPALESE_MALE_NAMES);

        counter++;
        const offsetAngle = rng() * Math.PI * 2;
        const offsetDist = spawnNode.tags.includes('sit') || spawnNode.tags.includes('bridge') ? 0 : 0.35 + rng() * 0.55;

        roster.push({
          id: `npc-${counter}`,
          speakerName,
          role,
          homeZoneId: zoneId,
          spawnNode,
          spawnOffsetX: Math.cos(offsetAngle) * offsetDist,
          spawnOffsetZ: Math.sin(offsetAngle) * offsetDist,
          isStationaryVendor: false,
          dialogueSeed: counter + (lightingPreset === 'morning' ? 11 : 29),
          appearance,
          walkSpeedMps,
        });
      }
    }

    return roster;
  }
}
