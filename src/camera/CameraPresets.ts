import { PASHUPATI_LANDMARKS } from '../geo/pashupatiData';
import { clamp, groundHeightAt, lerp, PAGODA_CENTER } from '../world/terrainMath';

export interface CinematicPreset {
  id: string;
  label: string;
  landmarkId: string;
  description: string;
  camX: number;
  camY: number;
  camZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  fov: number;
}

export interface CinematicKeyframe {
  camPos: [number, number, number];
  lookAt: [number, number, number];
  fov: number;
  caption: string;
}

export type CinematicEasingId = 'ease-in-out' | 'cubic' | 'linear';

export interface CinematicPathSpec {
  id: string;
  title: string;
  subtitle: string;
  defaultDurationSec: number;
  easing: CinematicEasingId;
  keyframes: CinematicKeyframe[];
}

export interface CinematicPathSample {
  camX: number;
  camY: number;
  camZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  fov: number;
  caption: string;
  progress01: number;
  finished: boolean;
}

function findLandmark(id: string) {
  return PASHUPATI_LANDMARKS.find((l) => l.id === id) ?? PASHUPATI_LANDMARKS[0];
}

function safeGroundPos(x: number, z: number, heightAboveGround: number): [number, number, number] {
  const gy = groundHeightAt(x, z);
  return [+x.toFixed(2), +(gy + heightAboveGround).toFixed(2), +z.toFixed(2)];
}

/**
 * Curated cinematic camera presets anchored directly to verified OSM/SRTM Pashupatinath landmarks.
 */
export function buildCinematicPresets(): CinematicPreset[] {
  const mainTemple = findLandmark('main-temple');
  const courtyard = findLandmark('courtyard-nandi');
  const aryaghat = findLandmark('aryaghat');
  const aryaghatBridge = findLandmark('aryaghat-bridge');
  const pandra = findLandmark('pandra-shivalaya');
  const goraknath = findLandmark('goraknath');

  const mainCam = safeGroundPos(mainTemple.spawnX - 3.5, mainTemple.spawnZ - 3.5, 4.2);
  const courtCam = safeGroundPos(courtyard.spawnX - 4.0, courtyard.spawnZ - 5.0, 5.2);
  const riverCam = safeGroundPos(aryaghatBridge.spawnX - 1.5, aryaghatBridge.spawnZ - 6.0, 4.8);
  const ghatCam = safeGroundPos(aryaghat.spawnX - 6.5, aryaghat.spawnZ + 12.0, 5.4);
  const pandraCam = safeGroundPos(pandra.spawnX + 1.5, pandra.spawnZ - 12.0, 5.6);
  const aerialCam = safeGroundPos(PAGODA_CENTER.x - 28.0, PAGODA_CENTER.z + 24.0, 31.0);
  const mrigasthaliCam = safeGroundPos(goraknath.spawnX - 24.0, goraknath.spawnZ + 6.0, 9.5);

  return [
    {
      id: 'main-temple-exterior',
      label: 'Main Temple Exterior',
      landmarkId: 'main-temple',
      description: 'Two-tier gilded pagoda viewed from the western approach across Nandi.',
      camX: mainCam[0],
      camY: mainCam[1],
      camZ: mainCam[2],
      targetX: PAGODA_CENTER.x,
      targetY: groundHeightAt(PAGODA_CENTER.x, PAGODA_CENTER.z) + 7.2,
      targetZ: PAGODA_CENTER.z,
      fov: 48,
    },
    {
      id: 'temple-courtyard',
      label: 'Temple Courtyard',
      landmarkId: 'courtyard-nandi',
      description: 'Flagstone inner courtyard, twin Dipastambha oil pillars, and bronze bells.',
      camX: courtCam[0],
      camY: courtCam[1],
      camZ: courtCam[2],
      targetX: mainTemple.localX,
      targetY: groundHeightAt(mainTemple.localX, mainTemple.localZ) + 4.8,
      targetZ: mainTemple.localZ,
      fov: 54,
    },
    {
      id: 'bagmati-river',
      label: 'Bagmati River View',
      landmarkId: 'aryaghat-bridge',
      description: 'Stone arch footbridge spanning the sacred Bagmati bend.',
      camX: riverCam[0],
      camY: riverCam[1],
      camZ: riverCam[2],
      targetX: aryaghatBridge.localX + 6,
      targetY: groundHeightAt(aryaghatBridge.localX, aryaghatBridge.localZ) + 1.2,
      targetZ: aryaghatBridge.localZ + 4,
      fov: 52,
    },
    {
      id: 'aryaghat-steps',
      label: 'Aryaghat Surroundings',
      landmarkId: 'aryaghat',
      description: 'Western stone ghat promenade facing the eastern chaitya shrines.',
      camX: ghatCam[0],
      camY: ghatCam[1],
      camZ: ghatCam[2],
      targetX: pandra.localX - 8,
      targetY: groundHeightAt(pandra.localX, pandra.localZ) + 2.0,
      targetZ: aryaghat.localZ + 6,
      fov: 50,
    },
    {
      id: 'pandra-shivalaya',
      label: 'Pandra Shivalaya Panorama',
      landmarkId: 'pandra-shivalaya',
      description: 'Eastern terrace view looking west across the Bagmati to the gilded spire.',
      camX: pandraCam[0],
      camY: pandraCam[1],
      camZ: pandraCam[2],
      targetX: PAGODA_CENTER.x,
      targetY: groundHeightAt(PAGODA_CENTER.x, PAGODA_CENTER.z) + 5.8,
      targetZ: PAGODA_CENTER.z,
      fov: 45,
    },
    {
      id: 'mrigasthali-ridge',
      label: 'Mrigasthali Ridge',
      landmarkId: 'goraknath',
      description: 'Elevated Sleshmantak forest crest overlooking the Pashupati valley.',
      camX: mrigasthaliCam[0],
      camY: mrigasthaliCam[1],
      camZ: mrigasthaliCam[2],
      targetX: PAGODA_CENTER.x + 12,
      targetY: groundHeightAt(PAGODA_CENTER.x, PAGODA_CENTER.z) + 4.0,
      targetZ: PAGODA_CENTER.z + 8,
      fov: 50,
    },
    {
      id: 'complex-overview',
      label: 'Elevated Complex Overview',
      landmarkId: 'main-temple',
      description: 'High aerial sweep framing the pagoda, Bagmati River, and eastern shrines.',
      camX: aerialCam[0],
      camY: aerialCam[1],
      camZ: aerialCam[2],
      targetX: PAGODA_CENTER.x + 14,
      targetY: groundHeightAt(PAGODA_CENTER.x, PAGODA_CENTER.z) + 2.5,
      targetZ: PAGODA_CENTER.z + 10,
      fov: 58,
    },
  ];
}

