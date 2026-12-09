import { MAIN_TEMPLE_FOOTPRINT, pointInPolygon } from '../geo/pashupatiData';
import { PASHUPATI_OSM_SRTM } from '../geo/pashupatiOsmSrtm';
import type { WorldCollider } from '../types/explorer';
import { queryBagmatiRiver, resolveWorldCollision } from '../world/terrainMath';

export type WaypointTag =
  | 'path'
  | 'landmark'
  | 'sit'
  | 'vendor'
  | 'group'
  | 'bridge';

export type NpcZoneId =
  | 'western-courtyard'
  | 'outer-west-approach'
  | 'bagmati-bridges'
  | 'pandra-shivalaya'
  | 'ram-mandir-terrace'
  | 'mrigasthali-trail'
  | 'goraknath-ridge'
  | 'guhyeshwari-precinct';

export interface WaypointNode {
  id: string;
  x: number;
  z: number;
  zoneId: NpcZoneId;
  tags: WaypointTag[];
  /** Optional preferred facing yaw (radians, Three.js camera/character convention: 0 = -Z, PI/2 = -X) */
  lookYaw?: number;
  maxOccupancy: number;
  neighbors: string[];
}

export interface GroupSpot {
  id: string;
  zoneId: NpcZoneId;
  centerX: number;
  centerZ: number;
  radius: number;
  maxMembers: number;
}

interface RawWaypointSpec {
  id: string;
  x: number;
  z: number;
  zoneId: NpcZoneId;
  tags: WaypointTag[];
  lookYaw?: number;
  maxOccupancy?: number;
}

