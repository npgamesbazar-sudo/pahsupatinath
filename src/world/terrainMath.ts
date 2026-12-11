import { PASHUPATI_BOUNDS, PASHUPATI_LANDMARKS, MAIN_TEMPLE_FOOTPRINT, pointInPolygon } from '../geo/pashupatiData';
import { PASHUPATI_OSM_SRTM } from '../geo/pashupatiOsmSrtm';
import type { MinimapLandmark, SurfaceKind, WorldCollider, ZoneInfo } from '../types/explorer';

export const WATER_LEVEL = -2.2;
export const COURTYARD_Y = 0.2; // 1312.2m ASL
export const GHAT_PROMENADE_Y = -1.2; // 1310.8m ASL
export const PAGODA_DECK_Y = COURTYARD_Y + 1.2; // 1313.4m ASL

export const PAGODA_CENTER = {
  x: MAIN_TEMPLE_FOOTPRINT.cx,
  z: MAIN_TEMPLE_FOOTPRINT.cz,
  rotRad: MAIN_TEMPLE_FOOTPRINT.rotRad,
} as const;

const PAGODA_WORLD_ROT_Y = -(PAGODA_CENTER.rotRad - Math.PI / 2);

/**
 * Converts local coordinates on the rotated Main Pagoda root group into world XZ.
 */
export function pagodaLocalToWorld(lx: number, lz: number): { x: number; z: number } {
  const cosR = Math.cos(PAGODA_WORLD_ROT_Y);
  const sinR = Math.sin(PAGODA_WORLD_ROT_Y);
  return {
    x: PAGODA_CENTER.x + lx * cosR + lz * sinR,
    z: PAGODA_CENTER.z - lx * sinR + lz * cosR,
  };
}

// Spawn in the open Western Courtyard behind Nandi facing Pashupatinath Temple
export const SPAWN_POINT = {
  x: -12.5,
  y: COURTYARD_Y,
  z: -11.2,
  yaw: -2.21,
} as const;

export const LANDMARKS: MinimapLandmark[] = PASHUPATI_LANDMARKS.map((lm) => ({
  id: lm.id,
  label: lm.name,
  x: lm.spawnX,
  z: lm.spawnZ,
  kind:
    lm.category === 'hill'
      ? 'shrine'
      : lm.category,
  spawnYaw: lm.spawnYaw,
}));

export interface BridgeSpec {
  id: string;
  name: string;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  length: number;
  dirX: number;
  dirZ: number;
  perpX: number;
  perpZ: number;
  halfWidth: number;
  endYA: number;
  endYB: number;
  archHeight: number;
}

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Queries the real NASA SRTM 30m elevation grid (converted to local Y relative to 1312m ASL)
 * using smoothstep-bilinear interpolation.
 */
export function sampleSrtmLocalY(x: number, z: number): number {
  const { xCoords, zCoords, grid } = PASHUPATI_OSM_SRTM.srtm;
  const base = PASHUPATI_OSM_SRTM.origin.baseElevationM;

  // xCoords is ascending (-308 .. +579)
  let xi = 0;
  while (xi < xCoords.length - 2 && x > xCoords[xi + 1]) xi++;
  const txRaw = clamp((x - xCoords[xi]) / (xCoords[xi + 1] - xCoords[xi]), 0, 1);
  const tx = txRaw * txRaw * (3 - 2 * txRaw);

  // zCoords is descending (+329 .. -336)
  let zi = 0;
  while (zi < zCoords.length - 2 && z < zCoords[zi + 1]) zi++;
  const tzRaw = clamp((z - zCoords[zi]) / (zCoords[zi + 1] - zCoords[zi]), 0, 1);
  const tz = tzRaw * tzRaw * (3 - 2 * tzRaw);

  const e00 = grid[zi][xi] - base;
  const e10 = grid[zi][xi + 1] - base;
  const e01 = grid[zi + 1][xi] - base;
  const e11 = grid[zi + 1][xi + 1] - base;

  const e0 = lerp(e00, e10, tx);
  const e1 = lerp(e01, e11, tx);
  return lerp(e0, e1, tz);
}

export interface RiverQueryResult {
  dist: number;
  halfWidth: number;
  tAlong: number;
  waterY: number;
  closestX: number;
  closestZ: number;
  tangentX: number;
  tangentZ: number;
}

const RIVER_PROFILE = PASHUPATI_OSM_SRTM.riverCenterProfile;

/**
 * Water surface elevation gently sloping downstream along the OSM Bagmati River course:
 * +1.0m near Guhyeshwari (1313.0m ASL) -> -2.2m past Aryaghat (1309.8m ASL) -> -3.0m south exit.
 */
export function riverWaterSurfaceY(tAlong: number): number {
  return lerp(1.0, -3.0, clamp(tAlong, 0, 1));
}

/**
 * Computes exact shortest distance from (x, z) to the verified 61-segment OSM Bagmati River curve.
 */