export const CINEMATIC_PRESETS: CinematicPreset[] = buildCinematicPresets();

export function buildCinematicPaths(): CinematicPathSpec[] {
  const mainTemple = findLandmark('main-temple');
  const courtyard = findLandmark('courtyard-nandi');
  const aryaghat = findLandmark('aryaghat');
  const pandra = findLandmark('pandra-shivalaya');
  const goraknath = findLandmark('goraknath');

  const pagodaTarget: [number, number, number] = [
    PAGODA_CENTER.x,
    groundHeightAt(PAGODA_CENTER.x, PAGODA_CENTER.z) + 6.5,
    PAGODA_CENTER.z,
  ];

  return [
    {
      id: 'intro-showcase',
      title: 'Pashupatinath Sanctuary Showcase',
      subtitle: 'Guided aerial & courtyard glide across the UNESCO heritage complex',
      defaultDurationSec: 24,
      easing: 'ease-in-out',
      keyframes: [
        {
          camPos: safeGroundPos(courtyard.spawnX - 7, courtyard.spawnZ - 6, 3.4),
          lookAt: pagodaTarget,
          fov: 56,
          caption: 'Western Courtyard Approach · Nandi & Dipastambha Pillars',
        },
        {
          camPos: safeGroundPos(mainTemple.spawnX + 12, mainTemple.spawnZ - 14, 11.5),
          lookAt: [PAGODA_CENTER.x, pagodaTarget[1] + 2.2, PAGODA_CENTER.z],
          fov: 50,
          caption: 'Two-Tier Gilded Copper Pagoda · Pashupatinath Sanctum',
        },
        {
          camPos: safeGroundPos(aryaghat.spawnX + 18, aryaghat.spawnZ - 18, 9.0),
          lookAt: [aryaghat.localX + 12, groundHeightAt(aryaghat.localX, aryaghat.localZ) + 1.5, aryaghat.localZ],
          fov: 54,
          caption: 'Sacred Bagmati River & Aryaghat Stone Steps',
        },
        {
          camPos: safeGroundPos(pandra.spawnX + 6, pandra.spawnZ - 8, 8.5),
          lookAt: pagodaTarget,
          fov: 48,
          caption: 'Pandra Shivalaya Eastern Terraces',
        },
        {
          camPos: safeGroundPos(PAGODA_CENTER.x - 32, PAGODA_CENTER.z + 28, 34.0),
          lookAt: [PAGODA_CENTER.x + 15, groundHeightAt(PAGODA_CENTER.x, PAGODA_CENTER.z) + 3.0, PAGODA_CENTER.z + 12],
          fov: 60,
          caption: 'Pashupatinath Precinct & Mrigasthali Ridge Panorama',
        },
      ],
    },
    {
      id: 'bagmati-sweep',
      title: 'Bagmati & Mrigasthali Sweep',
      subtitle: 'Riverbank glide ascending toward the forested eastern sanctuaries',
      defaultDurationSec: 18,
      easing: 'cubic',
      keyframes: [
        {
          camPos: safeGroundPos(aryaghat.spawnX - 4, aryaghat.spawnZ + 22, 5.2),
          lookAt: [aryaghat.localX + 12, groundHeightAt(aryaghat.localX, aryaghat.localZ) + 1.5, aryaghat.localZ - 8],
          fov: 54,
          caption: 'Aryaghat Riverfront · Western Stone Promenade',
        },
        {
          camPos: safeGroundPos(22, 54, 7.5),
          lookAt: pagodaTarget,
          fov: 52,
          caption: 'North Courtyard Footbridge Over Bagmati',
        },
        {
          camPos: safeGroundPos(pandra.localX + 14, pandra.localZ + 10, 12.0),
          lookAt: [pandra.localX, groundHeightAt(pandra.localX, pandra.localZ) + 3.5, pandra.localZ],
          fov: 50,
          caption: 'Chaitya Shrines Along the Eastern Bank',
        },
        {
          camPos: safeGroundPos(goraknath.spawnX - 18, goraknath.spawnZ + 8, 11.0),
          lookAt: [PAGODA_CENTER.x + 10, pagodaTarget[1], PAGODA_CENTER.z],
          fov: 50,
          caption: 'Sleshmantak (Mrigasthali) Ridge Outlook',
        },
      ],
    },
  ];
}