const RAW_WAYPOINTS: RawWaypointSpec[] = [
  // --- Western Courtyard Loop (all clear >= 12m from Main Pagoda center & clear of Nandi) ---
  { id: 'wc-west-1', x: -13.2, z: -13.4, zoneId: 'western-courtyard', tags: ['path', 'landmark'], lookYaw: -2.2 },
  { id: 'wc-nandi-l', x: -10.8, z: -5.2, zoneId: 'western-courtyard', tags: ['path', 'landmark'], lookYaw: -2.05 },
  { id: 'wc-nandi-r', x: -5.4, z: -12.8, zoneId: 'western-courtyard', tags: ['path', 'landmark', 'group'], lookYaw: -2.35 },
  { id: 'wc-plaza-f', x: -9.2, z: -14.5, zoneId: 'western-courtyard', tags: ['path', 'landmark'], lookYaw: -2.2 },
  { id: 'wc-west-2', x: -13.8, z: -4.2, zoneId: 'western-courtyard', tags: ['path', 'group'], lookYaw: -1.65 },
  { id: 'wc-west-3', x: -11.4, z: 4.5, zoneId: 'western-courtyard', tags: ['path', 'landmark'], lookYaw: -1.45 },
  { id: 'wc-sit-1', x: -15.2, z: -0.8, zoneId: 'western-courtyard', tags: ['sit', 'landmark'], lookYaw: -1.55, maxOccupancy: 1 },
  { id: 'wc-south-1', x: -11.0, z: -17.2, zoneId: 'western-courtyard', tags: ['path'], lookYaw: -2.4 },
  { id: 'wc-south-2', x: -4.8, z: -17.5, zoneId: 'western-courtyard', tags: ['path', 'landmark', 'group'], lookYaw: 3.12 },
  { id: 'wc-south-3', x: 3.4, z: -16.8, zoneId: 'western-courtyard', tags: ['path', 'landmark'], lookYaw: Math.PI },
  { id: 'wc-south-4', x: 10.6, z: -15.6, zoneId: 'western-courtyard', tags: ['path'], lookYaw: 2.5 },
  { id: 'wc-east-1', x: 15.6, z: -8.6, zoneId: 'western-courtyard', tags: ['path'], lookYaw: 1.9 },
  { id: 'wc-east-2', x: 17.8, z: 1.2, zoneId: 'western-courtyard', tags: ['path', 'landmark'], lookYaw: Math.PI / 2 },
  { id: 'wc-east-3', x: 14.8, z: 7.4, zoneId: 'western-courtyard', tags: ['path', 'group'], lookYaw: 1.2 },
  { id: 'wc-north-1', x: 9.2, z: 13.6, zoneId: 'western-courtyard', tags: ['path', 'landmark'], lookYaw: 0.45 },
  { id: 'wc-north-2', x: 2.6, z: 14.4, zoneId: 'western-courtyard', tags: ['path'], lookYaw: 0.05 },
  { id: 'wc-sit-2', x: 11.4, z: -17.4, zoneId: 'western-courtyard', tags: ['sit'], lookYaw: 2.65, maxOccupancy: 1 },

  // --- Courtyard to River Bridges & North Exit (staying north of Aryaghat platforms z <= 74) ---
  { id: 'wc-gate-w', x: -24.8, z: -25.4, zoneId: 'western-courtyard', tags: ['path'] },
  { id: 'wc-exit-ne', x: 22.0, z: 10.5, zoneId: 'western-courtyard', tags: ['path'] },
  { id: 'wc-exit-river-1', x: 25.0, z: 22.5, zoneId: 'bagmati-bridges', tags: ['path'] },
  { id: 'wc-exit-river-2', x: 20.5, z: 34.5, zoneId: 'bagmati-bridges', tags: ['path'] },
  { id: 'wc-bridge-n', x: 12.6, z: 40.5, zoneId: 'bagmati-bridges', tags: ['path'] },
  { id: 'br-north-w', x: 15.8, z: 43.2, zoneId: 'bagmati-bridges', tags: ['bridge'], maxOccupancy: 2 },
  { id: 'br-north-mid', x: 24.2, z: 49.0, zoneId: 'bagmati-bridges', tags: ['bridge', 'landmark'], lookYaw: 0.3, maxOccupancy: 2 },
  { id: 'br-north-e', x: 32.7, z: 54.75, zoneId: 'bagmati-bridges', tags: ['bridge'], maxOccupancy: 2 },
  { id: 'wc-bridge-s', x: 0.2, z: 58.0, zoneId: 'bagmati-bridges', tags: ['path'], maxOccupancy: 2 },
  { id: 'br-arya-w', x: 1.8, z: 64.03, zoneId: 'bagmati-bridges', tags: ['bridge'], maxOccupancy: 2 },
  { id: 'br-arya-mid', x: 12.6, z: 68.8, zoneId: 'bagmati-bridges', tags: ['bridge', 'landmark'], lookYaw: -0.2, maxOccupancy: 2 },
  { id: 'br-arya-e', x: 23.32, z: 73.57, zoneId: 'bagmati-bridges', tags: ['bridge'], maxOccupancy: 2 },

  // --- Outer West Approach (Pashupati Sadak — Vendors allowed ONLY on outer public street x < -44) ---
  { id: 'owa-1', x: -45.5, z: -24.5, zoneId: 'outer-west-approach', tags: ['path', 'group'] },
  { id: 'owa-2', x: -57.0, z: -26.2, zoneId: 'outer-west-approach', tags: ['path'] },
  { id: 'owa-3', x: -72.0, z: -29.5, zoneId: 'outer-west-approach', tags: ['path', 'group'] },
  { id: 'owa-4', x: -89.0, z: -34.0, zoneId: 'outer-west-approach', tags: ['path'] },
  { id: 'owa-5', x: -107.0, z: -39.5, zoneId: 'outer-west-approach', tags: ['path'] },
  { id: 'owa-vendor-1', x: -49.5, z: -21.2, zoneId: 'outer-west-approach', tags: ['vendor'], lookYaw: 3.05, maxOccupancy: 1 },
  { id: 'owa-vendor-2', x: -64.5, z: -24.6, zoneId: 'outer-west-approach', tags: ['vendor'], lookYaw: 3.1, maxOccupancy: 1 },
  { id: 'owa-vendor-3', x: -81.5, z: -28.8, zoneId: 'outer-west-approach', tags: ['vendor'], lookYaw: 2.95, maxOccupancy: 1 },
  { id: 'owa-vendor-4', x: -99.5, z: -33.6, zoneId: 'outer-west-approach', tags: ['vendor'], lookYaw: 3.0, maxOccupancy: 1 },

  // --- Pandra Shivalaya & Eastern Viewing Promenade ---
  { id: 'ps-plaza-n', x: 37.5, z: 54.0, zoneId: 'pandra-shivalaya', tags: ['path', 'group'] },
  { id: 'ps-prom-1', x: 41.5, z: 46.5, zoneId: 'pandra-shivalaya', tags: ['path', 'landmark'], lookYaw: Math.PI * 0.62 },
  { id: 'ps-sit-1', x: 43.2, z: 43.5, zoneId: 'pandra-shivalaya', tags: ['sit', 'landmark'], lookYaw: Math.PI * 0.62, maxOccupancy: 1 },
  { id: 'ps-prom-2', x: 45.8, z: 36.2, zoneId: 'pandra-shivalaya', tags: ['path', 'landmark'], lookYaw: Math.PI * 0.62 },
  { id: 'ps-sit-2', x: 47.2, z: 32.8, zoneId: 'pandra-shivalaya', tags: ['sit', 'landmark'], lookYaw: Math.PI * 0.6, maxOccupancy: 1 },
  { id: 'ps-prom-3', x: 51.8, z: 28.0, zoneId: 'pandra-shivalaya', tags: ['path', 'group'] },
  { id: 'ps-prom-4', x: 56.5, z: 19.5, zoneId: 'pandra-shivalaya', tags: ['path', 'landmark'], lookYaw: Math.PI * 0.58 },
  { id: 'ps-prom-5', x: 61.5, z: 9.5, zoneId: 'pandra-shivalaya', tags: ['path'] },
  { id: 'ps-prom-6', x: 68.5, z: -2.5, zoneId: 'pandra-shivalaya', tags: ['path', 'landmark'], lookYaw: Math.PI * 0.56 },
  { id: 'ps-prom-7', x: 74.5, z: -13.5, zoneId: 'pandra-shivalaya', tags: ['path', 'landmark'], lookYaw: Math.PI * 0.56 },
  { id: 'ps-east-1', x: 61.5, z: 42.0, zoneId: 'pandra-shivalaya', tags: ['path', 'group'], lookYaw: 0.25 },
  { id: 'ps-east-2', x: 71.5, z: 22.0, zoneId: 'pandra-shivalaya', tags: ['path', 'landmark'], lookYaw: 0.45 },
  { id: 'ps-east-3', x: 78.0, z: 6.5, zoneId: 'pandra-shivalaya', tags: ['path'] },

  // --- Ram Mandir South Terrace ---
  { id: 'rm-link-1', x: 31.2, z: 68.5, zoneId: 'ram-mandir-terrace', tags: ['path'] },
  { id: 'rm-prom-1', x: 42.5, z: 71.2, zoneId: 'ram-mandir-terrace', tags: ['path', 'landmark'], lookYaw: 2.2 },
  { id: 'rm-prom-2', x: 53.5, z: 75.5, zoneId: 'ram-mandir-terrace', tags: ['path', 'group'] },
  { id: 'rm-sit-1', x: 58.2, z: 76.2, zoneId: 'ram-mandir-terrace', tags: ['sit'], lookYaw: 2.4, maxOccupancy: 1 },
  { id: 'rm-prom-3', x: 67.2, z: 80.5, zoneId: 'ram-mandir-terrace', tags: ['path', 'landmark'], lookYaw: 2.3 },

  // --- Mrigasthali Ridge Steps & Shrine Trail ---
  { id: 'mr-step-1', x: 41.2, z: 61.9, zoneId: 'mrigasthali-trail', tags: ['path'] },
  { id: 'mr-step-2', x: 62.3, z: 73.2, zoneId: 'mrigasthali-trail', tags: ['path'] },
  { id: 'mr-step-3', x: 78.7, z: 91.6, zoneId: 'mrigasthali-trail', tags: ['path', 'landmark'] },
  { id: 'mr-step-4', x: 96.5, z: 99.6, zoneId: 'mrigasthali-trail', tags: ['path'] },
  { id: 'mr-step-5', x: 130.0, z: 104.0, zoneId: 'mrigasthali-trail', tags: ['path', 'landmark'] },
  { id: 'mr-step-6', x: 168.0, z: 95.8, zoneId: 'mrigasthali-trail', tags: ['path'] },
  { id: 'mr-step-7', x: 207.8, z: 77.5, zoneId: 'mrigasthali-trail', tags: ['path', 'group'] },
  { id: 'mr-shiva-plaza', x: 204.5, z: 54.0, zoneId: 'mrigasthali-trail', tags: ['landmark', 'path'], lookYaw: -1.2 },
  { id: 'mr-sit-1', x: 201.5, z: 57.5, zoneId: 'mrigasthali-trail', tags: ['sit'], lookYaw: -1.1, maxOccupancy: 1 },

  // --- Goraknath Hilltop Ridge ---
  { id: 'gk-path-1', x: 238.5, z: 61.5, zoneId: 'goraknath-ridge', tags: ['path'] },
  { id: 'gk-path-2', x: 253.5, z: 42.0, zoneId: 'goraknath-ridge', tags: ['path'] },
  { id: 'gk-plaza-1', x: 270.0, z: 8.5, zoneId: 'goraknath-ridge', tags: ['path', 'landmark', 'group'], lookYaw: -0.9 },
  { id: 'gk-sit-1', x: 266.2, z: 10.2, zoneId: 'goraknath-ridge', tags: ['sit'], lookYaw: -1.0, maxOccupancy: 1 },
  { id: 'gk-path-3', x: 288.0, z: -18.0, zoneId: 'goraknath-ridge', tags: ['path'] },

  // --- Guhyeshwari Woodland Approach & Courtyard ---
  { id: 'gy-trail-1', x: 352.0, z: -51.5, zoneId: 'guhyeshwari-precinct', tags: ['path'] },
  { id: 'gy-trail-2', x: 405.0, z: -76.0, zoneId: 'guhyeshwari-precinct', tags: ['path'] },
  { id: 'gy-plaza-1', x: 441.0, z: -87.0, zoneId: 'guhyeshwari-precinct', tags: ['path', 'landmark', 'group'], lookYaw: -1.4 },
  { id: 'gy-plaza-2', x: 447.5, z: -74.5, zoneId: 'guhyeshwari-precinct', tags: ['path', 'landmark'], lookYaw: -1.8 },
  { id: 'gy-sit-1', x: 437.5, z: -82.0, zoneId: 'guhyeshwari-precinct', tags: ['sit'], lookYaw: -1.5, maxOccupancy: 1 },
];