export function queryBagmatiRiver(x: number, z: number): RiverQueryResult {
  let bestDistSq = Infinity;
  let bestHalfW = 7.5;
  let bestT = 0.5;
  let bestX = 0;
  let bestZ = 0;
  let bestTx = 0;
  let bestTz = 1;

  const segCount = RIVER_PROFILE.length - 1;
  for (let i = 0; i < segCount; i++) {
    const [ax, az, aw] = RIVER_PROFILE[i];
    const [bx, bz, bw] = RIVER_PROFILE[i + 1];
    const vx = bx - ax;
    const vz = bz - az;
    const lenSq = vx * vx + vz * vz || 1;
    const segT = clamp(((x - ax) * vx + (z - az) * vz) / lenSq, 0, 1);
    const px = ax + vx * segT;
    const pz = az + vz * segT;
    const dx = x - px;
    const dz = z - pz;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestHalfW = lerp(aw, bw, segT);
      bestT = (i + segT) / segCount;
      bestX = px;
      bestZ = pz;
      const len = Math.sqrt(lenSq);
      bestTx = vx / len;
      bestTz = vz / len;
    }
  }

  return {
    dist: Math.sqrt(bestDistSq),
    halfWidth: bestHalfW,
    tAlong: bestT,
    waterY: riverWaterSurfaceY(bestT),
    closestX: bestX,
    closestZ: bestZ,
    tangentX: bestTx,
    tangentZ: bestTz,
  };
}

export function distanceToBagmatiRiver(x: number, z: number): number {
  return queryBagmatiRiver(x, z).dist;
}

/**
 * Legacy helper returning river centerline X for Z near the core complex (Z in -120..+280).
 */
export function riverCenterX(z: number): number {
  let bestX = 25;
  let bestDz = Infinity;
  for (let i = 34; i < RIVER_PROFILE.length; i++) {
    const dz = Math.abs(RIVER_PROFILE[i][1] - z);
    if (dz < bestDz) {
      bestDz = dz;
      bestX = RIVER_PROFILE[i][0];
    }
  }
  return bestX;
}

// Verified OSM bridges with bank endpoints matching local bank terrain elevations
const RAW_BRIDGES: Array<{
  id: string;
  name: string;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  halfWidth: number;
  endYA: number;
  endYB: number;
  archHeight: number;
}> = [
  {
    id: '112664331',
    name: 'North Courtyard Footbridge',
    ax: 32.7,
    az: 54.75,
    bx: 15.79,
    bz: 43.23,
    halfWidth: 2.1,
    endYA: -0.65,
    endYB: -0.55,
    archHeight: 1.45,
  },
  {
    id: '37707651',
    name: 'Aryaghat Arch Bridge',
    ax: 23.32,
    az: 73.57,
    bx: 1.8,
    bz: 64.03,
    halfWidth: 2.2,
    endYA: -0.8,
    endYB: -1.1,
    archHeight: 1.5,
  },
  {
    id: '112664385',
    name: 'Gaurighat Bridge',
    ax: 118.77,
    az: -276.55,
    bx: 106.35,
    bz: -289.94,
    halfWidth: 2.8,
    endYA: 1.2,
    endYB: 1.2,
    archHeight: 1.4,
  },
  {
    id: '196281728',
    name: 'Guhyeshwari Bridge',
    ax: 503.68,
    az: -159.6,
    bx: 491.72,
    bz: -136.36,
    halfWidth: 2.2,
    endYA: 2.0,
    endYB: 2.2,
    archHeight: 1.65,
  },
];

export const VERIFIED_BRIDGES: BridgeSpec[] = RAW_BRIDGES.map((b) => {
  const dx = b.bx - b.ax;
  const dz = b.bz - b.az;
  const length = Math.hypot(dx, dz) || 1;
  const dirX = dx / length;
  const dirZ = dz / length;
  return {
    ...b,
    length,
    dirX,
    dirZ,
    perpX: -dirZ,
    perpZ: dirX,
  };
});

/**
 * Returns the bridge deck height if (x, z) lies on any of the 4 verified OSM Bagmati bridges.
 */
export function bridgeDeckHeightAt(x: number, z: number): { y: number; bridge: BridgeSpec } | null {
  for (const br of VERIFIED_BRIDGES) {
    const rx = x - br.ax;
    const rz = z - br.az;
    const along = rx * br.dirX + rz * br.dirZ;
    if (along < -0.5 || along > br.length + 0.5) continue;
    const perp = Math.abs(rx * br.perpX + rz * br.perpZ);
    if (perp > br.halfWidth) continue;
    const t = clamp(along / br.length, 0, 1);
    const arch = Math.sin(t * Math.PI) * br.archHeight;
    return {
      y: lerp(br.endYA, br.endYB, t) + arch,
      bridge: br,
    };
  }
  return null;
}

/**
 * Main Pashupatinath Pagoda stepped plinth height in its real rotated OSM orientation.
 */
