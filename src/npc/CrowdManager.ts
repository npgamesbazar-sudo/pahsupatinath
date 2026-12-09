import type { LightingPreset, NpcDensity, NpcRole } from '../types/explorer';
import type { NpcZoneId } from './WaypointManager';

export interface CrowdSpec {
  density: NpcDensity;
  totalNpcs: number;
  maxBridgeOccupancy: number;
  zoneQuotas: Record<NpcZoneId, number>;
  roleWeights: Record<NpcRole, number>;
}

const TOTAL_NPCS_BY_DENSITY: Record<NpcDensity, number> = {
  low: 16,
  medium: 32,
  high: 52,
};

const BASE_ZONE_SHARES: Record<NpcZoneId, number> = {
  'western-courtyard': 0.34,
  'outer-west-approach': 0.16,
  'bagmati-bridges': 0.08,
  'pandra-shivalaya': 0.16,
  'ram-mandir-terrace': 0.08,
  'mrigasthali-trail': 0.08,
  'goraknath-ridge': 0.05,
  'guhyeshwari-precinct': 0.05,
};

const MORNING_ROLE_WEIGHTS: Record<NpcRole, number> = {
  pilgrim: 0.28,
  'local-visitor': 0.18,
  elder: 0.16,
  priest: 0.14,
  'temple-staff': 0.08,
  family: 0.07,
  'young-adult': 0.05,
  tourist: 0.02,
  'street-vendor': 0.02, // vendors only spawn in outer-west-approach
};

const AFTERNOON_ROLE_WEIGHTS: Record<NpcRole, number> = {
  'local-visitor': 0.22,
  pilgrim: 0.18,
  family: 0.14,
  'young-adult': 0.13,
  tourist: 0.12,
  elder: 0.09,
  priest: 0.05,
  'temple-staff': 0.04,
  'street-vendor': 0.03,
};

/**
 * Pure deterministic crowd distribution & schedule calculator.
 * Morning favors early devotees, elders, and temple priests;
 * Afternoon brings more families, young visitors, and international travelers.
 */
export function getCrowdTargetSpec(
  density: NpcDensity,
  lightingPreset: LightingPreset,
): CrowdSpec {
  const totalNpcs = TOTAL_NPCS_BY_DENSITY[density] ?? 32;
  const roleWeights =
    lightingPreset === 'morning' ? MORNING_ROLE_WEIGHTS : AFTERNOON_ROLE_WEIGHTS;

  const zones = Object.keys(BASE_ZONE_SHARES) as NpcZoneId[];
  const zoneQuotas = {} as Record<NpcZoneId, number>;

  let assigned = 0;
  for (const zoneId of zones) {
    const raw = Math.floor(totalNpcs * BASE_ZONE_SHARES[zoneId]);
    // Keep at least 1 NPC in key heritage areas except optional bridges on low density
    const minZone = zoneId === 'western-courtyard' ? 4 : 1;
    const val = Math.max(minZone, raw);
    zoneQuotas[zoneId] = val;
    assigned += val;
  }

  // Trim or distribute remainder cleanly
  let idx = 0;
  while (assigned > totalNpcs && idx < zones.length * 4) {
    const z = zones[idx % zones.length];
    const minKeep = z === 'western-courtyard' ? 4 : 1;
    if (zoneQuotas[z] > minKeep) {
      zoneQuotas[z] -= 1;
      assigned -= 1;
    }
    idx++;
  }
  idx = 0;
  const fillOrder: NpcZoneId[] = [
    'western-courtyard',
    'pandra-shivalaya',
    'outer-west-approach',
    'ram-mandir-terrace',
    'mrigasthali-trail',
    'guhyeshwari-precinct',
    'goraknath-ridge',
    'bagmati-bridges',
  ];
  while (assigned < totalNpcs) {
    const z = fillOrder[idx % fillOrder.length];
    if (z === 'bagmati-bridges' && zoneQuotas[z] >= 4) {
      idx++;
      continue;
    }
    zoneQuotas[z] += 1;
    assigned += 1;
    idx++;
  }

  return {
    density,
    totalNpcs,
    maxBridgeOccupancy: density === 'low' ? 2 : density === 'medium' ? 3 : 4,
    zoneQuotas,
    roleWeights,
  };
}