const RAW_EDGES: Array<[string, string]> = [
  // Western Courtyard perimeter ring
  ['wc-west-1', 'wc-nandi-l'],
  ['wc-nandi-l', 'wc-west-2'],
  ['wc-west-1', 'wc-plaza-f'],
  ['wc-plaza-f', 'wc-nandi-r'],
  ['wc-nandi-r', 'wc-south-2'],
  ['wc-west-2', 'wc-west-3'],
  ['wc-west-2', 'wc-sit-1'],
  ['wc-west-1', 'wc-south-1'],
  ['wc-south-1', 'wc-south-2'],
  ['wc-south-2', 'wc-south-3'],
  ['wc-south-3', 'wc-south-4'],
  ['wc-south-4', 'wc-sit-2'],
  ['wc-south-4', 'wc-east-1'],
  ['wc-east-1', 'wc-east-2'],
  ['wc-east-2', 'wc-east-3'],
  ['wc-east-3', 'wc-north-1'],
  ['wc-north-1', 'wc-north-2'],
  ['wc-north-2', 'wc-west-3'],

  // Courtyard -> Outer West Approach
  ['wc-south-1', 'wc-gate-w'],
  ['wc-gate-w', 'owa-1'],
  ['owa-1', 'owa-vendor-1'],
  ['owa-1', 'owa-2'],
  ['owa-2', 'owa-vendor-2'],
  ['owa-2', 'owa-3'],
  ['owa-3', 'owa-vendor-3'],
  ['owa-3', 'owa-4'],
  ['owa-4', 'owa-vendor-4'],
  ['owa-4', 'owa-5'],

  // Courtyard -> Bridges
  ['wc-east-3', 'wc-exit-ne'],
  ['wc-exit-ne', 'wc-exit-river-1'],
  ['wc-exit-river-1', 'wc-exit-river-2'],
  ['wc-exit-river-2', 'wc-bridge-n'],
  ['wc-bridge-n', 'br-north-w'],
  ['br-north-w', 'br-north-mid'],
  ['br-north-mid', 'br-north-e'],
  ['wc-bridge-n', 'wc-bridge-s'],
  ['wc-bridge-s', 'br-arya-w'],
  ['br-arya-w', 'br-arya-mid'],
  ['br-arya-mid', 'br-arya-e'],

  // East Bank Connections
  ['br-north-e', 'ps-plaza-n'],
  ['ps-plaza-n', 'ps-prom-1'],
  ['ps-prom-1', 'ps-sit-1'],
  ['ps-prom-1', 'ps-prom-2'],
  ['ps-prom-2', 'ps-sit-2'],
  ['ps-prom-2', 'ps-prom-3'],
  ['ps-prom-3', 'ps-prom-4'],
  ['ps-prom-4', 'ps-prom-5'],
  ['ps-prom-5', 'ps-prom-6'],
  ['ps-prom-6', 'ps-prom-7'],
  ['ps-plaza-n', 'ps-east-1'],
  ['ps-east-1', 'ps-east-2'],
  ['ps-east-2', 'ps-east-3'],
  ['ps-east-3', 'ps-prom-6'],

  // Ram Mandir & Bridges East
  ['br-north-e', 'rm-link-1'],
  ['br-arya-e', 'rm-link-1'],
  ['rm-link-1', 'rm-prom-1'],
  ['rm-prom-1', 'rm-prom-2'],
  ['rm-prom-2', 'rm-sit-1'],
  ['rm-prom-2', 'rm-prom-3'],

  // East Bank -> Mrigasthali Ridge
  ['br-north-e', 'mr-step-1'],
  ['ps-plaza-n', 'mr-step-1'],
  ['mr-step-1', 'mr-step-2'],
  ['mr-step-2', 'mr-step-3'],
  ['mr-step-3', 'mr-step-4'],
  ['mr-step-4', 'mr-step-5'],
  ['mr-step-5', 'mr-step-6'],
  ['mr-step-6', 'mr-step-7'],
  ['mr-step-7', 'mr-shiva-plaza'],
  ['mr-shiva-plaza', 'mr-sit-1'],
  ['mr-step-7', 'gk-path-1'],

  // Goraknath -> Guhyeshwari
  ['gk-path-1', 'gk-path-2'],
  ['gk-path-2', 'gk-plaza-1'],
  ['gk-plaza-1', 'gk-sit-1'],
  ['gk-plaza-1', 'gk-path-3'],
  ['gk-path-3', 'gy-trail-1'],
  ['gy-trail-1', 'gy-trail-2'],
  ['gy-trail-2', 'gy-plaza-1'],
  ['gy-plaza-1', 'gy-plaza-2'],
  ['gy-plaza-1', 'gy-sit-1'],
];