export function pagodaPlinthHeightAt(x: number, z: number): number | null {
  const dx = x - PAGODA_CENTER.x;
  const dz = z - PAGODA_CENTER.z;
  const c = Math.cos(-PAGODA_CENTER.rotRad);
  const s = Math.sin(-PAGODA_CENTER.rotRad);
  const lx = Math.abs(dx * c - dz * s);
  const lz = Math.abs(dx * s + dz * c);

  // Inner raised ambulatory deck (~14.4m x 14.4m inside 19.4m outer plinth steps)
  if (lx <= 7.2 && lz <= 7.2) {
    return PAGODA_DECK_Y;
  }

  // Stepped terrace skirts & 4 cardinal stairways out to ~9.5m
  if (lx <= 9.5 && lz <= 9.5) {
    if (lx <= 2.2 || lz <= 2.2) {
      const dist = Math.max(lx, lz);
      const t = clamp(1 - (dist - 7.2) / 2.3, 0, 1);
      return lerp(COURTYARD_Y, PAGODA_DECK_Y, t);
    }
    const dist = Math.max(lx, lz);
    if (dist <= 8.1) return COURTYARD_Y + 0.75;
    return COURTYARD_Y + 0.35;
  }

  return null;
}

function flatPadMask(x: number, z: number, cx: number, cz: number, innerR: number, outerR: number): number {
  const d = Math.hypot(x - cx, z - cz);
  return 1 - smoothstep(innerR, outerR, d);
}

/**
 * Natural & heritage-engineered ground height (in meters relative to 1312m ASL)
 * synthesized from NASA SRTM 30m elevation + OSM river/courtyard/ghat geometry.
 */
export function naturalTerrainHeightAt(x: number, z: number): number {
  // 1. Base real SRTM 30m elevation
  let height = sampleSrtmLocalY(x, z);

  // Subtle meter-scale surface micro-variation outside paved zones
  const micro = Math.sin(x * 0.085) * Math.cos(z * 0.08) * 0.25;
  height += micro;

  // 2. Western Main Courtyard plateau around Main Temple & surrounding cloisters
  // Covers approx x in [-42..28], z in [-36..36]
  const courtMaskX = smoothstep(-48, -36, x) * (1 - smoothstep(18, 30, x));
  const courtMaskZ = smoothstep(-40, -28, z) * (1 - smoothstep(26, 38, z));
  const courtyardMask = courtMaskX * courtMaskZ;
  height = lerp(height, COURTYARD_Y, courtyardMask);

  // 3. Aryaghat Riverbank Promenade & Steps (West Bank from z = 32..195)
  const river = queryBagmatiRiver(x, z);
  const ghatBandMask =
    smoothstep(-42, -28, x) *
    (1 - smoothstep(river.closestX - river.halfWidth + 2.5, river.closestX - river.halfWidth - 2.0, x)) *
    smoothstep(28, 42, z) *
    (1 - smoothstep(182, 200, z));
  // Smooth step transition from courtyard/street down to riverside ghat promenade
  const westDistFromWater = Math.max(0, river.closestX - river.halfWidth - x);
  const ghatY = lerp(GHAT_PROMENADE_Y, COURTYARD_Y - 0.1, smoothstep(4, 16, westDistFromWater));
  height = lerp(height, ghatY, ghatBandMask * 0.92);

  // 4. Eastern Bank Lower Terrace (Pandra Shivalaya & Pyramidal Shrines: x in 42..92, z in -20..92)
  const eastTerraceMask =
    smoothstep(34, 44, x) *
    (1 - smoothstep(82, 98, x)) *
    smoothstep(-24, -12, z) *
    (1 - smoothstep(84, 102, z));
  const eastTerraceY = lerp(-0.5, 2.6, smoothstep(42, 84, x));
  height = lerp(height, eastTerraceY, eastTerraceMask * 0.95);

  // 5. Key Mountain & Courtyard Sanctuary Pads (flattened to local SRTM crests so temples sit flush)
  // Mrigasthali Shiva Shrine (218.7, 49.3) -> SRTM ~40m
  height = lerp(height, 40.2, flatPadMask(x, z, 218.66, 49.29, 13, 28));
  // Goraknath Temple (279.3, -6.5) -> SRTM ~42m
  height = lerp(height, 42.0, flatPadMask(x, z, 279.32, -6.48, 12, 26));
  // Vishwarupa Temple (398.8, 151.3) -> SRTM ~42.5m
  height = lerp(height, 42.5, flatPadMask(x, z, 398.83, 151.25, 16, 32));
  // Guhyeshwari Precinct (460.1, -82.2) -> leveled courtyard terrace at +7.2m (1319.2m ASL)
  height = lerp(height, 7.2, flatPadMask(x, z, 462, -83, 28, 48));
  // Kirateshwar Mahadev (407.0, -247.6) -> +2.4m
  height = lerp(height, 2.4, flatPadMask(x, z, 407, -247.6, 10, 24));
  // Gaurighat Bridge Approach (112, -283) -> +1.2m bank level
  height = lerp(height, 1.2, flatPadMask(x, z, 112.5, -283.2, 11, 24));
  // Pancha Deval & Rajarajeshwari South Courtyard (-73, 224) -> -1.5m
  height = lerp(height, -1.5, flatPadMask(x, z, -65, 232, 22, 42));
  // Rajarajeshwari Pokhari pond depression (-55, 265)
  height = lerp(height, -3.2, flatPadMask(x, z, -55, 265, 9, 16));

  // 6. Carve the Bagmati River Channel cleanly along the full OSM polyline
  // First clamp overly high SRTM pixels right along the riverbanks (from tree canopies in 30m DEM)
  const bankFlattenMask = 1 - smoothstep(river.halfWidth + 2.5, river.halfWidth + 14.0, river.dist);
  const bankTargetY = Math.min(height, river.waterY + 1.45);
  height = lerp(height, bankTargetY, bankFlattenMask * 0.85);

  const riverCarveMask = 1 - smoothstep(river.halfWidth - 1.2, river.halfWidth + 3.2, river.dist);
  const riverBedY = river.waterY - 1.35;
  height = lerp(height, riverBedY, riverCarveMask);

  return height;
}