export const CINEMATIC_PATHS: CinematicPathSpec[] = buildCinematicPaths();

export function applyCinematicEasing(t: number, easing: CinematicEasingId): number {
  const x = clamp(t, 0, 1);
  if (easing === 'linear') return x;
  if (easing === 'cubic') {
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  }
  // Smooth quintic/cosine ease-in-out
  return x * x * x * (x * (x * 6 - 15) + 10);
}

function catmullRomScalar(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function sampleSplineVec3(
  points: ReadonlyArray<readonly [number, number, number]>,
  u: number,
): [number, number, number] {
  if (points.length === 0) return [0, 5, 0];
  if (points.length === 1) return [points[0][0], points[0][1], points[0][2]];

  const segCount = points.length - 1;
  const scaled = clamp(u, 0, 1) * segCount;
  const idx = Math.min(segCount - 1, Math.floor(scaled));
  const localT = scaled - idx;

  const p0 = points[Math.max(0, idx - 1)];
  const p1 = points[idx];
  const p2 = points[Math.min(segCount, idx + 1)];
  const p3 = points[Math.min(segCount, idx + 2)];

  return [
    catmullRomScalar(p0[0], p1[0], p2[0], p3[0], localT),
    catmullRomScalar(p0[1], p1[1], p2[1], p3[1], localT),
    catmullRomScalar(p0[2], p1[2], p2[2], p3[2], localT),
  ];
}

/**
 * Evaluates a cinematic spline camera path at `elapsedSec` across `durationSec` without allocating Three.js objects.
 */
export function evaluateCinematicPath(
  path: CinematicPathSpec,
  elapsedSec: number,
  durationSec = path.defaultDurationSec,
): CinematicPathSample {
  const safeDur = Math.max(2, durationSec);
  const rawT = clamp(elapsedSec / safeDur, 0, 1);
  const easedT = applyCinematicEasing(rawT, path.easing);

  const camPts = path.keyframes.map((k) => k.camPos);
  const lookPts = path.keyframes.map((k) => k.lookAt);

  const [rawCamX, rawCamY, rawCamZ] = sampleSplineVec3(camPts, easedT);
  const [targetX, targetY, targetZ] = sampleSplineVec3(lookPts, easedT);

  const minFloorY = groundHeightAt(rawCamX, rawCamZ) + 1.25;
  const camY = Math.max(rawCamY, minFloorY);

  const segCount = Math.max(1, path.keyframes.length - 1);
  const scaled = easedT * segCount;
  const idx = Math.min(segCount - 1, Math.floor(scaled));
  const localT = scaled - idx;
  const kfA = path.keyframes[idx] ?? path.keyframes[0];
  const kfB = path.keyframes[Math.min(path.keyframes.length - 1, idx + 1)] ?? kfA;
  const fov = lerp(kfA.fov, kfB.fov, localT);
  const caption = localT < 0.65 ? kfA.caption : kfB.caption;

  return {
    camX: rawCamX,
    camY,
    camZ: rawCamZ,
    targetX,
    targetY,
    targetZ,
    fov,
    caption,
    progress01: rawT,
    finished: elapsedSec >= safeDur,
  };
}