export const GROUP_SPOTS: GroupSpot[] = [
  { id: 'grp-wc-west', zoneId: 'western-courtyard', centerX: -13.6, centerZ: -3.2, radius: 1.5, maxMembers: 3 },
  { id: 'grp-wc-south', zoneId: 'western-courtyard', centerX: -4.2, centerZ: -17.5, radius: 1.6, maxMembers: 3 },
  { id: 'grp-wc-east', zoneId: 'western-courtyard', centerX: 14.5, centerZ: 7.4, radius: 1.5, maxMembers: 2 },
  { id: 'grp-ps-north', zoneId: 'pandra-shivalaya', centerX: 38.2, centerZ: 53.5, radius: 1.7, maxMembers: 3 },
  { id: 'grp-ps-mid', zoneId: 'pandra-shivalaya', centerX: 52.0, centerZ: 28.0, radius: 1.6, maxMembers: 3 },
  { id: 'grp-rm-terrace', zoneId: 'ram-mandir-terrace', centerX: 53.8, centerZ: 75.5, radius: 1.6, maxMembers: 3 },
  { id: 'grp-owa-entry', zoneId: 'outer-west-approach', centerX: -46.0, centerZ: -25.0, radius: 1.8, maxMembers: 3 },
  { id: 'grp-owa-plaza', zoneId: 'outer-west-approach', centerX: -72.0, centerZ: -29.8, radius: 1.8, maxMembers: 3 },
  { id: 'grp-gk-top', zoneId: 'goraknath-ridge', centerX: 269.5, centerZ: 8.5, radius: 1.7, maxMembers: 3 },
  { id: 'grp-gy-plaza', zoneId: 'guhyeshwari-precinct', centerX: 441.5, centerZ: -86.5, radius: 1.8, maxMembers: 3 },
];