/**
 * Total walkable ground height at (x, z), accounting for the 4 verified bridges & Main Pagoda plinth.
 */
export function groundHeightAt(x: number, z: number, currentPlayerY?: number): number {
  const naturalY = naturalTerrainHeightAt(x, z);

  const brHit = bridgeDeckHeightAt(x, z);
  if (brHit !== null) {
    if (currentPlayerY === undefined || currentPlayerY >= brHit.y - 1.2) {
      return Math.max(naturalY, brHit.y);
    }
  }

  const pagodaY = pagodaPlinthHeightAt(x, z);
  if (pagodaY !== null) {
    return Math.max(naturalY, pagodaY);
  }

  return naturalY;
}

/**
 * Determines which named geographic zone of Pashupatinath the player is exploring.
 */
export function getLocationZone(x: number, z: number): ZoneInfo {
  const brHit = bridgeDeckHeightAt(x, z);
  if (brHit !== null) {
    return {
      id: `bridge-${brHit.bridge.id}`,
      name: brHit.bridge.name,
      subtitle: 'OSM-Verified River Crossing · Bagmati',
      description: 'Stone bridge spanning the flowing Bagmati River.',
      verification: 'osm-verified',
    };
  }

  // Check distance to Main Pagoda
  const dxP = x - PAGODA_CENTER.x;
  const dzP = z - PAGODA_CENTER.z;
  if (Math.hypot(dxP, dzP) <= 13.5) {
    return {
      id: 'main-temple',
      name: 'Pashupatinath Main Temple',
      subtitle: 'Two-Tier Gilded Pagoda · UNESCO WHC #121',
      description: 'Main Jyotirlinga Shiva sanctum oriented along its surveyed courtyard axis.',
      verification: 'osm-verified',
    };
  }

  const river = queryBagmatiRiver(x, z);
  if (river.dist <= river.halfWidth + 1.2) {
    return {
      id: 'bagmati-river',
      name: 'Bagmati River',
      subtitle: 'Sacred Waterway · OSM River Course',
      description: 'Natural river bend flowing past Guhyeshwari, Gaurighat, and Aryaghat.',
      verification: 'osm-verified',
    };
  }

  if (Math.hypot(x - 460.1, z + 82.2) < 42) {
    return {
      id: 'guhyeshwari',
      name: 'Guhyeshwari Temple Precinct',
      subtitle: 'Shakti Peetha · East Bagmati Valley',
      description: 'Walled sacred courtyard of Guhyeshwari Mata on the eastern bend of the Bagmati.',
      verification: 'osm-verified',
    };
  }

  if (Math.hypot(x - 407, z + 247.6) < 28) {
    return {
      id: 'kirateshwar',
      name: 'Kirateshwar Mahadev',
      subtitle: 'Northern Bank Shrine · Gaurighat Trail',
      description: 'Hillside Shiva sanctuary overlooking the northern Bagmati curve.',
      verification: 'osm-verified',
    };
  }

  if (Math.hypot(x - 279.3, z + 6.5) < 26) {
    return {
      id: 'goraknath',
      name: 'Goraknath Temple',
      subtitle: 'Mrigasthali Hilltop · 1,354m ASL',
      description: 'Historic Nath sanctuary atop the wooded Sleshmantak ridge.',
      verification: 'osm-verified',
    };
  }

  if (Math.hypot(x - 398.8, z - 151.3) < 32) {
    return {
      id: 'vishwarupa',
      name: 'Vishwarupa Temple',
      subtitle: 'Southeast Mrigasthali · 1,351m ASL',
      description: 'Quadrangular hilltop temple on the southeastern crest of Mrigasthali.',
      verification: 'osm-verified',
    };
  }

  if (Math.hypot(x - 218.7, z - 49.3) < 28) {
    return {
      id: 'shiva-mrigasthali',
      name: 'Mrigasthali Shiva Shrine',
      subtitle: 'Ridge Staircase · East Bank',
      description: 'Shrine complex atop the eastern stone stairway ascending from the Bagmati.',
      verification: 'osm-verified',
    };
  }

  if (x >= 40 && x <= 90 && z >= -18 && z <= 86) {
    return {
      id: 'pandra-shivalaya',
      name: 'Pandra Shivalaya & East Terraces',
      subtitle: 'Eastern Riverbank Shrines · Viewing Steps',
      description: 'Tiered stone shrine rows facing Aryaghat and the Main Temple across the Bagmati.',
      verification: 'osm-verified',
    };
  }

  if (x >= -38 && x <= 10 && z >= 62 && z <= 186) {
    return {
      id: 'aryaghat',
      name: 'Aryaghat Riverfront',
      subtitle: 'Sacred Stone Ghats · West Bank',
      description: 'Historic stone steps and ritual cremation platforms along the Bagmati.',
      verification: 'osm-verified',
    };
  }

  if (Math.hypot(x + 65, z - 235) < 46) {
    return {
      id: 'pancha-deval',
      name: 'Pancha Deval & Rajarajeshwari',
      subtitle: 'Southern Precinct · Heritage Quadrangle',
      description: 'Five-shrine sattal courtyard beside the Rajarajeshwari Pokhari.',
      verification: 'heritage-approx',
    };
  }

  if (pointInPolygon(x, z, PASHUPATI_OSM_SRTM.polygons.complex)) {
    return {
      id: 'courtyard-nandi',
      name: 'Pashupatinath Courtyard',
      subtitle: 'UNESCO Precinct · Western Enclosure',
      description: 'Flagstone temple courtyard anchored in the surveyed OSM complex boundary.',
      verification: 'osm-verified',
    };
  }

  if (pointInPolygon(x, z, PASHUPATI_OSM_SRTM.polygons.kailash)) {
    return {
      id: 'kailash',
      name: 'Kailash Sacred Ridge',
      subtitle: 'Northern Mound · ~1,331m ASL',
      description: 'Elevated plateau north of the Main Temple overlooking Gaurighat.',
      verification: 'osm-verified',
    };
  }

  if (pointInPolygon(x, z, PASHUPATI_OSM_SRTM.polygons.mirgasthali)) {
    return {
      id: 'mirgasthali',
      name: 'Mrigasthali (Sleshmantak) Forest',
      subtitle: 'Sacred Woodland Ridge · East Bank',
      description: 'Forested hill rising east of the Bagmati River toward Goraknath and Guhyeshwari.',
      verification: 'osm-verified',
    };
  }

  return {
    id: 'valley',
    name: 'Pashupatinath Precinct Grounds',
    subtitle: 'Deopatan · Kathmandu Valley',
    description: 'Surrounding heritage pathways and terraces along the Bagmati basin.',
    verification: 'osm-verified',
  };
}