/**
 * Checks whether a world coordinate lies inside any culturally sensitive ritual area
 * (Aryaghat cremation ghats / steps) or inside the Main Pagoda sanctum masonry deck.
 */
export function isRestrictedNpcZone(x: number, z: number): boolean {
  // Aryaghat cremation polygon + surrounding buffer band along West Bank (z >= 75)
  if (x >= -36 && x <= 12 && z >= 76 && z <= 198) {
    return true;
  }
  if (pointInPolygon(x, z, PASHUPATI_OSM_SRTM.polygons.aryaGhat)) {
    return true;
  }

  // Inside Main Temple sanctum / raised plinth stairs (within 11.0m rotated square)
  const dx = x - MAIN_TEMPLE_FOOTPRINT.cx;
  const dz = z - MAIN_TEMPLE_FOOTPRINT.cz;
  const c = Math.cos(-MAIN_TEMPLE_FOOTPRINT.rotRad);
  const s = Math.sin(-MAIN_TEMPLE_FOOTPRINT.rotRad);
  const lx = Math.abs(dx * c - dz * s);
  const lz = Math.abs(dx * s + dz * c);
  if (lx <= 10.6 && lz <= 10.6) {
    return true;
  }

  return false;
}

/**
 * Checks whether an NPC vendor spot is permitted (outer public west avenue only,
 * strictly outside the inner complex enclosure and away from ghats/temples).
 */