function distToPolyline(x: number, z: number, pts: ReadonlyArray<readonly [number, number]>): number {
  let minSq = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const vx = bx - ax;
    const vz = bz - az;
    const lenSq = vx * vx + vz * vz || 1;
    const t = clamp(((x - ax) * vx + (z - az) * vz) / lenSq, 0, 1);
    const px = ax + vx * t;
    const pz = az + vz * t;
    const dx = x - px;
    const dz = z - pz;
    const dSq = dx * dx + dz * dz;
    if (dSq < minSq) minSq = dSq;
  }
  return Math.sqrt(minSq);
}

/**
 * Returns true if (x, z) sits on an OSM-verified stairway or the Main Pagoda's stepped stone stairs.
 */
export function isPointOnStairs(x: number, z: number): boolean {
  const dx = x - PAGODA_CENTER.x;
  const dz = z - PAGODA_CENTER.z;
  const c = Math.cos(-PAGODA_CENTER.rotRad);
  const s = Math.sin(-PAGODA_CENTER.rotRad);
  const lx = Math.abs(dx * c - dz * s);
  const lz = Math.abs(dx * s + dz * c);
  if (lx <= 9.65 && lz <= 9.65 && (lx > 7.1 || lz > 7.1)) {
    return true;
  }

  for (const st of PASHUPATI_OSM_SRTM.steps) {
    if (distToPolyline(x, z, st.pts) <= 1.85) {
      return true;
    }
  }
  return false;
}

/**
 * Classifies ground surface material under (x, z) for footsteps & telemetry.
 */