export function isAllowedVendorLocation(x: number, z: number): boolean {
  if (isRestrictedNpcZone(x, z)) return false;
  if (pointInPolygon(x, z, PASHUPATI_OSM_SRTM.polygons.complex)) return false;
  return x <= -45 && z >= -55 && z <= -12;
}

export class WaypointManager {
  private readonly nodes = new Map<string, WaypointNode>();
  private readonly nodeList: WaypointNode[] = [];

  constructor() {
    for (const raw of RAW_WAYPOINTS) {
      this.nodes.set(raw.id, {
        id: raw.id,
        x: raw.x,
        z: raw.z,
        zoneId: raw.zoneId,
        tags: [...raw.tags],
        lookYaw: raw.lookYaw,
        maxOccupancy: raw.maxOccupancy ?? 3,
        neighbors: [],
      });
    }

    for (const [aId, bId] of RAW_EDGES) {
      const a = this.nodes.get(aId);
      const b = this.nodes.get(bId);
      if (!a || !b) continue;
      if (!a.neighbors.includes(bId)) a.neighbors.push(bId);
      if (!b.neighbors.includes(aId)) b.neighbors.push(aId);
    }

    for (const node of this.nodes.values()) {
      this.nodeList.push(node);
    }
  }

  public getAllNodes(): readonly WaypointNode[] {
    return this.nodeList;
  }