export function detectSurfaceAt(x: number, z: number): SurfaceKind {
  if (isPointOnStairs(x, z)) return 'stairs';
  if (bridgeDeckHeightAt(x, z) !== null) return 'wood';

  if (pointInPolygon(x, z, PASHUPATI_OSM_SRTM.polygons.complex)) return 'stone';
  if (x >= 36 && x <= 88 && z >= -18 && z <= 90) return 'stone';
  if (x >= -40 && x <= 10 && z >= 28 && z <= 195) return 'stone';
  if (Math.hypot(x - 462, z + 83) <= 24) return 'stone';
  if (Math.hypot(x - 398.83, z - 151.25) <= 17.5) return 'stone';

  for (const rd of PASHUPATI_OSM_SRTM.roads) {
    if (distToPolyline(x, z, rd.pts) <= 2.9) return 'stone';
  }
  for (const fw of PASHUPATI_OSM_SRTM.footways) {
    if (distToPolyline(x, z, fw.pts) <= 1.6) return 'earth';
  }
  return 'grass';
}

export interface SlopeInfo {
  slopeRad: number;
  slopeDeg: number;
  gradX: number;
  gradZ: number;
}

/**
 * Computes terrain slope angle and uphill gradient at (x, z) via central finite differences.
 */
export function computeSlopeInfo(x: number, z: number, playerY?: number): SlopeInfo {
  const eps = 0.45;
  const hL = groundHeightAt(x - eps, z, playerY);
  const hR = groundHeightAt(x + eps, z, playerY);
  const hD = groundHeightAt(x, z - eps, playerY);
  const hU = groundHeightAt(x, z + eps, playerY);

  const gx = (hR - hL) / (2 * eps);
  const gz = (hU - hD) / (2 * eps);
  const mag = Math.hypot(gx, gz);
  const slopeRad = Math.atan(mag);
  return {
    slopeRad,
    slopeDeg: (slopeRad * 180) / Math.PI,
    gradX: mag > 1e-4 ? gx / mag : 0,
    gradZ: mag > 1e-4 ? gz / mag : 0,
  };
}

/**
 * Generates oriented static colliders from verified OSM buildings, bridges, temple pillars,
 * courtyard monuments, and sanctuary walls.
 */