  public getNode(id: string): WaypointNode | undefined {
    return this.nodes.get(id);
  }

  public getNodesByZone(zoneId: NpcZoneId, requiredTag?: WaypointTag): WaypointNode[] {
    return this.nodeList.filter(
      (n) => n.zoneId === zoneId && (!requiredTag || n.tags.includes(requiredTag)),
    );
  }

  public getNodesByTag(tag: WaypointTag): WaypointNode[] {
    return this.nodeList.filter((n) => n.tags.includes(tag));
  }

  public findNearestNode(x: number, z: number, requiredTag?: WaypointTag): WaypointNode | undefined {
    let best: WaypointNode | undefined;
    let bestDistSq = Infinity;
    for (const n of this.nodeList) {
      if (requiredTag && !n.tags.includes(requiredTag)) continue;
      const dx = n.x - x;
      const dz = n.z - z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = n;
      }
    }
    return best;
  }

  /**
   * Shortest-distance Dijkstra path between two waypoint IDs.
   * Returns inclusive [startId, ..., goalId], or [] if unreachable.
   */
  public findPath(startId: string, goalId: string): WaypointNode[] {
    if (startId === goalId) {
      const n = this.nodes.get(startId);
      return n ? [n] : [];
    }
    if (!this.nodes.has(startId) || !this.nodes.has(goalId)) return [];

    const dist = new Map<string, number>();
    const prev = new Map<string, string>();
    const unvisited = new Set<string>(this.nodes.keys());

    dist.set(startId, 0);

    while (unvisited.size > 0) {
      let currentId: string | null = null;
      let currentDist = Infinity;
      for (const id of unvisited) {
        const d = dist.get(id) ?? Infinity;
        if (d < currentDist) {
          currentDist = d;
          currentId = id;
        }
      }
      if (!currentId || currentDist === Infinity) break;
      if (currentId === goalId) break;
      unvisited.delete(currentId);

      const currentNode = this.nodes.get(currentId)!;
      for (const nbrId of currentNode.neighbors) {
        if (!unvisited.has(nbrId)) continue;
        const nbr = this.nodes.get(nbrId)!;
        const edgeLen = Math.hypot(nbr.x - currentNode.x, nbr.z - currentNode.z);
        const alt = currentDist + edgeLen;
        if (alt < (dist.get(nbrId) ?? Infinity)) {
          dist.set(nbrId, alt);
          prev.set(nbrId, currentId);
        }
      }
    }

    if (!prev.has(goalId)) return [];

    const result: WaypointNode[] = [];
    let cur: string | undefined = goalId;
    while (cur) {
      const node = this.nodes.get(cur);
      if (node) result.push(node);
      cur = prev.get(cur);
    }
    result.reverse();
    return result;
  }

  /**
   * Validates that every node in the graph sits outside restricted zones,
   * outside building colliders, and safely above water unless tagged as bridge.
   */
  public validateSafety(colliders: WorldCollider[]): { ok: boolean; issues: string[] } {
    const issues: string[] = [];
    for (const node of this.nodeList) {
      if (isRestrictedNpcZone(node.x, node.z)) {
        issues.push(`Waypoint ${node.id} lies inside restricted sanctuary/ghat zone`);
      }
      if (node.tags.includes('vendor') && !isAllowedVendorLocation(node.x, node.z)) {
        issues.push(`Vendor waypoint ${node.id} is outside permitted outer west avenue`);
      }
      if (!node.tags.includes('bridge')) {
        const river = queryBagmatiRiver(node.x, node.z);
        if (river.dist < river.halfWidth + 0.4) {
          issues.push(`Waypoint ${node.id} falls inside Bagmati river channel`);
        }
      }
      const pushed = resolveWorldCollision(node.x, node.z, 0, 0.45, colliders);
      if (Math.hypot(pushed.x - node.x, pushed.z - node.z) > 0.15) {
        issues.push(`Waypoint ${node.id} collides with world geometry`);
      }
    }
    return { ok: issues.length === 0, issues };
  }
}