export function buildWorldColliders(): WorldCollider[] {
  const colliders: WorldCollider[] = [];

  // 1. Main Pagoda Inner Sanctum Masonry Core (10m x 10m oriented to OSM Way 913170315)
  colliders.push({
    id: 'pagoda-sanctum',
    kind: 'aabb',
    x: PAGODA_CENTER.x,
    z: PAGODA_CENTER.z,
    halfW: 5.0,
    halfD: 5.0,
    rotRad: PAGODA_CENTER.rotRad,
  });

  // 2. Nandi Bull Pedestal directly West of Main Pagoda along rotated approach axis
  const nandiWorld = pagodaLocalToWorld(-14.5, 0);
  const nandiAngle = PAGODA_CENTER.rotRad - Math.PI / 2;
  colliders.push({
    id: 'nandi-pedestal',
    kind: 'aabb',
    x: nandiWorld.x,
    z: nandiWorld.z,
    halfW: 1.5,
    halfD: 1.1,
    rotRad: nandiAngle,
  });

  // 2b. Twin Dipastambha Oil Pillars directly in front of Western entrance
  for (const zOff of [-4.4, 4.4]) {
    const dp = pagodaLocalToWorld(-11.8, zOff);
    colliders.push({
      id: `dipastambha-${zOff < 0 ? 'n' : 's'}`,
      kind: 'circle',
      x: dp.x,
      z: dp.z,
      radius: 0.62,
    });
  }

  // 2c. Courtyard Bronze Bell Frame Posts
  for (const zBell of [-6.9, 6.9]) {
    for (const postOff of [-0.68, 0.68]) {
      const bp = pagodaLocalToWorld(-10.4, zBell + postOff);
      colliders.push({
        id: `bell-post-${zBell < 0 ? 'n' : 's'}-${postOff < 0 ? 'l' : 'r'}`,
        kind: 'circle',
        x: bp.x,
        z: bp.z,
        radius: 0.24,
      });
    }
  }

  // 2d. 24 Carved Veranda Colonnade Columns atop Main Pagoda Deck
  const colRing = 6.55;
  const colPositions: Array<[number, number]> = [];
  for (const s of [-6.55, -3.9, -1.3, 1.3, 3.9, 6.55]) {
    colPositions.push([s, -colRing]);
    colPositions.push([s, colRing]);
  }
  for (const s of [-3.9, -1.3, 1.3, 3.9]) {
    colPositions.push([-colRing, s]);
    colPositions.push([colRing, s]);
  }
  colPositions.forEach(([lx, lz], idx) => {
    const wp = pagodaLocalToWorld(lx, lz);
    colliders.push({
      id: `pagoda-col-${idx}`,
      kind: 'circle',
      x: wp.x,
      z: wp.z,
      radius: 0.28,
      minY: PAGODA_DECK_Y - 0.35,
    });
  });

  // 2e. Vasuki Naga Shrine enclosure northeast of Main Pagoda along courtyard axis
  const vasukiPos = pagodaLocalToWorld(8.6, 8.8);
  colliders.push({
    id: 'vasuki-naga-shrine',
    kind: 'aabb',
    x: vasukiPos.x,
    z: vasukiPos.z,
    halfW: 2.25,
    halfD: 2.25,
    rotRad: PAGODA_CENTER.rotRad,
  });

  // 3. Verified OSM Shrine & Courtyard Building Colliders (excluding main temple & tiny <1.5m props)
  for (const b of PASHUPATI_OSM_SRTM.buildings) {
    if (b.id === '913170315') continue;
    if (b.width < 1.5 || b.depth < 1.5) continue;
    colliders.push({
      id: `bldg-${b.id}`,
      kind: 'aabb',
      x: b.cx,
      z: b.cz,
      halfW: b.width * 0.48,
      halfD: b.depth * 0.48,
      rotRad: b.rotRad,
    });
  }

  // 3b. Node-only secondary pagoda shrines (Bhuwaneshwari, Kirateshwar, Bhasmeshwar)
  const nodeShrines = PASHUPATI_LANDMARKS.filter((lm) =>
    ['bhuwaneshwari', 'kirateshwar', 'bhasmeshwar-gaurighat'].includes(lm.id),
  );
  for (const lm of nodeShrines) {
    colliders.push({
      id: `node-shrine-${lm.id}`,
      kind: 'aabb',
      x: lm.localX,
      z: lm.localZ,
      halfW: 2.8,
      halfD: 2.8,
      rotRad: 0,
    });
  }

  // 3c. Guhyeshwari Precinct Perimeter Brick Walls (preserving wide western entrance gap)
  const gCenter = PASHUPATI_LANDMARKS.find((l) => l.id === 'guhyeshwari');
  if (gCenter) {
    const gy = naturalTerrainHeightAt(gCenter.localX, gCenter.localZ);
    const wallSpecs: Array<[string, number, number, number, number]> = [
      ['guhyeshwari-wall-n', 2, -22, 23, 0.55],
      ['guhyeshwari-wall-s', 2, 21, 23, 0.55],
      ['guhyeshwari-wall-e', 25, -0.5, 0.55, 22],
      ['guhyeshwari-wall-wn', -21, -13.2, 0.55, 9.2],
      ['guhyeshwari-wall-ws', -21, 12.2, 0.55, 9.2],
    ];
    for (const [id, ox, oz, halfW, halfD] of wallSpecs) {
      colliders.push({
        id,
        kind: 'aabb',
        x: gCenter.localX + ox,
        z: gCenter.localZ + oz,
        halfW,
        halfD,
        minY: gy - 1.5,
        maxY: gy + 4.0,
      });
    }
  }

  // 4. Bridge Side Parapets along each verified bridge
  for (const br of VERIFIED_BRIDGES) {
    const midX = (br.ax + br.bx) / 2;
    const midZ = (br.az + br.bz) / 2;
    const angle = Math.atan2(br.dirZ, br.dirX);
    const minDeckY = Math.min(br.endYA, br.endYB) - 0.3;
    const maxDeckY = Math.max(br.endYA, br.endYB) + br.archHeight + 2.5;
    for (const side of [-1, 1]) {
      colliders.push({
        id: `bridge-rail-${br.id}-${side}`,
        kind: 'aabb',
        x: midX + br.perpX * side * (br.halfWidth - 0.15),
        z: midZ + br.perpZ * side * (br.halfWidth - 0.15),
        halfW: br.length * 0.48,
        halfD: 0.25,
        rotRad: angle,
        minY: minDeckY,
        maxY: maxDeckY,
      });
    }
  }

  return colliders;
}

function resolveColliderList(
  px: number,
  pz: number,
  playerY: number,
  playerRadius: number,
  colliders: ReadonlyArray<WorldCollider>,
): { x: number; z: number; hitIds: string[] } {
  let rx = px;
  let rz = pz;
  const hitIds: string[] = [];

  for (const col of colliders) {
    if (col.minY !== undefined && playerY < col.minY - 1.5) continue;
    if (col.maxY !== undefined && playerY > col.maxY) continue;

    if (col.kind === 'circle') {
      const r = (col.radius ?? 1) + playerRadius;
      const dx = rx - col.x;
      const dz = rz - col.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < r * r) {
        if (distSq < 1e-8) {
          rx += r;
        } else {
          const dist = Math.sqrt(distSq);
          const push = r - dist;
          rx += (dx / dist) * push;
          rz += (dz / dist) * push;
        }
        hitIds.push(col.id);
      }
    } else {
      const hw = col.halfW ?? 1;
      const hd = col.halfD ?? 1;
      const rot = col.rotRad ?? 0;
      const cosR = Math.cos(-rot);
      const sinR = Math.sin(-rot);

      const relX = rx - col.x;
      const relZ = rz - col.z;
      const lx = relX * cosR - relZ * sinR;
      const lz = relX * sinR + relZ * cosR;

      const closestX = clamp(lx, -hw, hw);
      const closestZ = clamp(lz, -hd, hd);
      const dx = lx - closestX;
      const dz = lz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < playerRadius * playerRadius) {
        let pushLx = 0;
        let pushLz = 0;
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const push = playerRadius - dist;
          pushLx = (dx / dist) * push;
          pushLz = (dz / dist) * push;
        } else {
          const penX = hw + playerRadius - Math.abs(lx);
          const penZ = hd + playerRadius - Math.abs(lz);
          if (penX < penZ) {
            pushLx = lx >= 0 ? penX : -penX;
          } else {
            pushLz = lz >= 0 ? penZ : -penZ;
          }
        }
        const cosW = Math.cos(rot);
        const sinW = Math.sin(rot);
        rx += pushLx * cosW - pushLz * sinW;
        rz += pushLx * sinW + pushLz * cosW;
        hitIds.push(col.id);
      }
    }
  }

  return { x: rx, z: rz, hitIds };
}

/**
 * Resolves smooth circle collision against oriented AABBs, circles, dynamic gates, and study bounds.
 */
export function resolveWorldCollision(
  x: number,
  z: number,
  playerY: number,
  playerRadius: number,
  colliders: WorldCollider[],
  dynamicColliders?: ReadonlyArray<WorldCollider>,
): { x: number; z: number } {
  let res = resolveColliderList(x, z, playerY, playerRadius, colliders);
  if (dynamicColliders && dynamicColliders.length > 0) {
    res = resolveColliderList(res.x, res.z, playerY, playerRadius, dynamicColliders);
  }

  // Clamp cleanly inside verified study perimeter
  const px = clamp(res.x, PASHUPATI_BOUNDS.minX + 6, PASHUPATI_BOUNDS.maxX - 6);
  const pz = clamp(res.z, PASHUPATI_BOUNDS.minZ + 6, PASHUPATI_BOUNDS.maxZ - 6);

  return { x: px, z: pz };
}

export type BoundaryBlockReason = 'river' | 'pond' | 'cremation-ghat' | 'sanctum';

function isCremationPlatformPoint(x: number, z: number): boolean {
  if (x >= -13.0 && x <= 10 && z >= 82 && z <= 195) return true;
  if (pointInPolygon(x, z, PASHUPATI_OSM_SRTM.polygons.aryaGhat) && x >= -16) return true;
  return false;
}

/**
 * Prevents wading into deep Bagmati water / Rajarajeshwari Pokhari or stepping onto
 * active Aryaghat cremation platforms, allowing smooth sliding along banks and paths.
 */
export function resolveRiverAndSanctuaryBounds(
  prevX: number,
  prevZ: number,
  nextX: number,
  nextZ: number,
  playerY: number,
): { x: number; z: number; blockedReason: BoundaryBlockReason | null } {
  let rx = nextX;
  let rz = nextZ;
  let blockedReason: BoundaryBlockReason | null = null;

  // 1. Bagmati River channel clamp (bridges span safely above water)
  if (bridgeDeckHeightAt(rx, rz) === null) {
    const river = queryBagmatiRiver(rx, rz);
    const minBankDist = river.halfWidth + 0.48;
    if (river.dist < minBankDist && playerY <= river.waterY + 1.85) {
      const awayX = rx - river.closestX;
      const awayZ = rz - river.closestZ;
      const len = Math.hypot(awayX, awayZ);
      if (len > 1e-4) {
        rx = river.closestX + (awayX / len) * minBankDist;
        rz = river.closestZ + (awayZ / len) * minBankDist;
      } else {
        rx = prevX;
        rz = prevZ;
      }
      blockedReason = 'river';
    }
  }

  // 2. Rajarajeshwari Pokhari pond protection
  if (pointInPolygon(rx, rz, PASHUPATI_OSM_SRTM.polygons.rajrajeshwariPond)) {
    rx = prevX;
    rz = prevZ;
    blockedReason = 'pond';
  }

  // 3. Respectful buffer keeping explorers off active Aryaghat cremation platforms
  if (isCremationPlatformPoint(rx, rz)) {
    if (!isCremationPlatformPoint(rx, prevZ)) {
      rz = prevZ;
    } else if (!isCremationPlatformPoint(prevX, rz)) {
      rx = prevX;
    } else {
      rx = prevX;
      rz = prevZ;
    }
    blockedReason = 'cremation-ghat';
  }

  // 4. Inner sanctum threshold check
  const dx = rx - PAGODA_CENTER.x;
  const dz = rz - PAGODA_CENTER.z;
  const c = Math.cos(-PAGODA_CENTER.rotRad);
  const s = Math.sin(-PAGODA_CENTER.rotRad);
  const lx = Math.abs(dx * c - dz * s);
  const lz = Math.abs(dx * s + dz * c);
  if (lx <= 5.55 && lz <= 5.55) {
    blockedReason = blockedReason ?? 'sanctum';
  }

  return { x: rx, z: rz, blockedReason };
}
